"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { requireUserId, requireWorkspace } from "@/lib/auth";
import {
  verifyBrandLogoForScope,
  verifyUploadForUser,
} from "@/lib/cloudinary/uploads";
import { upsertBrandKitForScope } from "@/lib/data/brand-kit";
import { getWorkspaceEntitlements } from "@/lib/entitlements";
import { HEX_COLOR_PATTERN, type HeadlineStyle } from "@/lib/headline-styles";
import { processMessageGenerations } from "@/lib/jobs/generations";
import type { UploadReference, VerifiedUpload } from "@/lib/uploads";
import {
  createChatForUser,
  deleteAccountForUser,
  deleteChatForUser,
  getBillingSummaryForWorkspace,
  getChatForUser,
  listChatsForUser,
  retryFailedGenerationsForUser,
  retryVariationForUser,
  selectVariationForUser,
  sendPromptForUser,
  updateAdCopyForUser,
  updateAspectRatioForUser,
  updateHeadlineForUser,
} from "@/lib/data/chats";
import type { AspectRatio, PromptAction } from "@/lib/data/studio";

const uploadReferenceSchema = z.object({
  publicId: z.string().trim().min(1).max(500),
  assetId: z.string().trim().min(1).max(200),
});

const createChatSchema = z
  .object({
    title: z.string().trim().max(120).optional(),
    upload: uploadReferenceSchema.optional(),
  })
  .optional();

const chatIdSchema = z.string().trim().min(1);

const sendPromptSchema = z.object({
  chatId: chatIdSchema,
  prompt: z.string().trim().min(1).max(500),
  upload: uploadReferenceSchema.optional(),
  requestId: z.string().trim().min(8).max(120).optional(),
  mode: z.enum(["generate", "edit", "background", "remove"]).optional(),
});

const retryGenerationSchema = z.object({
  chatId: chatIdSchema,
  generationId: z.string().trim().min(1).optional(),
});

const selectVariationSchema = z.object({
  chatId: chatIdSchema,
  assetId: z.string().trim().min(1),
});

const updateHeadlineSchema = z.object({
  chatId: chatIdSchema,
  headline: z.string().max(40),
  headlineStyle: z
    .enum(["top_light", "top_dark", "bottom_light", "bottom_dark"])
    .optional(),
});

const updateAdCopySchema = z.object({
  chatId: chatIdSchema,
  headline: z.string().max(40),
  subheadline: z.string().max(80),
  ctaText: z.string().max(24),
  headlineStyle: z
    .enum(["top_light", "top_dark", "bottom_light", "bottom_dark"])
    .optional(),
  showBrandLogo: z.boolean(),
});

const saveBrandKitSchema = z.object({
  brandName: z.string().trim().max(40),
  accentColor: z.string().trim().regex(HEX_COLOR_PATTERN),
  logoUpload: uploadReferenceSchema.optional(),
  removeLogo: z.boolean().optional(),
});

const updateAspectRatioSchema = z.object({
  chatId: chatIdSchema,
  aspectRatio: z.enum(["1:1", "4:5", "16:9"]),
});

export async function listChatsAction() {
  const { scope, entitlements } = await getWorkspaceEntitlements();
  return listChatsForUser(scope, entitlements);
}

export async function getChatAction(chatId: string) {
  const { scope, entitlements } = await getWorkspaceEntitlements();
  const parsedId = chatIdSchema.parse(chatId);
  return getChatForUser(scope, parsedId, entitlements);
}

export async function getBillingSummaryAction() {
  const { entitlements } = await getWorkspaceEntitlements();
  return getBillingSummaryForWorkspace(entitlements);
}

export async function getCreditsAction() {
  const { entitlements } = await getWorkspaceEntitlements();
  const summary = await getBillingSummaryForWorkspace(entitlements);
  return summary.remaining;
}

export async function createChatAction(input?: {
  title?: string;
  upload?: UploadReference;
}) {
  const scope = await requireWorkspace();
  const parsed = createChatSchema.parse(input);
  let upload: VerifiedUpload | undefined;
  if (parsed?.upload) {
    upload = await verifyUploadForUser(scope.userId, parsed.upload);
  }
  const chat = await createChatForUser(scope, {
    title: parsed?.title,
    upload,
  });
  revalidatePath("/");
  return chat;
}

export async function deleteChatAction(chatId: string) {
  const scope = await requireWorkspace();
  const parsedId = chatIdSchema.parse(chatId);
  const deleted = await deleteChatForUser(scope, parsedId);
  if (!deleted) {
    throw new Error("Chat not found");
  }
  revalidatePath("/");
  revalidatePath("/profile");
  return { ok: true as const };
}

const deleteAccountSchema = z.object({
  confirmation: z.literal("DELETE"),
});

export async function deleteAccountAction(input: { confirmation: string }) {
  const userId = await requireUserId();
  deleteAccountSchema.parse(input);
  await deleteAccountForUser(userId);
  return { ok: true as const };
}

export async function sendPromptAction(input: {
  chatId: string;
  prompt: string;
  upload?: UploadReference;
  requestId?: string;
  mode?: PromptAction;
}) {
  const { scope, entitlements } = await getWorkspaceEntitlements();
  const parsed = sendPromptSchema.parse(input);
  const mode = parsed.mode ?? "generate";
  if (mode !== "generate" && parsed.upload) {
    throw new Error("Edit actions apply to the selected ad version, not a new upload.");
  }
  const upload = parsed.upload
    ? await verifyUploadForUser(scope.userId, parsed.upload)
    : undefined;
  const result = await sendPromptForUser(scope, parsed.chatId, parsed.prompt, {
    upload,
    requestId: parsed.requestId,
    mode,
    entitlements,
  });
  if (!result) {
    throw new Error("Chat not found");
  }
  const messageId = result.messageId;
  if (messageId) {
    after(async () => {
      await processMessageGenerations(messageId);
    });
  }
  revalidatePath("/");
  return result.chat;
}

export async function retryGenerationAction(input: {
  chatId: string;
  generationId?: string;
}) {
  const { scope, entitlements } = await getWorkspaceEntitlements();
  const parsed = retryGenerationSchema.parse(input);
  const result = parsed.generationId
    ? await retryVariationForUser(
        scope,
        parsed.chatId,
        parsed.generationId,
        entitlements
      )
    : await retryFailedGenerationsForUser(scope, parsed.chatId, entitlements);
  if (!result) {
    throw new Error("Chat or generation not found");
  }
  const messageId = result.messageId;
  if (messageId) {
    after(async () => {
      await processMessageGenerations(messageId);
    });
  }
  revalidatePath("/");
  return result.chat;
}

export async function selectVariationAction(input: {
  chatId: string;
  assetId: string;
}) {
  const { scope, entitlements } = await getWorkspaceEntitlements();
  const parsed = selectVariationSchema.parse(input);
  const chat = await selectVariationForUser(scope, parsed.chatId, parsed.assetId);
  if (!chat) {
    throw new Error("Chat or asset not found");
  }
  revalidatePath("/");
  return (await getChatForUser(scope, parsed.chatId, entitlements)) ?? chat;
}

export async function updateHeadlineAction(input: {
  chatId: string;
  headline: string;
  headlineStyle?: HeadlineStyle;
}) {
  const { scope, entitlements } = await getWorkspaceEntitlements();
  const parsed = updateHeadlineSchema.parse(input);
  const chat = await updateHeadlineForUser(
    scope,
    parsed.chatId,
    parsed.headline,
    parsed.headlineStyle
  );
  if (!chat) {
    throw new Error("Chat not found");
  }
  revalidatePath("/");
  return (await getChatForUser(scope, parsed.chatId, entitlements)) ?? chat;
}

export async function updateAdCopyAction(input: {
  chatId: string;
  headline: string;
  subheadline: string;
  ctaText: string;
  headlineStyle?: HeadlineStyle;
  showBrandLogo: boolean;
}) {
  const { scope, entitlements } = await getWorkspaceEntitlements();
  const parsed = updateAdCopySchema.parse(input);
  const chat = await updateAdCopyForUser(scope, parsed.chatId, parsed);
  if (!chat) {
    throw new Error("Chat not found");
  }
  revalidatePath("/");
  return (await getChatForUser(scope, parsed.chatId, entitlements)) ?? chat;
}

export async function saveBrandKitAction(input: {
  brandName: string;
  accentColor: string;
  logoUpload?: UploadReference;
  removeLogo?: boolean;
}) {
  const scope = await requireWorkspace();
  const parsed = saveBrandKitSchema.parse(input);
  let logo: VerifiedUpload | null = null;
  if (parsed.logoUpload && !parsed.removeLogo) {
    logo = await verifyBrandLogoForScope(scope, parsed.logoUpload);
  }
  const brandKit = await upsertBrandKitForScope(scope, {
    brandName: parsed.brandName,
    accentColor: parsed.accentColor,
    logo,
    removeLogo: parsed.removeLogo,
  });
  revalidatePath("/profile");
  revalidatePath("/");
  return brandKit;
}

export async function updateAspectRatioAction(input: {
  chatId: string;
  aspectRatio: AspectRatio;
}) {
  const { scope, entitlements } = await getWorkspaceEntitlements();
  const parsed = updateAspectRatioSchema.parse(input);
  const result = await updateAspectRatioForUser(
    scope,
    parsed.chatId,
    parsed.aspectRatio,
    entitlements
  );
  if (!result) {
    throw new Error("Chat not found");
  }
  if (result.messageId) {
    const messageId = result.messageId;
    after(async () => {
      await processMessageGenerations(messageId);
    });
  }
  revalidatePath("/");
  return result.chat;
}
