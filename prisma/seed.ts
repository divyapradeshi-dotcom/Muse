import "dotenv/config";
import { db } from "./db";

interface SeedAssetSpec {
  id: string;
  key: string;
  kind: "upload" | "variation" | "edit" | "fill_16_9";
  path: string;
  parentId?: string;
  headlineText?: string;
}

interface SeedMessageSpec {
  id: string;
  role: "user" | "assistant";
  action?: "generate" | "edit" | "background" | "remove" | "fill_16_9" | "headline";
  prompt: string;
  inputAssetId?: string;
  createdAt: Date;
}

interface SeedGenerationSpec {
  id: string;
  messageId: string;
  sourceAssetId?: string;
  outputAssetId?: string;
  action: "generate" | "edit" | "background" | "remove" | "fill_16_9";
  status: "queued" | "running" | "succeeded" | "failed";
  cost: number;
  errorMessage?: string;
  createdAt: Date;
}

interface SeedChatSpec {
  id: string;
  title: string;
  selectedAssetId?: string;
  createdAt: Date;
  updatedAt: Date;
  assets: SeedAssetSpec[];
  messages: SeedMessageSpec[];
  generations: SeedGenerationSpec[];
}

function makeUuid(prefix: string, n: number): string {
  const hex = n.toString(16).padStart(12, "0");
  return `${prefix}-0000-4000-8000-${hex}`;
}

function buildSeedChats(): SeedChatSpec[] {
  const now = new Date();
  const oct26 = new Date("2026-10-26T10:00:00.000Z");
  const oct25 = new Date("2026-10-25T10:00:00.000Z");
  const oct24 = new Date("2026-10-24T10:00:00.000Z");
  const oct22 = new Date("2026-10-22T10:00:00.000Z");

  return [
    {
      id: makeUuid("10000000", 1),
      title: "Perfume Campaign",
      selectedAssetId: makeUuid("20000000", 2),
      createdAt: now,
      updatedAt: now,
      assets: [
        {
          id: makeUuid("20000000", 1),
          key: "perfume-upload",
          kind: "upload",
          path: "/admuse-assets/samples/samples (2).png",
        },
        {
          id: makeUuid("20000000", 2),
          key: "perfume-var-1",
          kind: "variation",
          path: "/admuse-assets/samples/samples (5).png",
          parentId: makeUuid("20000000", 1),
          headlineText: "LUMIÈRE",
        },
        {
          id: makeUuid("20000000", 3),
          key: "perfume-var-2",
          kind: "variation",
          path: "/admuse-assets/samples/samples (2).png",
          parentId: makeUuid("20000000", 1),
          headlineText: "LUMIÈRE",
        },
        {
          id: makeUuid("20000000", 4),
          key: "perfume-var-3",
          kind: "variation",
          path: "/admuse-assets/samples/samples (9).png",
          parentId: makeUuid("20000000", 1),
          headlineText: "LUMIÈRE",
        },
      ],
      messages: [
        {
          id: makeUuid("30000000", 1),
          role: "user",
          prompt: "Create a luxury perfume campaign for our new fragrance.",
          createdAt: new Date(now.getTime() - 120_000),
        },
        {
          id: makeUuid("30000000", 2),
          role: "assistant",
          prompt:
            "Got it. I'll generate a high-end product ad with a refined, editorial look. Prefer any specific style or mood?",
          createdAt: new Date(now.getTime() - 90_000),
        },
        {
          id: makeUuid("30000000", 3),
          role: "user",
          action: "generate",
          prompt:
            "Luxurious, modern, minimal. Use soft light, flower elements, and an elegant headline.",
          inputAssetId: makeUuid("20000000", 1),
          createdAt: new Date(now.getTime() - 60_000),
        },
        {
          id: makeUuid("30000000", 4),
          role: "assistant",
          action: "generate",
          prompt: "Perfect. Here are 3 ad concepts for your perfume.",
          createdAt: now,
        },
      ],
      generations: [
        {
          id: makeUuid("40000000", 1),
          messageId: makeUuid("30000000", 4),
          sourceAssetId: makeUuid("20000000", 1),
          outputAssetId: makeUuid("20000000", 2),
          action: "generate",
          status: "succeeded",
          cost: 1,
          createdAt: now,
        },
        {
          id: makeUuid("40000000", 2),
          messageId: makeUuid("30000000", 4),
          sourceAssetId: makeUuid("20000000", 1),
          outputAssetId: makeUuid("20000000", 3),
          action: "generate",
          status: "succeeded",
          cost: 1,
          createdAt: now,
        },
        {
          id: makeUuid("40000000", 3),
          messageId: makeUuid("30000000", 4),
          sourceAssetId: makeUuid("20000000", 1),
          outputAssetId: makeUuid("20000000", 4),
          action: "generate",
          status: "succeeded",
          cost: 1,
          createdAt: now,
        },
      ],
    },
    {
      id: makeUuid("10000000", 2),
      title: "Sneaker Launch",
      selectedAssetId: makeUuid("20000000", 6),
      createdAt: oct26,
      updatedAt: oct26,
      assets: [
        {
          id: makeUuid("20000000", 5),
          key: "sneaker-upload",
          kind: "upload",
          path: "/admuse-assets/samples/samples (3).png",
        },
        {
          id: makeUuid("20000000", 6),
          key: "sneaker-var-1",
          kind: "variation",
          path: "/admuse-assets/samples/samples (7).png",
          parentId: makeUuid("20000000", 5),
          headlineText: "STRIDE",
        },
      ],
      messages: [
        {
          id: makeUuid("30000000", 5),
          role: "user",
          action: "generate",
          prompt:
            "Place this sneaker on a bright reflective water surface with fresh botanical accents.",
          inputAssetId: makeUuid("20000000", 5),
          createdAt: oct26,
        },
        {
          id: makeUuid("30000000", 6),
          role: "assistant",
          action: "generate",
          prompt:
            "Generating 3 campaign variations now. This usually takes 20–40 seconds.",
          createdAt: oct26,
        },
      ],
      generations: [
        {
          id: makeUuid("40000000", 4),
          messageId: makeUuid("30000000", 6),
          sourceAssetId: makeUuid("20000000", 5),
          outputAssetId: makeUuid("20000000", 6),
          action: "generate",
          status: "running",
          cost: 1,
          createdAt: oct26,
        },
      ],
    },
    {
      id: makeUuid("10000000", 3),
      title: "Headphone Ad",
      selectedAssetId: makeUuid("20000000", 8),
      createdAt: oct25,
      updatedAt: oct25,
      assets: [
        {
          id: makeUuid("20000000", 7),
          key: "headphone-upload",
          kind: "upload",
          path: "/admuse-assets/samples/samples (4).png",
        },
        {
          id: makeUuid("20000000", 8),
          key: "headphone-var-1",
          kind: "variation",
          path: "/admuse-assets/samples/samples (6).png",
          parentId: makeUuid("20000000", 7),
          headlineText: "PURE SOUND",
        },
      ],
      messages: [
        {
          id: makeUuid("30000000", 7),
          role: "user",
          action: "generate",
          prompt:
            "Create a clean editorial product ad for our wireless studio headphones.",
          inputAssetId: makeUuid("20000000", 7),
          createdAt: oct25,
        },
        {
          id: makeUuid("30000000", 8),
          role: "assistant",
          action: "generate",
          prompt: "Queued in the studio pipeline. Starting generation shortly.",
          createdAt: oct25,
        },
      ],
      generations: [
        {
          id: makeUuid("40000000", 5),
          messageId: makeUuid("30000000", 8),
          sourceAssetId: makeUuid("20000000", 7),
          outputAssetId: makeUuid("20000000", 8),
          action: "generate",
          status: "queued",
          cost: 1,
          createdAt: oct25,
        },
      ],
    },
    {
      id: makeUuid("10000000", 4),
      title: "Skincare Product",
      selectedAssetId: makeUuid("20000000", 9),
      createdAt: oct24,
      updatedAt: oct24,
      assets: [
        {
          id: makeUuid("20000000", 9),
          key: "skincare-upload",
          kind: "upload",
          path: "/admuse-assets/samples/samples (9).png",
          headlineText: "HYDRATE",
        },
      ],
      messages: [
        {
          id: makeUuid("30000000", 9),
          role: "user",
          action: "generate",
          prompt: "Generate a bright morning skincare hero ad with water droplets.",
          inputAssetId: makeUuid("20000000", 9),
          createdAt: oct24,
        },
        {
          id: makeUuid("30000000", 10),
          role: "assistant",
          action: "generate",
          prompt:
            "Generation failed due to a temporary provider timeout. No credits were charged — you can retry anytime.",
          createdAt: oct24,
        },
      ],
      generations: [
        {
          id: makeUuid("40000000", 6),
          messageId: makeUuid("30000000", 10),
          sourceAssetId: makeUuid("20000000", 9),
          action: "generate",
          status: "failed",
          cost: 0,
          errorMessage:
            "The provider timed out before completing the render. Your 1 credit was refunded.",
          createdAt: oct24,
        },
      ],
    },
    {
      id: makeUuid("10000000", 5),
      title: "Coffee Brand",
      selectedAssetId: makeUuid("20000000", 11),
      createdAt: oct22,
      updatedAt: oct22,
      assets: [
        {
          id: makeUuid("20000000", 10),
          key: "coffee-upload",
          kind: "upload",
          path: "/admuse-assets/samples/samples (1).png",
        },
        {
          id: makeUuid("20000000", 11),
          key: "coffee-var-1",
          kind: "variation",
          path: "/admuse-assets/samples/samples (8).png",
          parentId: makeUuid("20000000", 10),
          headlineText: "BREWLINE",
        },
        {
          id: makeUuid("20000000", 12),
          key: "coffee-var-2",
          kind: "variation",
          path: "/admuse-assets/samples/samples (1).png",
          parentId: makeUuid("20000000", 10),
          headlineText: "BREWLINE",
        },
      ],
      messages: [
        {
          id: makeUuid("30000000", 11),
          role: "user",
          prompt: "Show our coffee cup in a calm morning light setting with beans.",
          createdAt: oct22,
        },
        {
          id: makeUuid("30000000", 12),
          role: "assistant",
          action: "generate",
          prompt: "Here are 2 concepts for your Brewline coffee campaign.",
          createdAt: oct22,
        },
      ],
      generations: [
        {
          id: makeUuid("40000000", 7),
          messageId: makeUuid("30000000", 12),
          sourceAssetId: makeUuid("20000000", 10),
          outputAssetId: makeUuid("20000000", 11),
          action: "generate",
          status: "succeeded",
          cost: 1,
          createdAt: oct22,
        },
        {
          id: makeUuid("40000000", 8),
          messageId: makeUuid("30000000", 12),
          sourceAssetId: makeUuid("20000000", 10),
          outputAssetId: makeUuid("20000000", 12),
          action: "generate",
          status: "succeeded",
          cost: 1,
          createdAt: oct22,
        },
      ],
    },
  ];
}

async function main() {
  const userId = (process.argv[2] ?? process.env["SEED_USER_ID"] ?? "").trim();
  if (!userId) {
    console.error(
      "Missing SEED_USER_ID. Set SEED_USER_ID=<clerk_user_id> in .env or pass it as an argument: npx tsx prisma/seed.ts <clerk_user_id>"
    );
    process.exitCode = 1;
    return;
  }

  const utcMonth = new Date().toISOString().slice(0, 7);
  const seedChats = buildSeedChats();

  await db.orm.public.User.upsert({
    create: { id: userId },
    update: {},
  });

  for (const chat of seedChats) {
    await db.orm.public.Chat.upsert({
      create: {
        id: chat.id,
        userId,
        title: chat.title,
        selectedAssetId: null,
        createdAt: chat.createdAt,
        updatedAt: chat.updatedAt,
      },
      update: {
        title: chat.title,
        updatedAt: chat.updatedAt,
      },
    });

    for (const asset of chat.assets) {
      await db.orm.public.Asset.upsert({
        create: {
          id: asset.id,
          userId,
          chatId: chat.id,
          parentId: asset.parentId ?? null,
          kind: asset.kind,
          cloudinaryPublicId: `sample/${userId}/${asset.key}`,
          cloudinaryAssetId: asset.path,
          width: 1024,
          height: 1024,
          format: "png",
          bytes: 0,
          headlineText: asset.headlineText ?? null,
          createdAt: chat.createdAt,
        },
        update: {
          cloudinaryAssetId: asset.path,
          headlineText: asset.headlineText ?? null,
        },
      });
    }

    if (chat.selectedAssetId) {
      await db.orm.public.Chat.where({ id: chat.id, userId }).updateFirst({
        selectedAssetId: chat.selectedAssetId,
      });
    }

    for (const msg of chat.messages) {
      await db.orm.public.Message.upsert({
        create: {
          id: msg.id,
          chatId: chat.id,
          userId,
          role: msg.role,
          action: msg.action ?? null,
          prompt: msg.prompt,
          inputAssetId: msg.inputAssetId ?? null,
          createdAt: msg.createdAt,
        },
        update: {
          prompt: msg.prompt,
        },
      });
    }

    for (const gen of chat.generations) {
      await db.orm.public.Generation.upsert({
        create: {
          id: gen.id,
          userId,
          messageId: gen.messageId,
          sourceAssetId: gen.sourceAssetId ?? null,
          outputAssetId: gen.outputAssetId ?? null,
          action: gen.action,
          status: gen.status,
          cost: gen.cost,
          idempotencyKey: `seed-${userId}-${gen.id}`,
          usageScope: `user:${userId}`,
          usageMonth: utcMonth,
          errorMessage: gen.errorMessage ?? null,
          createdAt: gen.createdAt,
        },
        update: {},
      });
    }
  }

  await db.orm.public.Usage.upsert({
    create: {
      id: makeUuid("50000000", 1),
      userId,
      usageScope: `user:${userId}`,
      month: utcMonth,
      used: 5,
    },
    update: {},
  });

  console.log(`Seeded ${seedChats.length} sample chats for user ${userId} (month ${utcMonth}).`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.close();
  });
