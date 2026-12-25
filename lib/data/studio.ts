import type { BillingSummary } from "@/lib/entitlements";
import type { HeadlineStyle } from "@/lib/headline-styles";
import type { UploadReference } from "@/lib/uploads";

export type JobStatus = "waiting" | "generating" | "done" | "failed";

export type AspectRatio = "1:1" | "4:5" | "16:9";

export type PromptAction = "generate" | "edit" | "background" | "remove";

export type StudioAction = PromptAction | "fill_16_9";

export type StudioAssetKind = "upload" | "variation" | "edit" | "fill_16_9";

export interface StudioAsset {
  id: string;
  url: string;
  alt: string;
  label?: string;
  kind?: StudioAssetKind;
  action?: StudioAction;
  parentId?: string;
  versionLabel?: string;
  parentVersionLabel?: string;
  isEditable?: boolean;
}

export interface StudioVariation {
  generationId: string;
  slot: number;
  status: JobStatus;
  assetId?: string;
  url?: string;
  alt: string;
  action?: StudioAction;
  errorMessage?: string;
  canRetry: boolean;
}

export interface StudioMessageStatus {
  messageId: string;
  chatId: string;
  status: JobStatus;
  errorMessage?: string;
  hasLive: boolean;
  variations: StudioVariation[];
}

export interface StudioMessageSender {
  userId: string;
  name: string;
  imageUrl?: string;
}

export interface StudioMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  sender?: StudioMessageSender;
  attachmentUrl?: string;
  variations?: StudioAsset[];
  variationJobs?: StudioVariation[];
}

export interface StudioChat {
  id: string;
  title: string;
  updatedAt: string;
  thumbnailUrl: string;
  status: JobStatus;
  errorMessage?: string;
  productImageUrl?: string;
  selectedAssetId?: string;
  aspectRatio: AspectRatio;
  headline: string;
  headlineStyle?: HeadlineStyle;
  subheadline?: string;
  ctaText?: string;
  showBrandLogo?: boolean;
  previewUrl?: string;
  downloadUrl?: string;
  messages: StudioMessage[];
  variations: StudioAsset[];
}

export interface CreateChatInput {
  title?: string;
  upload?: UploadReference;
}

export interface SendPromptInput {
  chatId: string;
  prompt: string;
  upload?: UploadReference;
  requestId?: string;
  mode?: PromptAction;
}

/**
 * Narrow repository interface so the UI can swap from in-memory mock data
 * to Postgres/Prisma + Cloudinary Server Actions without component changes.
 */
export interface StudioRepository {
  listChats(): Promise<StudioChat[]>;
  getChat(chatId: string): Promise<StudioChat | null>;
  createChat(input?: CreateChatInput): Promise<StudioChat>;
  deleteChat(chatId: string): Promise<void>;
  sendPrompt(input: SendPromptInput): Promise<StudioChat>;
  completeSimulatedGeneration(chatId: string): Promise<StudioChat>;
  selectVariation(chatId: string, assetId: string): Promise<StudioChat>;
  updateHeadline(
    chatId: string,
    headline: string,
    headlineStyle?: HeadlineStyle
  ): Promise<StudioChat>;
  updateAdCopy(
    chatId: string,
    input: {
      headline: string;
      subheadline: string;
      ctaText: string;
      headlineStyle?: HeadlineStyle;
      showBrandLogo: boolean;
    }
  ): Promise<StudioChat>;
  updateAspectRatio(chatId: string, aspectRatio: AspectRatio): Promise<StudioChat>;
  retryGeneration(chatId: string): Promise<StudioChat>;
  retryVariation(chatId: string, generationId: string): Promise<StudioChat>;
  setChatStatus(
    chatId: string,
    status: JobStatus,
    errorMessage?: string
  ): Promise<StudioChat>;
  getCredits(): Promise<number>;
  getBillingSummary?(): Promise<BillingSummary>;
}

export const SAMPLE_PRODUCT_ASSETS: StudioAsset[] = [
  {
    id: "sample-perfume",
    url: "/admuse-assets/samples/samples (2).png",
    alt: "Lumière glass perfume bottle",
    label: "Perfume",
  },
  {
    id: "sample-sneaker",
    url: "/admuse-assets/samples/samples (3).png",
    alt: "Monochrome minimalist sneaker",
    label: "Sneaker",
  },
  {
    id: "sample-headphones",
    url: "/admuse-assets/samples/samples (4).png",
    alt: "Matte studio wireless headphones",
    label: "Headphones",
  },
  {
    id: "sample-coffee",
    url: "/admuse-assets/samples/samples (1).png",
    alt: "Brewline ceramic coffee tumbler",
    label: "Coffee Cup",
  },
];

const INITIAL_CHATS: StudioChat[] = [
  {
    id: "chat-perfume",
    title: "Perfume Campaign",
    updatedAt: "10:24",
    thumbnailUrl: "/admuse-assets/samples/samples (5).png",
    status: "done",
    productImageUrl: "/admuse-assets/samples/samples (2).png",
    selectedAssetId: "var-perfume-1",
    aspectRatio: "4:5",
    headline: "LUMIÈRE",
    subheadline: "THE NEW FRAGRANCE",
    variations: [
      {
        id: "var-perfume-1",
        url: "/admuse-assets/samples/samples (5).png",
        alt: "Lumière perfume in soft teal water and white lilies",
      },
      {
        id: "var-perfume-2",
        url: "/admuse-assets/samples/samples (2).png",
        alt: "Lumière perfume editorial warm studio shot",
      },
      {
        id: "var-perfume-3",
        url: "/admuse-assets/samples/samples (9).png",
        alt: "Lumière botanical luxury skincare and scent concept",
      },
    ],
    messages: [
      {
        id: "msg-1",
        role: "user",
        content: "Create a luxury perfume campaign for our new fragrance.",
        timestamp: "10:24",
      },
      {
        id: "msg-2",
        role: "assistant",
        content:
          "Got it. I'll generate a high-end product ad with a refined, editorial look. Prefer any specific style or mood?",
        timestamp: "10:24",
      },
      {
        id: "msg-3",
        role: "user",
        content:
          "Luxurious, modern, minimal. Use soft light, flower elements, and an elegant headline.",
        timestamp: "10:25",
      },
      {
        id: "msg-4",
        role: "assistant",
        content: "Perfect. Here are 3 ad concepts for your perfume.",
        timestamp: "10:25",
        variations: [
          {
            id: "var-perfume-1",
            url: "/admuse-assets/samples/samples (5).png",
            alt: "Lumière perfume in soft teal water and white lilies",
          },
          {
            id: "var-perfume-2",
            url: "/admuse-assets/samples/samples (2).png",
            alt: "Lumière perfume editorial warm studio shot",
          },
          {
            id: "var-perfume-3",
            url: "/admuse-assets/samples/samples (9).png",
            alt: "Lumière botanical luxury skincare and scent concept",
          },
        ],
      },
    ],
  },
  {
    id: "chat-sneaker",
    title: "Sneaker Launch",
    updatedAt: "Oct 26",
    thumbnailUrl: "/admuse-assets/samples/samples (3).png",
    status: "generating",
    productImageUrl: "/admuse-assets/samples/samples (3).png",
    selectedAssetId: "var-sneaker-1",
    aspectRatio: "1:1",
    headline: "STRIDE",
    subheadline: "SPRING COLLECTION",
    variations: [
      {
        id: "var-sneaker-1",
        url: "/admuse-assets/samples/samples (7).png",
        alt: "Mint and cream runner on rippled water",
      },
    ],
    messages: [
      {
        id: "msg-sn-1",
        role: "user",
        content:
          "Place this sneaker on a bright reflective water surface with fresh botanical accents.",
        timestamp: "Oct 26",
        attachmentUrl: "/admuse-assets/samples/samples (3).png",
      },
      {
        id: "msg-sn-2",
        role: "assistant",
        content:
          "Generating 3 campaign variations now. This usually takes 20–40 seconds.",
        timestamp: "Oct 26",
      },
    ],
  },
  {
    id: "chat-headphone",
    title: "Headphone Ad",
    updatedAt: "Oct 25",
    thumbnailUrl: "/admuse-assets/samples/samples (4).png",
    status: "waiting",
    productImageUrl: "/admuse-assets/samples/samples (4).png",
    selectedAssetId: "var-headphone-1",
    aspectRatio: "1:1",
    headline: "PURE SOUND",
    subheadline: "STUDIO WIRELESS",
    variations: [
      {
        id: "var-headphone-1",
        url: "/admuse-assets/samples/samples (6).png",
        alt: "Mint wireless headphones concept",
      },
    ],
    messages: [
      {
        id: "msg-hp-1",
        role: "user",
        content:
          "Create a clean editorial product ad for our wireless studio headphones.",
        timestamp: "Oct 25",
        attachmentUrl: "/admuse-assets/samples/samples (4).png",
      },
      {
        id: "msg-hp-2",
        role: "assistant",
        content: "Queued in the studio pipeline. Starting generation shortly.",
        timestamp: "Oct 25",
      },
    ],
  },
  {
    id: "chat-skincare",
    title: "Skincare Product",
    updatedAt: "Oct 24",
    thumbnailUrl: "/admuse-assets/samples/samples (9).png",
    status: "failed",
    errorMessage:
      "The provider timed out before completing the render. Your 1 credit was refunded.",
    productImageUrl: "/admuse-assets/samples/samples (9).png",
    selectedAssetId: "var-skincare-1",
    aspectRatio: "4:5",
    headline: "HYDRATE",
    subheadline: "BOTANICAL CREAM",
    variations: [
      {
        id: "var-skincare-1",
        url: "/admuse-assets/samples/samples (9).png",
        alt: "Skincare cream jar",
      },
    ],
    messages: [
      {
        id: "msg-sk-1",
        role: "user",
        content: "Generate a bright morning skincare hero ad with water droplets.",
        timestamp: "Oct 24",
        attachmentUrl: "/admuse-assets/samples/samples (9).png",
      },
      {
        id: "msg-sk-2",
        role: "assistant",
        content:
          "Generation failed due to a temporary provider timeout. No credits were charged — you can retry anytime.",
        timestamp: "Oct 24",
      },
    ],
  },
  {
    id: "chat-coffee",
    title: "Coffee Brand",
    updatedAt: "Oct 22",
    thumbnailUrl: "/admuse-assets/samples/samples (1).png",
    status: "done",
    productImageUrl: "/admuse-assets/samples/samples (1).png",
    selectedAssetId: "var-coffee-1",
    aspectRatio: "16:9",
    headline: "BREWLINE",
    subheadline: "MORNING RITUAL",
    variations: [
      {
        id: "var-coffee-1",
        url: "/admuse-assets/samples/samples (8).png",
        alt: "Coffee cup with roasted beans and soft floral backdrop",
      },
      {
        id: "var-coffee-2",
        url: "/admuse-assets/samples/samples (1).png",
        alt: "Brewline ceramic coffee cup studio shot",
      },
    ],
    messages: [
      {
        id: "msg-cf-1",
        role: "user",
        content: "Show our coffee cup in a calm morning light setting with beans.",
        timestamp: "Oct 22",
      },
      {
        id: "msg-cf-2",
        role: "assistant",
        content: "Here are 2 concepts for your Brewline coffee campaign.",
        timestamp: "Oct 22",
        variations: [
          {
            id: "var-coffee-1",
            url: "/admuse-assets/samples/samples (8).png",
            alt: "Coffee cup with roasted beans and soft floral backdrop",
          },
          {
            id: "var-coffee-2",
            url: "/admuse-assets/samples/samples (1).png",
            alt: "Brewline ceramic coffee cup studio shot",
          },
        ],
      },
    ],
  },
];

function formatNow(): string {
  const now = new Date();
  return now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function buildGeneratedVariations(productUrl?: string): StudioAsset[] {
  const pool = [
    "/admuse-assets/samples/samples (5).png",
    "/admuse-assets/samples/samples (6).png",
    "/admuse-assets/samples/samples (7).png",
    "/admuse-assets/samples/samples (8).png",
    "/admuse-assets/samples/samples (9).png",
  ];
  const first = productUrl || pool[0];
  return [
    {
      id: `var-${Date.now()}-1`,
      url: pool[0],
      alt: "Generated ad variation 1",
    },
    {
      id: `var-${Date.now()}-2`,
      url: pool[2],
      alt: "Generated ad variation 2",
    },
    {
      id: `var-${Date.now()}-3`,
      url: first,
      alt: "Generated ad variation 3",
    },
  ];
}

export function createMockStudioRepository(): StudioRepository {
  let chats: StudioChat[] = structuredClone(INITIAL_CHATS);
  let credits = 240;

  const findChat = (chatId: string): StudioChat => {
    const found = chats.find((c) => c.id === chatId);
    if (!found) {
      throw new Error(`Chat ${chatId} not found`);
    }
    return found;
  };

  return {
    async listChats() {
      return structuredClone(chats);
    },

    async getChat(chatId: string) {
      const found = chats.find((c) => c.id === chatId);
      return found ? structuredClone(found) : null;
    },

    async createChat(input?: CreateChatInput) {
      const id = `chat-${Date.now()}`;
      const newChat: StudioChat = {
        id,
        title: input?.title?.trim() || "New Campaign",
        updatedAt: "Just now",
        thumbnailUrl: "/admuse-assets/samples/samples (2).png",
        status: "done",
        aspectRatio: "4:5",
        headline: "",
        subheadline: "",
        messages: [],
        variations: [],
      };
      chats = [newChat, ...chats];
      return structuredClone(newChat);
    },

    async deleteChat(chatId: string) {
      chats = chats.filter((c) => c.id !== chatId);
    },

    async sendPrompt({ chatId, prompt }: SendPromptInput) {
      const chat = findChat(chatId);
      const time = formatNow();
      const userMsg: StudioMessage = {
        id: `msg-${Date.now()}-u`,
        role: "user",
        content: prompt,
        timestamp: time,
      };
      const assistantMsg: StudioMessage = {
        id: `msg-${Date.now()}-a`,
        role: "assistant",
        content: "Queued your product ad request. Preparing variations…",
        timestamp: time,
      };

      const nextTitle =
        chat.messages.length === 0 && prompt.trim().length > 0
          ? prompt.trim().slice(0, 26) + (prompt.trim().length > 26 ? "…" : "")
          : chat.title;

      const updated: StudioChat = {
        ...chat,
        title: nextTitle,
        updatedAt: time,
        status: "waiting",
        errorMessage: undefined,
        messages: [...chat.messages, userMsg, assistantMsg],
      };

      chats = chats.map((c) => (c.id === chatId ? updated : c));
      return structuredClone(updated);
    },

    async completeSimulatedGeneration(chatId: string) {
      const chat = findChat(chatId);
      const variations = buildGeneratedVariations();
      const time = formatNow();
      const doneMsg: StudioMessage = {
        id: `msg-${Date.now()}-done`,
        role: "assistant",
        content: `Here are ${variations.length} ad concepts ready to preview, resize, or download.`,
        timestamp: time,
        variations,
      };

      credits = Math.max(0, credits - variations.length);

      const updated: StudioChat = {
        ...chat,
        updatedAt: time,
        status: "done",
        thumbnailUrl: variations[0].url,
        selectedAssetId: variations[0].id,
        headline: chat.headline || "NEW ARRIVAL",
        subheadline: chat.subheadline || "LIMITED EDITION",
        variations,
        messages: [...chat.messages, doneMsg],
      };

      chats = chats.map((c) => (c.id === chatId ? updated : c));
      return structuredClone(updated);
    },

    async selectVariation(chatId: string, assetId: string) {
      const chat = findChat(chatId);
      const updated: StudioChat = {
        ...chat,
        selectedAssetId: assetId,
      };
      chats = chats.map((c) => (c.id === chatId ? updated : c));
      return structuredClone(updated);
    },

    async updateHeadline(
      chatId: string,
      headline: string,
      headlineStyle?: HeadlineStyle
    ) {
      const chat = findChat(chatId);
      const updated: StudioChat = {
        ...chat,
        headline,
        headlineStyle: headlineStyle ?? chat.headlineStyle,
      };
      chats = chats.map((c) => (c.id === chatId ? updated : c));
      return structuredClone(updated);
    },

    async updateAdCopy(
      chatId: string,
      input: {
        headline: string;
        subheadline: string;
        ctaText: string;
        headlineStyle?: HeadlineStyle;
        showBrandLogo: boolean;
      }
    ) {
      const chat = findChat(chatId);
      const updated: StudioChat = {
        ...chat,
        headline: input.headline,
        subheadline: input.subheadline,
        ctaText: input.ctaText,
        headlineStyle: input.headlineStyle ?? chat.headlineStyle,
        showBrandLogo: input.showBrandLogo,
      };
      chats = chats.map((c) => (c.id === chatId ? updated : c));
      return structuredClone(updated);
    },

    async updateAspectRatio(chatId: string, aspectRatio: AspectRatio) {
      const chat = findChat(chatId);
      const updated: StudioChat = {
        ...chat,
        aspectRatio,
      };
      chats = chats.map((c) => (c.id === chatId ? updated : c));
      return structuredClone(updated);
    },

    async retryGeneration(chatId: string) {
      const chat = findChat(chatId);
      const updated: StudioChat = {
        ...chat,
        status: "waiting",
        errorMessage: undefined,
      };
      chats = chats.map((c) => (c.id === chatId ? updated : c));
      return structuredClone(updated);
    },

    async retryVariation(chatId: string, generationId: string) {
      void generationId;
      const chat = findChat(chatId);
      const updated: StudioChat = {
        ...chat,
        status: "waiting",
        errorMessage: undefined,
      };
      chats = chats.map((c) => (c.id === chatId ? updated : c));
      return structuredClone(updated);
    },

    async setChatStatus(
      chatId: string,
      status: JobStatus,
      errorMessage?: string
    ) {
      const chat = findChat(chatId);
      const updated: StudioChat = {
        ...chat,
        status,
        errorMessage,
      };
      chats = chats.map((c) => (c.id === chatId ? updated : c));
      return structuredClone(updated);
    },

    async getCredits() {
      return credits;
    },
  };
}
