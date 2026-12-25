import { randomUUID } from "node:crypto";
import { clerkClient } from "@clerk/nextjs/server";
import type { WorkspaceScope } from "@/lib/auth";
import {
  FREE_DOWNLOAD_MAX_WIDTH,
  FREE_HISTORY_CHAT_LIMIT,
  resolveWorkspaceEntitlements,
  type BillingSummary,
  type WorkspaceEntitlements,
} from "@/lib/entitlements";
import { db } from "@/prisma/db";
import { getBrandKitForScope } from "./brand-kit";
import {
  deleteCloudinaryAssets,
  isRealCloudinaryAsset,
  signedImageUrl,
} from "@/lib/cloudinary/uploads";
import {
  buildDownloadSlug,
  signedPreviewImageUrl,
} from "@/lib/cloudinary/transforms";
import { normalizeHeadlineStyle, type HeadlineStyle } from "@/lib/headline-styles";
import {
  EDIT_ACTION_COST,
  GENERATION_VARIATION_COUNT,
  GENERATION_VARIATION_COST,
} from "@/lib/jobs/generations";
import type { VerifiedUpload } from "@/lib/uploads";
import type {
  AspectRatio,
  JobStatus,
  PromptAction,
  StudioAction,
  StudioAsset,
  StudioChat,
  StudioMessage,
  StudioMessageSender,
  StudioMessageStatus,
  StudioVariation,
} from "./studio";

const DEFAULT_MONTHLY_LIMIT = 10;

function toScope(scopeOrUserId: WorkspaceScope | string): WorkspaceScope {
  return typeof scopeOrUserId === "string"
    ? { userId: scopeOrUserId, orgId: null }
    : scopeOrUserId;
}

function chatScopeWhere(scope: WorkspaceScope, chatId?: string) {
  if (scope.orgId !== null) {
    return chatId
      ? { id: chatId, organizationId: scope.orgId }
      : { organizationId: scope.orgId };
  }
  return chatId
    ? { id: chatId, userId: scope.userId, organizationId: null }
    : { userId: scope.userId, organizationId: null };
}

async function loadSenderMap(
  userIds: string[]
): Promise<Map<string, StudioMessageSender>> {
  const map = new Map<string, StudioMessageSender>();
  if (userIds.length === 0) return map;

  try {
    const clerk = await clerkClient();
    const { data } = await clerk.users.getUserList({
      userId: userIds,
      limit: userIds.length,
    });
    for (const user of data) {
      const fullName = [user.firstName, user.lastName]
        .filter(Boolean)
        .join(" ")
        .trim();
      const name =
        fullName ||
        user.username ||
        user.emailAddresses[0]?.emailAddress ||
        "Teammate";
      map.set(user.id, {
        userId: user.id,
        name,
        imageUrl: user.imageUrl || undefined,
      });
    }
  } catch (error) {
    console.error("Failed to load team message senders", error);
  }

  return map;
}

export class InsufficientCreditsError extends Error {
  constructor(message = "Not enough credits left this month.") {
    super(message);
    this.name = "InsufficientCreditsError";
  }
}

export class GenerationInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GenerationInputError";
  }
}

export class SoleTeamAdminError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SoleTeamAdminError";
  }
}

export interface PromptRunResult {
  chat: StudioChat;
  messageId: string;
}

interface GenerationForDisplay {
  id: string;
  status: "queued" | "running" | "succeeded" | "failed";
  action: StudioAction;
  errorMessage: string | null;
  outputAssetId: string | null;
  variationIndex: number;
  idempotencyKey: string;
  createdAt: Date;
}

function getCurrentUtcMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "sqlState" in error &&
    (error as { sqlState?: unknown }).sqlState === "23505"
  );
}

function normalizeAspectRatio(value: string | null | undefined): AspectRatio {
  if (value === "4:5" || value === "16:9") return value;
  return "1:1";
}

function formatTimestamp(date: Date): string {
  const now = new Date();
  const sameDay =
    date.getUTCFullYear() === now.getUTCFullYear() &&
    date.getUTCMonth() === now.getUTCMonth() &&
    date.getUTCDate() === now.getUTCDate();
  if (sameDay) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function resolveAssetUrl(asset: {
  cloudinaryPublicId: string;
  cloudinaryAssetId: string;
  format: string;
}): string {
  // Static sample assets bundled with the app remain local placeholders.
  if (asset.cloudinaryAssetId.startsWith("/admuse-assets/")) {
    return asset.cloudinaryAssetId;
  }
  if (asset.cloudinaryPublicId.startsWith("/admuse-assets/")) {
    return asset.cloudinaryPublicId;
  }
  return signedImageUrl(asset.cloudinaryPublicId, asset.format);
}

function mapGenerationStatus(
  status: "queued" | "running" | "succeeded" | "failed"
): JobStatus {
  switch (status) {
    case "queued":
      return "waiting";
    case "running":
      return "generating";
    case "failed":
      return "failed";
    case "succeeded":
      return "done";
  }
}

function defaultEntitlementsForScope(
  scope: WorkspaceScope
): WorkspaceEntitlements {
  return resolveWorkspaceEntitlements({
    userId: scope.userId,
    orgId: scope.orgId,
    orgRole: null,
    has: () => false,
  });
}

function assistantMessageForAction(
  action: PromptAction,
  variationCount = GENERATION_VARIATION_COUNT
): string {
  switch (action) {
    case "edit":
      return "Applying your edit to the selected version and generating a new version.";
    case "background":
      return "Replacing the background and generating a new version.";
    case "remove":
      return "Removing that from the selected version and generating a new version.";
    default:
      return `Generating ${variationCount} ad variations from your product photo.`;
  }
}

function versionActionLabel(
  action: StudioAction | undefined,
  kind: "upload" | "variation" | "edit" | "fill_16_9"
): string {
  if (kind === "variation") return "Original";
  if (kind === "fill_16_9") return "16:9";
  switch (action) {
    case "edit":
      return "Edit";
    case "background":
      return "Background";
    case "remove":
      return "Remove";
    default:
      return "Edit";
  }
}

function generationJobLabel(action: StudioAction, slot: number): string {
  switch (action) {
    case "edit":
      return "edit";
    case "background":
      return "background edit";
    case "remove":
      return "remove edit";
    case "fill_16_9":
      return "16:9 fill";
    default:
      return `variation ${slot + 1}`;
  }
}

/**
 * Picks the newest generation per variation slot. Legacy seed rows all have
 * slot 0, so each seed row gets its own slot in newest-first order.
 */
function latestGenerationSlots<T extends GenerationForDisplay>(
  generations: T[]
): { slot: number; generation: T }[] {
  const sorted = [...generations].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
  );
  const slots = new Map<number, T>();
  let legacyIndex = 0;

  for (const generation of sorted) {
    const slot = generation.idempotencyKey.startsWith("seed-")
      ? legacyIndex++
      : generation.variationIndex;
    if (!slots.has(slot)) {
      slots.set(slot, generation);
    }
  }

  return [...slots.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([slot, generation]) => ({ slot, generation }));
}

function buildVariationJobs(
  generations: GenerationForDisplay[],
  assetById: Map<string, { id: string; cloudinaryPublicId: string; cloudinaryAssetId: string; format: string }>,
  title: string
): StudioVariation[] {
  const jobs: StudioVariation[] = [];

  for (const { slot, generation } of latestGenerationSlots(generations)) {
    const outputAsset = generation.outputAssetId
      ? assetById.get(generation.outputAssetId)
      : undefined;
    const alt = `${title} ${generationJobLabel(generation.action, slot)}`;

    if (generation.status === "succeeded" && outputAsset) {
      jobs.push({
        generationId: generation.id,
        slot,
        status: "done",
        assetId: outputAsset.id,
        url: resolveAssetUrl(outputAsset),
        alt,
        action: generation.action,
        canRetry: false,
      });
      continue;
    }

    if (generation.status === "succeeded") {
      jobs.push({
        generationId: generation.id,
        slot,
        status: "failed",
        alt,
        action: generation.action,
        errorMessage: "The generated image could not be loaded.",
        canRetry: true,
      });
      continue;
    }

    const status = mapGenerationStatus(generation.status);
    jobs.push({
      generationId: generation.id,
      slot,
      status,
      alt,
      action: generation.action,
      errorMessage:
        status === "failed"
          ? generation.errorMessage ??
            "Generation failed. Your credit was refunded."
          : undefined,
      canRetry: status === "failed",
    });
  }

  return jobs;
}

function aggregateVariationJobs(jobs: StudioVariation[]): {
  status: JobStatus;
  errorMessage?: string;
  hasLive: boolean;
} {
  if (jobs.length === 0) {
    return { status: "done", hasLive: false };
  }
  if (jobs.some((job) => job.status === "generating")) {
    return { status: "generating", hasLive: true };
  }
  if (jobs.some((job) => job.status === "waiting")) {
    return { status: "waiting", hasLive: true };
  }
  if (jobs.some((job) => job.status === "done")) {
    return { status: "done", hasLive: false };
  }
  if (jobs.some((job) => job.status === "failed")) {
    const failed = jobs.find((job) => job.status === "failed");
    return {
      status: "failed",
      errorMessage: failed?.errorMessage ?? "Generation failed.",
      hasLive: false,
    };
  }
  return { status: "done", hasLive: false };
}

async function mapChatsWithRelations(
  scopeOrUserId: WorkspaceScope | string,
  chatId?: string,
  options?: { hdDownload?: boolean; historyLimit?: number | null }
): Promise<StudioChat[]> {
  const scope = toScope(scopeOrUserId);
  const allChatRows = await db.orm.public.Chat.where(
    chatScopeWhere(scope, chatId)
  )
    .orderBy((c) => c.updatedAt.desc())
    .include("messages", (m) => m.orderBy((row) => row.createdAt.asc()))
    .include("assets", (a) => a.orderBy((row) => row.createdAt.asc()))
    .all();

  const chatRows =
    !chatId && options?.historyLimit && options.historyLimit > 0
      ? allChatRows.slice(0, options.historyLimit)
      : allChatRows;

  if (chatRows.length === 0) {
    return [];
  }

  const messageIds = chatRows.flatMap((c) => c.messages.map((m) => m.id));
  const teamUserIds =
    scope.orgId !== null
      ? Array.from(
          new Set(
            chatRows.flatMap((c) =>
              c.messages
                .filter(
                  (m): m is typeof m & { userId: string } =>
                    m.role === "user" && m.userId !== null
                )
                .map((m) => m.userId)
            )
          )
        )
      : [];

  const [generationRows, senderMap, brandKit] = await Promise.all([
    messageIds.length > 0
      ? db.orm.public.Generation.where((g) => g.messageId.in(messageIds))
          .orderBy((g) => g.createdAt.desc())
          .all()
      : Promise.resolve([]),
    loadSenderMap(teamUserIds),
    getBrandKitForScope(scope),
  ]);

  const gensByMessageId = new Map<string, typeof generationRows>();
  const outputGenByAssetId = new Map<string, (typeof generationRows)[number]>();
  for (const gen of generationRows) {
    const list = gensByMessageId.get(gen.messageId) ?? [];
    list.push(gen);
    gensByMessageId.set(gen.messageId, list);
    if (gen.outputAssetId && gen.status === "succeeded") {
      outputGenByAssetId.set(gen.outputAssetId, gen);
    }
  }

  return chatRows.map((chat) => {
    const assetById = new Map(chat.assets.map((a) => [a.id, a]));
    const uploadAssets = chat.assets.filter((a) => a.kind === "upload");
    const uploadAsset = uploadAssets[uploadAssets.length - 1];
    const variationAssets = chat.assets.filter((a) => a.kind !== "upload");
    const versionNumberById = new Map<string, number>();
    variationAssets.forEach((asset, index) => {
      versionNumberById.set(asset.id, index + 1);
    });
    const displayAssets =
      variationAssets.length > 0
        ? variationAssets
        : uploadAsset
          ? [uploadAsset]
          : [];

    const selectedAsset =
      (chat.selectedAssetId &&
      displayAssets.some((a) => a.id === chat.selectedAssetId)
        ? assetById.get(chat.selectedAssetId)
        : undefined) ?? displayAssets[0];

    const variations: StudioAsset[] = displayAssets.map((a) => {
      if (a.kind === "upload") {
        return {
          id: a.id,
          url: resolveAssetUrl(a),
          alt: `${chat.title} product`,
          kind: a.kind,
          isEditable: false,
        };
      }
      const versionNumber = versionNumberById.get(a.id) ?? 1;
      const outputGen = outputGenByAssetId.get(a.id);
      const action: StudioAction | undefined =
        outputGen?.action ??
        (a.kind === "variation"
          ? "generate"
          : a.kind === "fill_16_9"
            ? "fill_16_9"
            : undefined);
      const actionLabel = versionActionLabel(action, a.kind);
      const parentVersion = a.parentId
        ? versionNumberById.get(a.parentId)
        : undefined;

      return {
        id: a.id,
        url: resolveAssetUrl(a),
        alt: `${chat.title} V${versionNumber} ${actionLabel}`,
        kind: a.kind,
        action,
        parentId: a.parentId ?? undefined,
        versionLabel: `V${versionNumber} · ${actionLabel}`,
        parentVersionLabel: parentVersion ? `from V${parentVersion}` : undefined,
        isEditable: isRealCloudinaryAsset(a),
      };
    });

    const jobsByMessageId = new Map<string, StudioVariation[]>();
    for (const message of chat.messages) {
      const msgGens = gensByMessageId.get(message.id) ?? [];
      if (msgGens.length > 0) {
        jobsByMessageId.set(
          message.id,
          buildVariationJobs(msgGens, assetById, chat.title)
        );
      }
    }

    const messages: StudioMessage[] = chat.messages.map((m) => {
      const jobs = jobsByMessageId.get(m.id);
      const outputAssets: StudioAsset[] = (jobs ?? [])
        .filter(
          (job) =>
            job.status === "done" && job.assetId && job.url
        )
        .map((job) => ({
          id: job.assetId!,
          url: job.url!,
          alt: job.alt,
        }));

      const inputAsset = m.inputAssetId
        ? assetById.get(m.inputAssetId)
        : undefined;

      return {
        id: m.id,
        role: m.role,
        content: m.prompt,
        timestamp: formatTimestamp(m.createdAt),
        ...(scope.orgId !== null && m.role === "user"
          ? {
              sender:
                (m.userId ? senderMap.get(m.userId) : undefined) ?? {
                  userId: m.userId ?? "former-member",
                  name: m.userId ? "Teammate" : "Former member",
                },
            }
          : {}),
        attachmentUrl: inputAsset ? resolveAssetUrl(inputAsset) : undefined,
        variations: outputAssets.length > 0 ? outputAssets : undefined,
        variationJobs: jobs,
      };
    });

    let latestJobs: StudioVariation[] = [];
    for (let index = chat.messages.length - 1; index >= 0; index -= 1) {
      const message = chat.messages[index];
      const jobs = jobsByMessageId.get(message.id);
      if (jobs && jobs.length > 0) {
        latestJobs = jobs;
        break;
      }
    }
    const aggregate = aggregateVariationJobs(latestJobs);

    const aspectRatio = normalizeAspectRatio(chat.aspectRatio);
    const fill16x9Asset =
      selectedAsset && aspectRatio === "16:9"
        ? selectedAsset.kind === "fill_16_9"
          ? selectedAsset
          : [...chat.assets]
              .reverse()
              .find(
                (a) => a.kind === "fill_16_9" && a.parentId === selectedAsset.id
              )
        : undefined;
    const effectivePreviewAsset = fill16x9Asset ?? selectedAsset;
    const selectedVariation = effectivePreviewAsset
      ? variations.find((v) => v.id === effectivePreviewAsset.id)
      : undefined;
    const previewHeadlineText = selectedAsset?.headlineText ?? "";
    const previewSubheadlineText = selectedAsset?.subheadlineText ?? "";
    const previewCtaText = selectedAsset?.ctaText ?? "";
    const previewShowBrandLogo = Boolean(selectedAsset?.showBrandLogo);
    const previewBrandLogoPublicId =
      previewShowBrandLogo && brandKit.logoPublicId
        ? brandKit.logoPublicId
        : null;
    const previewHeadlineStyle = normalizeHeadlineStyle(
      selectedAsset?.headlineStyle
    );
    const effectiveAspectForTransform: AspectRatio =
      effectivePreviewAsset?.kind === "fill_16_9"
        ? "16:9"
        : aspectRatio === "16:9"
          ? "1:1"
          : aspectRatio;
    const previewUrl = effectivePreviewAsset
      ? isRealCloudinaryAsset(effectivePreviewAsset)
        ? signedPreviewImageUrl({
            publicId: effectivePreviewAsset.cloudinaryPublicId,
            format: effectivePreviewAsset.format,
            aspectRatio: effectiveAspectForTransform,
            headlineText: previewHeadlineText,
            headlineStyle: previewHeadlineStyle,
            subheadlineText: previewSubheadlineText,
            ctaText: previewCtaText,
            ctaColor: brandKit.accentColor,
            brandLogoPublicId: previewBrandLogoPublicId,
          })
        : resolveAssetUrl(effectivePreviewAsset)
      : undefined;
    const downloadUrl = effectivePreviewAsset
      ? isRealCloudinaryAsset(effectivePreviewAsset)
        ? signedPreviewImageUrl({
            publicId: effectivePreviewAsset.cloudinaryPublicId,
            format: effectivePreviewAsset.format,
            aspectRatio: effectiveAspectForTransform,
            headlineText: previewHeadlineText,
            headlineStyle: previewHeadlineStyle,
            subheadlineText: previewSubheadlineText,
            ctaText: previewCtaText,
            ctaColor: brandKit.accentColor,
            brandLogoPublicId: previewBrandLogoPublicId,
            downloadFilename: buildDownloadSlug({
              chatTitle: chat.title,
              versionLabel: selectedVariation?.versionLabel,
              aspectRatio,
            }),
            maxDownloadWidth:
              options?.hdDownload === false
                ? FREE_DOWNLOAD_MAX_WIDTH
                : undefined,
          })
        : resolveAssetUrl(effectivePreviewAsset)
      : undefined;

    return {
      id: chat.id,
      title: chat.title,
      updatedAt: formatTimestamp(chat.updatedAt),
      thumbnailUrl: selectedAsset
        ? resolveAssetUrl(selectedAsset)
        : uploadAsset
          ? resolveAssetUrl(uploadAsset)
          : "/admuse-assets/samples/samples (2).png",
      status: aggregate.status,
      errorMessage: aggregate.errorMessage,
      productImageUrl: uploadAsset ? resolveAssetUrl(uploadAsset) : undefined,
      selectedAssetId: selectedAsset?.id,
      aspectRatio,
      headline: previewHeadlineText,
      headlineStyle: previewHeadlineStyle,
      subheadline: previewSubheadlineText,
      ctaText: previewCtaText,
      showBrandLogo: previewShowBrandLogo,
      previewUrl,
      downloadUrl,
      messages,
      variations,
    };
  });
}

export async function listChatsForUser(
  scopeOrUserId: WorkspaceScope | string,
  entitlements?: WorkspaceEntitlements
): Promise<StudioChat[]> {
  return mapChatsWithRelations(scopeOrUserId, undefined, {
    hdDownload: entitlements?.hdDownload,
    historyLimit:
      entitlements && !entitlements.fullHistory
        ? FREE_HISTORY_CHAT_LIMIT
        : null,
  });
}

export async function getChatForUser(
  scopeOrUserId: WorkspaceScope | string,
  chatId: string,
  entitlements?: WorkspaceEntitlements
): Promise<StudioChat | null> {
  const chats = await mapChatsWithRelations(scopeOrUserId, chatId, {
    hdDownload: entitlements?.hdDownload,
  });
  return chats[0] ?? null;
}

export async function getMessageStatusForUser(
  scopeOrUserId: WorkspaceScope | string,
  messageId: string
): Promise<StudioMessageStatus | null> {
  const scope = toScope(scopeOrUserId);
  const message = await db.orm.public.Message.where({
    id: messageId,
  }).first();
  if (!message) return null;

  const chat = await db.orm.public.Chat.where(
    chatScopeWhere(scope, message.chatId)
  ).first();
  if (!chat) return null;

  const [generations, assets] = await Promise.all([
    db.orm.public.Generation.where({ messageId })
      .orderBy((g) => g.createdAt.desc())
      .all(),
    db.orm.public.Asset.where({ chatId: chat.id }).all(),
  ]);
  const assetById = new Map(assets.map((a) => [a.id, a]));
  const jobs = buildVariationJobs(generations, assetById, chat.title);
  const aggregate = aggregateVariationJobs(jobs);

  return {
    messageId,
    chatId: chat.id,
    status: aggregate.status,
    errorMessage: aggregate.errorMessage,
    hasLive: aggregate.hasLive,
    variations: jobs,
  };
}

export async function ensureUser(userId: string): Promise<void> {
  await db.orm.public.User.upsert({
    create: { id: userId },
    update: {},
  });
}

export async function createChatForUser(
  scopeOrUserId: WorkspaceScope | string,
  input?: { title?: string; upload?: VerifiedUpload }
): Promise<StudioChat> {
  const scope = toScope(scopeOrUserId);
  await ensureUser(scope.userId);

  const createdChatId = await db.transaction(async (tx) => {
    const chat = await tx.orm.public.Chat.create({
      userId: scope.userId,
      organizationId: scope.orgId,
      title: input?.title?.trim() || "New Campaign",
      selectedAssetId: null,
    });

    if (input?.upload) {
      const asset = await tx.orm.public.Asset.create({
        userId: scope.userId,
        chatId: chat.id,
        parentId: null,
        kind: "upload",
        cloudinaryPublicId: input.upload.publicId,
        cloudinaryAssetId: input.upload.assetId,
        width: input.upload.width,
        height: input.upload.height,
        format: input.upload.format,
        bytes: input.upload.bytes,
        headlineText: null,
      });

      await tx.orm.public.Chat.where({ id: chat.id }).updateFirst({
        selectedAssetId: asset.id,
      });
    }

    return chat.id;
  });

  const created = await getChatForUser(scope, createdChatId);
  if (!created) {
    throw new Error("Failed to load created chat");
  }
  return created;
}

export async function deleteChatForUser(
  scopeOrUserId: WorkspaceScope | string,
  chatId: string
): Promise<boolean> {
  const scope = toScope(scopeOrUserId);
  const chat = await db.orm.public.Chat.where(chatScopeWhere(scope, chatId))
    .include("assets")
    .first();
  if (!chat) {
    return false;
  }

  const publicIds = chat.assets
    .filter(isRealCloudinaryAsset)
    .map((asset) => asset.cloudinaryPublicId);
  await deleteCloudinaryAssets(publicIds);

  const deleted = await db.orm.public.Chat.where(
    chatScopeWhere(scope, chatId)
  ).deleteAndCount();
  return deleted > 0;
}

/**
 * Deletes a user's Personal Postgres rows (preserving Team rows via ON DELETE SET NULL).
 * Idempotent: safe to re-run if a later step fails.
 */
export async function deletePersonalDataAndDetachTeamRows(
  userId: string
): Promise<void> {
  const personalUsageScope = `user:${userId}`;
  await db.transaction(async (tx) => {
    await tx.orm.public.Chat.where({
      userId,
      organizationId: null,
    }).deleteAndCount();

    await tx.orm.public.Usage.where({
      usageScope: personalUsageScope,
    }).deleteAndCount();

    await tx.orm.public.BrandKit.where({
      usageScope: personalUsageScope,
    }).deleteAndCount();

    // Deleting User triggers ON DELETE SET NULL on remaining Team Chat, Message, Asset, Generation, and Usage rows.
    await tx.orm.public.User.where({ id: userId }).deleteAndCount();
  });
}

/**
 * Deletes a user's account in a retry-safe order with Clerk last:
 * 1. Block if the user is the sole admin of any Clerk organization.
 * 2. Delete Personal Cloudinary images (idempotent).
 * 3. Delete Personal Postgres data & detach Team data (transactional, idempotent).
 * 4. Delete the Clerk user last.
 */
export async function deleteAccountForUser(userId: string): Promise<void> {
  const clerk = await clerkClient();
  const memberships = await clerk.users.getOrganizationMembershipList({
    userId,
    limit: 100,
  });

  const soleAdminOrgNames: string[] = [];
  for (const membership of memberships.data) {
    if (membership.role === "org:admin") {
      const admins = await clerk.organizations.getOrganizationMembershipList({
        organizationId: membership.organization.id,
        role: ["org:admin"],
        limit: 2,
      });
      if (admins.totalCount <= 1) {
        soleAdminOrgNames.push(membership.organization.name);
      }
    }
  }

  if (soleAdminOrgNames.length > 0) {
    throw new SoleTeamAdminError(
      `You are the only admin of ${soleAdminOrgNames.join(", ")}. Assign another admin or delete the team before deleting your account.`
    );
  }

  const personalChats = await db.orm.public.Chat.where({
    userId,
    organizationId: null,
  })
    .include("assets")
    .all();

  const personalBrandKit = await db.orm.public.BrandKit.where({
    usageScope: `user:${userId}`,
  }).first();

  const personalPublicIds = personalChats
    .flatMap((chat) => chat.assets)
    .filter(isRealCloudinaryAsset)
    .map((asset) => asset.cloudinaryPublicId);

  if (personalBrandKit?.logoPublicId) {
    personalPublicIds.push(personalBrandKit.logoPublicId);
  }

  await deleteCloudinaryAssets(personalPublicIds);
  await deletePersonalDataAndDetachTeamRows(userId);
  await clerk.users.deleteUser(userId);
}

export async function selectVariationForUser(
  scopeOrUserId: WorkspaceScope | string,
  chatId: string,
  assetId: string
): Promise<StudioChat | null> {
  const scope = toScope(scopeOrUserId);
  const chat = await db.orm.public.Chat.where(
    chatScopeWhere(scope, chatId)
  ).first();
  if (!chat) {
    return null;
  }

  const asset = await db.orm.public.Asset.where({
    id: assetId,
    chatId,
  }).first();
  if (!asset) {
    return null;
  }

  const updated = await db.orm.public.Chat.where(
    chatScopeWhere(scope, chatId)
  ).updateFirst({
    selectedAssetId: asset.id,
    updatedAt: new Date(),
  });
  if (!updated) {
    return null;
  }

  return getChatForUser(scope, chatId);
}

export async function updateHeadlineForUser(
  scopeOrUserId: WorkspaceScope | string,
  chatId: string,
  headline: string,
  headlineStyle?: HeadlineStyle
): Promise<StudioChat | null> {
  const scope = toScope(scopeOrUserId);
  const chat = await db.orm.public.Chat.where(
    chatScopeWhere(scope, chatId)
  ).first();
  if (!chat) {
    return null;
  }

  await db.transaction(async (tx) => {
    if (chat.selectedAssetId) {
      await tx.orm.public.Asset.where({
        id: chat.selectedAssetId,
        chatId,
      }).updateFirst({
        headlineText: headline,
        ...(headlineStyle
          ? { headlineStyle: normalizeHeadlineStyle(headlineStyle) }
          : {}),
      });
    }

    await tx.orm.public.Chat.where(chatScopeWhere(scope, chatId)).updateFirst({
      updatedAt: new Date(),
    });
  });

  return getChatForUser(scope, chatId);
}

export async function updateAdCopyForUser(
  scopeOrUserId: WorkspaceScope | string,
  chatId: string,
  input: {
    headline: string;
    subheadline: string;
    ctaText: string;
    headlineStyle?: HeadlineStyle;
    showBrandLogo: boolean;
  }
): Promise<StudioChat | null> {
  const scope = toScope(scopeOrUserId);
  const chat = await db.orm.public.Chat.where(
    chatScopeWhere(scope, chatId)
  ).first();
  if (!chat) {
    return null;
  }

  await db.transaction(async (tx) => {
    if (chat.selectedAssetId) {
      await tx.orm.public.Asset.where({
        id: chat.selectedAssetId,
        chatId,
      }).updateFirst({
        headlineText: input.headline,
        subheadlineText: input.subheadline,
        ctaText: input.ctaText,
        showBrandLogo: input.showBrandLogo,
        ...(input.headlineStyle
          ? { headlineStyle: normalizeHeadlineStyle(input.headlineStyle) }
          : {}),
      });
    }

    await tx.orm.public.Chat.where(chatScopeWhere(scope, chatId)).updateFirst({
      updatedAt: new Date(),
    });
  });

  return getChatForUser(scope, chatId);
}

export async function updateAspectRatioForUser(
  scopeOrUserId: WorkspaceScope | string,
  chatId: string,
  aspectRatio: AspectRatio,
  entitlementsArg?: WorkspaceEntitlements
): Promise<PromptRunResult | null> {
  const scope = toScope(scopeOrUserId);
  const entitlements = entitlementsArg ?? defaultEntitlementsForScope(scope);
  await ensureUser(scope.userId);

  const chatRow = await db.orm.public.Chat.where(
    chatScopeWhere(scope, chatId)
  ).first();
  if (!chatRow) {
    return null;
  }

  if (aspectRatio !== "16:9") {
    await db.orm.public.Chat.where(chatScopeWhere(scope, chatId)).updateFirst({
      aspectRatio,
      updatedAt: new Date(),
    });
    const updated = await getChatForUser(scope, chatId);
    return updated ? { chat: updated, messageId: "" } : null;
  }

  const assets = await db.orm.public.Asset.where({ chatId })
    .orderBy((a) => a.createdAt.asc())
    .all();
  const variationAssets = assets.filter((a) => a.kind !== "upload");
  const selectedAsset =
    (chatRow.selectedAssetId
      ? assets.find((a) => a.id === chatRow.selectedAssetId)
      : undefined) ?? variationAssets[0];

  if (
    !selectedAsset ||
    selectedAsset.kind === "upload" ||
    !isRealCloudinaryAsset(selectedAsset)
  ) {
    throw new GenerationInputError(
      "Generate or select an ad version before using 16:9 generative fill."
    );
  }

  const existingFill =
    selectedAsset.kind === "fill_16_9"
      ? selectedAsset
      : assets.find(
          (a) => a.kind === "fill_16_9" && a.parentId === selectedAsset.id
        );

  if (existingFill) {
    await db.orm.public.Chat.where(chatScopeWhere(scope, chatId)).updateFirst({
      aspectRatio: "16:9",
      updatedAt: new Date(),
    });
    const updated = await getChatForUser(scope, chatId);
    return updated ? { chat: updated, messageId: "" } : null;
  }

  const liveGenerations = await db.orm.public.Generation.where({
    sourceAssetId: selectedAsset.id,
    action: "fill_16_9",
  }).all();
  const liveJob = liveGenerations.find(
    (g) => g.status === "queued" || g.status === "running"
  );
  if (liveJob) {
    await db.orm.public.Chat.where(chatScopeWhere(scope, chatId)).updateFirst({
      aspectRatio: "16:9",
      updatedAt: new Date(),
    });
    const updated = await getChatForUser(scope, chatId);
    return updated ? { chat: updated, messageId: liveJob.messageId } : null;
  }

  if (!entitlements.canGenerate) {
    throw new InsufficientCreditsError(
      "Upgrade to the Team plan to generate in this team workspace."
    );
  }

  const month = getCurrentUtcMonth();
  let assistantMessageId = "";

  try {
    await db.transaction(async (tx) => {
      await reserveCreditsInTransaction(tx, {
        userId: scope.userId,
        usageScope: entitlements.usageScope,
        month,
        cost: EDIT_ACTION_COST,
        monthlyLimit: entitlements.monthlyLimit,
      });

      const assistantMessage = await tx.orm.public.Message.create({
        chatId,
        userId: scope.userId,
        role: "assistant",
        action: "fill_16_9",
        prompt: "Extending the selected version to 16:9 with generative fill.",
        inputAssetId: selectedAsset.id,
      });
      assistantMessageId = assistantMessage.id;

      await tx.orm.public.Generation.create({
        userId: scope.userId,
        messageId: assistantMessage.id,
        sourceAssetId: selectedAsset.id,
        outputAssetId: null,
        action: "fill_16_9",
        status: "queued",
        cost: EDIT_ACTION_COST,
        variationIndex: 0,
        providerTaskId: null,
        idempotencyKey: `fill169:${randomUUID()}`,
        usageScope: entitlements.usageScope,
        usageMonth: month,
        errorMessage: null,
        startedAt: null,
        finishedAt: null,
      });

      await tx.orm.public.Chat.where(chatScopeWhere(scope, chatId)).updateFirst({
        aspectRatio: "16:9",
        updatedAt: new Date(),
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      const updated = await getChatForUser(scope, chatId, entitlements);
      return updated ? { chat: updated, messageId: "" } : null;
    }
    throw error;
  }

  const updated = await getChatForUser(scope, chatId, entitlements);
  return updated ? { chat: updated, messageId: assistantMessageId } : null;
}

async function reserveCreditsInTransaction(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  params: {
    userId: string;
    usageScope: string;
    month: string;
    cost: number;
    monthlyLimit: number;
  }
): Promise<void> {
  if (params.monthlyLimit <= 0 || params.cost > params.monthlyLimit) {
    throw new InsufficientCreditsError();
  }

  await tx
    .execute(
      tx.raw.sql`
        INSERT INTO "Usage" ("id", "userId", "usageScope", "month", "used", "updatedAt")
        VALUES (${randomUUID()}, ${params.userId}, ${params.usageScope}, ${params.month}, 0, now())
        ON CONFLICT ("usageScope", "month") DO NOTHING
      `.affectedCount()
        .build()
    );

  const reserved = await tx
    .execute(
      tx.raw.sql`
        UPDATE "Usage"
        SET "used" = "used" + ${params.cost}, "updatedAt" = now()
        WHERE "usageScope" = ${params.usageScope}
          AND "month" = ${params.month}
          AND "used" + ${params.cost} <= ${params.monthlyLimit}
      `.affectedCount()
        .build()
    );

  if (reserved.affectedRows !== 1) {
    throw new InsufficientCreditsError();
  }
}

export async function sendPromptForUser(
  scopeOrUserId: WorkspaceScope | string,
  chatId: string,
  prompt: string,
  input?: {
    upload?: VerifiedUpload;
    requestId?: string;
    mode?: PromptAction;
    entitlements?: WorkspaceEntitlements;
  }
): Promise<PromptRunResult | null> {
  const scope = toScope(scopeOrUserId);
  const entitlements = input?.entitlements ?? defaultEntitlementsForScope(scope);
  if (!entitlements.canGenerate) {
    throw new InsufficientCreditsError(
      "Upgrade to the Team plan to generate in this team workspace."
    );
  }
  const existing = await db.orm.public.Chat.where(chatScopeWhere(scope, chatId))
    .include("messages")
    .first();
  if (!existing) {
    return null;
  }

  const mode: PromptAction = input?.mode ?? "generate";
  const isEditAction = mode !== "generate";
  if (isEditAction && input?.upload) {
    throw new GenerationInputError(
      "Edit actions apply to the selected ad version, not a new upload."
    );
  }

  await ensureUser(scope.userId);

  const requestKey = input?.requestId?.trim() || randomUUID();
  const idempotencyKeyForSlot = (slot: number) => `${requestKey}:${slot}`;
  const month = getCurrentUtcMonth();
  let assistantMessageId = "";

  try {
    await db.transaction(async (tx) => {
      let sourceAssetId: string | null = null;
      let newUploadAssetId: string | null = null;

      if (isEditAction) {
        const currentChat = await tx.orm.public.Chat.where(
          chatScopeWhere(scope, chatId)
        ).first();
        const selectedAsset = currentChat?.selectedAssetId
          ? await tx.orm.public.Asset.where({
              id: currentChat.selectedAssetId,
              chatId,
            }).first()
          : null;

        if (
          !selectedAsset ||
          selectedAsset.kind === "upload" ||
          !isRealCloudinaryAsset(selectedAsset)
        ) {
          throw new GenerationInputError(
            "Select a generated ad version before editing it."
          );
        }
        sourceAssetId = selectedAsset.id;
      } else if (input?.upload) {
        const upload = input.upload;
        const asset = await tx.orm.public.Asset.create({
          userId: scope.userId,
          chatId,
          parentId: null,
          kind: "upload",
          cloudinaryPublicId: upload.publicId,
          cloudinaryAssetId: upload.assetId,
          width: upload.width,
          height: upload.height,
          format: upload.format,
          bytes: upload.bytes,
          headlineText: null,
        });
        sourceAssetId = asset.id;
        newUploadAssetId = asset.id;
      } else {
        const uploadAssets = await tx.orm.public.Asset.where({
          chatId,
          kind: "upload",
        })
          .orderBy((a) => a.createdAt.desc())
          .all();
        sourceAssetId = uploadAssets[0]?.id ?? null;
      }

      if (!sourceAssetId) {
        throw new GenerationInputError(
          "Upload a product photo before generating an ad."
        );
      }

      const now = Date.now();
      await tx.orm.public.Message.create({
        chatId,
        userId: scope.userId,
        role: "user",
        action: mode,
        prompt,
        inputAssetId: sourceAssetId,
        createdAt: new Date(now),
      });

      const variationCount = Math.max(1, entitlements.maxVariations);
      const assistantMessage = await tx.orm.public.Message.create({
        chatId,
        userId: scope.userId,
        role: "assistant",
        action: mode,
        prompt: assistantMessageForAction(mode, variationCount),
        inputAssetId: null,
        createdAt: new Date(now + 1),
      });
      assistantMessageId = assistantMessage.id;

      if (isEditAction) {
        await reserveCreditsInTransaction(tx, {
          userId: scope.userId,
          usageScope: entitlements.usageScope,
          month,
          cost: EDIT_ACTION_COST,
          monthlyLimit: entitlements.monthlyLimit,
        });

        await tx.orm.public.Generation.create({
          userId: scope.userId,
          messageId: assistantMessage.id,
          sourceAssetId,
          outputAssetId: null,
          action: mode,
          status: "queued",
          cost: EDIT_ACTION_COST,
          variationIndex: 0,
          providerTaskId: null,
          idempotencyKey: idempotencyKeyForSlot(0),
          usageScope: entitlements.usageScope,
          usageMonth: month,
          errorMessage: null,
          startedAt: null,
          finishedAt: null,
        });

        await tx.orm.public.Chat.where(
          chatScopeWhere(scope, chatId)
        ).updateFirst({
          updatedAt: new Date(),
        });
      } else {
        await reserveCreditsInTransaction(tx, {
          userId: scope.userId,
          usageScope: entitlements.usageScope,
          month,
          cost: variationCount * GENERATION_VARIATION_COST,
          monthlyLimit: entitlements.monthlyLimit,
        });

        for (let slot = 0; slot < variationCount; slot += 1) {
          await tx.orm.public.Generation.create({
            userId: scope.userId,
            messageId: assistantMessage.id,
            sourceAssetId,
            outputAssetId: null,
            action: "generate",
            status: "queued",
            cost: GENERATION_VARIATION_COST,
            variationIndex: slot,
            providerTaskId: null,
            idempotencyKey: idempotencyKeyForSlot(slot),
            usageScope: entitlements.usageScope,
            usageMonth: month,
            errorMessage: null,
            startedAt: null,
            finishedAt: null,
          });
        }

        const nextTitle =
          existing.messages.length === 0 && prompt.trim().length > 0
            ? prompt.trim().slice(0, 26) +
              (prompt.trim().length > 26 ? "…" : "")
            : existing.title;

        await tx.orm.public.Chat.where(
          chatScopeWhere(scope, chatId)
        ).updateFirst({
          title: nextTitle,
          updatedAt: new Date(),
          selectedAssetId: newUploadAssetId,
        });
      }
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      const existingGeneration = await db.orm.public.Generation.where({
        idempotencyKey: idempotencyKeyForSlot(0),
      }).first();
      if (existingGeneration && existingGeneration.userId === scope.userId) {
        const message = await db.orm.public.Message.where({
          id: existingGeneration.messageId,
          chatId,
        }).first();
        if (message) {
          const chat = await getChatForUser(scope, chatId);
          if (chat) {
            return { chat, messageId: existingGeneration.messageId };
          }
        }
      }
      throw new GenerationInputError(
        "Another generation is already in progress. Wait for it to finish, then try again."
      );
    }
    throw error;
  }

  const chat = await getChatForUser(scope, chatId);
  if (!chat) {
    return null;
  }
  return { chat, messageId: assistantMessageId };
}

export async function retryVariationForUser(
  scopeOrUserId: WorkspaceScope | string,
  chatId: string,
  generationId: string,
  entitlementsArg?: WorkspaceEntitlements
): Promise<PromptRunResult | null> {
  const scope = toScope(scopeOrUserId);
  const entitlements = entitlementsArg ?? defaultEntitlementsForScope(scope);
  if (!entitlements.canGenerate) {
    throw new InsufficientCreditsError(
      "Upgrade to the Team plan to generate in this team workspace."
    );
  }
  await ensureUser(scope.userId);

  const chatExists = await db.orm.public.Chat.where(
    chatScopeWhere(scope, chatId)
  ).first();
  if (!chatExists) return null;

  const original = await db.orm.public.Generation.where({
    id: generationId,
  }).first();
  if (!original) return null;

  const message = await db.orm.public.Message.where({
    id: original.messageId,
    chatId,
  }).first();
  if (!message) return null;

  const generations = await db.orm.public.Generation.where({
    messageId: original.messageId,
  })
    .orderBy((g) => g.createdAt.desc())
    .all();
  const latestSlot = latestGenerationSlots(generations).find(
    (entry) => entry.generation.id === original.id
  );
  if (!latestSlot || latestSlot.generation.id !== original.id) {
    const chat = await getChatForUser(scope, chatId);
    if (!chat) return null;
    return { chat, messageId: original.messageId };
  }

  if (original.status !== "failed") {
    throw new GenerationInputError("Only failed variations can be retried.");
  }

  const month = getCurrentUtcMonth();
  const cost = original.cost;
  const retryKey = `${original.id}:retry:${randomUUID()}`;

  try {
    await db.transaction(async (tx) => {
      if (!original.sourceAssetId) {
        throw new GenerationInputError(
          "The product photo for this variation is missing."
        );
      }
      const sourceAsset = await tx.orm.public.Asset.where({
        id: original.sourceAssetId,
        chatId,
      }).first();
      if (!sourceAsset) {
        throw new GenerationInputError(
          "The product photo for this variation is no longer available."
        );
      }

      await reserveCreditsInTransaction(tx, {
        userId: scope.userId,
        usageScope: entitlements.usageScope,
        month,
        cost,
        monthlyLimit: entitlements.monthlyLimit,
      });

      await tx.orm.public.Generation.create({
        userId: scope.userId,
        messageId: original.messageId,
        sourceAssetId: original.sourceAssetId,
        outputAssetId: null,
        action: original.action,
        status: "queued",
        cost,
        variationIndex: latestSlot.slot,
        providerTaskId: null,
        idempotencyKey: retryKey,
        usageScope: entitlements.usageScope,
        usageMonth: month,
        errorMessage: null,
        startedAt: null,
        finishedAt: null,
      });

      await tx.orm.public.Chat.where(
        chatScopeWhere(scope, chatId)
      ).updateFirst({
        updatedAt: new Date(),
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      const chat = await getChatForUser(scope, chatId);
      if (!chat) return null;
      return { chat, messageId: original.messageId };
    }
    throw error;
  }

  const chat = await getChatForUser(scope, chatId);
  if (!chat) return null;
  return { chat, messageId: original.messageId };
}

export async function retryFailedGenerationsForUser(
  scopeOrUserId: WorkspaceScope | string,
  chatId: string,
  entitlementsArg?: WorkspaceEntitlements
): Promise<PromptRunResult | null> {
  const scope = toScope(scopeOrUserId);
  const entitlements = entitlementsArg ?? defaultEntitlementsForScope(scope);
  if (!entitlements.canGenerate) {
    throw new InsufficientCreditsError(
      "Upgrade to the Team plan to generate in this team workspace."
    );
  }
  await ensureUser(scope.userId);

  const chatExists = await db.orm.public.Chat.where(
    chatScopeWhere(scope, chatId)
  ).first();
  if (!chatExists) return null;

  const messages = await db.orm.public.Message.where({ chatId })
    .orderBy((m) => m.createdAt.desc())
    .all();

  for (const message of messages) {
    const generations = await db.orm.public.Generation.where({
      messageId: message.id,
    })
      .orderBy((g) => g.createdAt.desc())
      .all();
    if (generations.length === 0) continue;

    const failed = latestGenerationSlots(generations)
      .map((entry) => entry.generation)
      .filter((generation) => generation.status === "failed");

    if (failed.length === 0) {
      const chat = await getChatForUser(scope, chatId);
      if (!chat) return null;
      return { chat, messageId: message.id };
    }

    let result: PromptRunResult | null = null;
    for (const generation of failed) {
      result = await retryVariationForUser(
        scope,
        chatId,
        generation.id,
        entitlements
      );
    }
    return result;
  }

  const chat = await getChatForUser(scope, chatId, entitlements);
  if (!chat) return null;
  return { chat, messageId: "" };
}

export async function getBillingSummaryForWorkspace(
  entitlements: WorkspaceEntitlements
): Promise<BillingSummary> {
  const month = getCurrentUtcMonth();
  const usage = await db.orm.public.Usage.where({
    usageScope: entitlements.usageScope,
    month,
  }).first();
  const used = usage?.used ?? 0;
  const remaining = Math.max(0, entitlements.monthlyLimit - used);

  return {
    planKey: entitlements.planKey,
    planLabel: entitlements.planLabel,
    workspaceType: entitlements.workspaceType,
    used,
    limit: entitlements.monthlyLimit,
    remaining,
    maxVariations: entitlements.maxVariations,
    hdDownload: entitlements.hdDownload,
    fullHistory: entitlements.fullHistory,
    canGenerate: entitlements.canGenerate,
    canUpgrade: entitlements.canUpgrade,
    upgradeTarget: entitlements.upgradeTarget,
    isOrgAdmin: entitlements.isOrgAdmin,
  };
}

export async function getRemainingCreditsForUser(
  userId: string
): Promise<number> {
  const month = getCurrentUtcMonth();
  const usage = await db.orm.public.Usage.where({
    usageScope: `user:${userId}`,
    month,
  }).first();
  return Math.max(0, DEFAULT_MONTHLY_LIMIT - (usage?.used ?? 0));
}
