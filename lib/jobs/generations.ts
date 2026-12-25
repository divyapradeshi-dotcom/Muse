import { db } from "@/prisma/db";
import {
  GeneratedAssetError,
  fetchImageGenerationTask,
  finalizeGeneratedAsset,
  findGeneratedAssetByPublicId,
  startImageToImageGeneration,
  type PrivateGeneratedImage,
} from "@/lib/cloudinary/generations";
import {
  GenerativeEditError,
  materializeGenerativeEdit,
} from "@/lib/cloudinary/edits";
import { isRealCloudinaryAsset } from "@/lib/cloudinary/uploads";

export const GENERATION_VARIATION_COUNT = 2;
export const GENERATION_VARIATION_COST = 1;
export const EDIT_ACTION_COST = 1;
export const GENERATION_DEADLINE_MS = 90_000;
const POLL_INTERVAL_MS = 2_000;

type GenerationRow = Awaited<
  ReturnType<typeof loadGenerationRow>
>;

const activeMessageJobs = new Map<string, Promise<void>>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function generatedPublicId(generationId: string): string {
  return `generations/${generationId}`;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "sqlState" in error &&
    (error as { sqlState?: unknown }).sqlState === "23505"
  );
}

function assetKindForAction(
  action: "generate" | "edit" | "background" | "remove" | "fill_16_9"
): "variation" | "edit" | "fill_16_9" {
  if (action === "generate") return "variation";
  if (action === "fill_16_9") return "fill_16_9";
  return "edit";
}

function buildVariationPrompt(
  userPrompt: string,
  variationIndex: number,
  total: number
): string {
  return [
    `Create ad variation ${variationIndex + 1} of ${total} using the product shown in reference image [1].`,
    "Keep the product recognizable and faithful to the reference photo.",
    "Make this variation a distinct, polished ad concept.",
    `Campaign brief: ${userPrompt}`,
  ].join(" ");
}

function buildEditPrompt(userPrompt: string): string {
  return [
    "Apply this edit to the ad image in reference image [1].",
    "Keep the product recognizable and faithful to the reference photo.",
    `Edit request: ${userPrompt}`,
  ].join(" ");
}

async function loadGenerationRow(id: string) {
  return db.orm.public.Generation.where({ id }).first();
}

async function loadUserPromptForGeneration(
  messageId: string
): Promise<string | null> {
  const assistantMessage = await db.orm.public.Message.where({
    id: messageId,
  }).first();
  if (!assistantMessage) return null;

  const messages = await db.orm.public.Message.where({
    chatId: assistantMessage.chatId,
  })
    .orderBy((m) => m.createdAt.asc())
    .all();

  const assistantIndex = messages.findIndex((m) => m.id === messageId);
  if (assistantIndex < 0) return null;

  for (let index = assistantIndex - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role === "user") return message.prompt;
  }
  return null;
}

async function completeGeneration(
  generation: NonNullable<GenerationRow>,
  verified: PrivateGeneratedImage
): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      const message = await tx.orm.public.Message.where({
        id: generation.messageId,
      }).first();
      if (!message) {
        throw new Error("Message not found for generation.");
      }

      const asset = await tx.orm.public.Asset.create({
        userId: generation.userId,
        chatId: message.chatId,
        parentId: generation.sourceAssetId,
        kind: assetKindForAction(generation.action),
        cloudinaryPublicId: verified.publicId,
        cloudinaryAssetId: verified.assetId,
        width: verified.width,
        height: verified.height,
        format: verified.format,
        bytes: verified.bytes,
        headlineText: null,
      });

      const updated = await tx.orm.public.Generation.where({
        id: generation.id,
        status: "running",
      }).updateFirst({
        status: "succeeded",
        outputAssetId: asset.id,
        finishedAt: new Date(),
        errorMessage: null,
      });
      if (!updated) {
        throw new Error("Generation status moved before completion.");
      }

      const chat = await tx.orm.public.Chat.where({
        id: message.chatId,
      }).first();
      if (chat) {
        const selectedAsset = chat.selectedAssetId
          ? await tx.orm.public.Asset.where({
              id: chat.selectedAssetId,
              chatId: message.chatId,
            }).first()
          : null;
        const shouldSelectGenerated =
          generation.action === "generate" ||
          generation.action === "fill_16_9"
            ? !chat.selectedAssetId || selectedAsset?.kind === "upload"
            : !chat.selectedAssetId ||
              selectedAsset?.kind === "upload" ||
              chat.selectedAssetId === generation.sourceAssetId;
        await tx.orm.public.Chat.where({
          id: chat.id,
        }).updateFirst({
          ...(shouldSelectGenerated ? { selectedAssetId: asset.id } : {}),
          updatedAt: new Date(),
        });
      }
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      const latest = await loadGenerationRow(generation.id);
      if (latest?.status === "succeeded") return;
    }
    throw error;
  }
}

async function failGeneration(
  generation: NonNullable<GenerationRow>,
  message: string
): Promise<void> {
  const errorMessage = message.trim().slice(0, 300) || "Generation failed.";

  await db.transaction(async (tx) => {
    const updated = await tx.orm.public.Generation.where({
      id: generation.id,
      status: "running",
    }).updateFirst({
      status: "failed",
      errorMessage,
      finishedAt: new Date(),
    });
    if (!updated) return;

    const refund = await tx
      .execute(
        tx.raw.sql`
          UPDATE "Usage"
          SET "used" = "used" - ${updated.cost}, "updatedAt" = now()
          WHERE "usageScope" = ${updated.usageScope}
            AND "month" = ${updated.usageMonth}
            AND "used" >= ${updated.cost}
        `.affectedCount()
          .build()
      );
    if (refund.affectedRows !== 1) {
      throw new Error("Could not refund generation credits.");
    }

    const messageRow = await tx.orm.public.Message.where({
      id: updated.messageId,
    }).first();
    if (messageRow) {
      await tx.orm.public.Chat.where({
        id: messageRow.chatId,
      }).updateFirst({ updatedAt: new Date() });
    }
  });
}

async function runGenerationJob(generationId: string): Promise<void> {
  let generation = await loadGenerationRow(generationId);
  if (
    !generation ||
    (generation.status !== "queued" && generation.status !== "running")
  ) {
    return;
  }

  let claimedFresh = false;
  if (generation.status === "queued") {
    const claimed = await db.orm.public.Generation.where({
      id: generationId,
      status: "queued",
    }).updateFirst({
      status: "running",
      startedAt: new Date(),
    });
    if (!claimed) return;
    generation = claimed;
    claimedFresh = true;
  }

  const startedAt = generation.startedAt ?? generation.createdAt;
  const deadline = startedAt.getTime() + GENERATION_DEADLINE_MS;

  if (
    generation.action === "background" ||
    generation.action === "remove" ||
    generation.action === "fill_16_9"
  ) {
    const sourceAsset = generation.sourceAssetId
      ? await db.orm.public.Asset.where({
          id: generation.sourceAssetId,
        }).first()
      : null;

    if (!sourceAsset || !isRealCloudinaryAsset(sourceAsset)) {
      await failGeneration(
        generation,
        "Select a real ad version before editing it."
      );
      return;
    }

    let userPrompt = "";
    if (generation.action !== "fill_16_9") {
      const loadedPrompt = await loadUserPromptForGeneration(
        generation.messageId
      );
      if (!loadedPrompt) {
        await failGeneration(
          generation,
          "The prompt for this edit could not be found."
        );
        return;
      }
      userPrompt = loadedPrompt;
    }

    let verified: PrivateGeneratedImage;
    try {
      verified = await materializeGenerativeEdit({
        action: generation.action,
        prompt: userPrompt,
        sourcePublicId: sourceAsset.cloudinaryPublicId,
        targetPublicId: generatedPublicId(generation.id),
        deadlineAt: deadline,
      });
    } catch (error) {
      const message =
        error instanceof GenerativeEditError
          ? error.message
          : "The image service could not apply this edit. Your credit was refunded.";
      console.error("Generative edit job failed", error);
      await failGeneration(generation, message);
      return;
    }

    await completeGeneration(generation, verified);
    return;
  }

  if (claimedFresh) {
    const sourceAsset = generation.sourceAssetId
      ? await db.orm.public.Asset.where({
          id: generation.sourceAssetId,
        }).first()
      : null;

    if (!sourceAsset || !isRealCloudinaryAsset(sourceAsset)) {
      await failGeneration(
        generation,
        generation.action === "edit"
          ? "Select a real ad version before editing it."
          : "Upload a product photo before generating with AI."
      );
      return;
    }

    const userPrompt = await loadUserPromptForGeneration(generation.messageId);
    if (!userPrompt) {
      await failGeneration(
        generation,
        "The campaign prompt for this variation could not be found."
      );
      return;
    }

    const siblingGenerations = await db.orm.public.Generation.where({
      messageId: generation.messageId,
    }).all();
    const totalVariations = Math.max(
      GENERATION_VARIATION_COUNT,
      siblingGenerations.length
    );

    const start = await startImageToImageGeneration({
      sourceAssetId: sourceAsset.cloudinaryAssetId,
      publicId: generatedPublicId(generation.id),
      prompt:
        generation.action === "edit"
          ? buildEditPrompt(userPrompt)
          : buildVariationPrompt(
              userPrompt,
              generation.variationIndex,
              totalVariations
            ),
    });

    if (start.kind === "rejected") {
      await failGeneration(generation, start.message);
      return;
    }

    if (start.kind === "accepted") {
      const savedTask = await db.orm.public.Generation.where({
        id: generation.id,
        status: "running",
        providerTaskId: null,
      }).updateFirst({ providerTaskId: start.taskId });
      if (!savedTask) {
        const latest = await loadGenerationRow(generation.id);
        if (!latest || latest.status !== "running") return;
      }
    }
    // When the start result is unknown, providerTaskId stays null and the
    // loop below only looks for the deterministic result. It never resends
    // the paid start request.
  }

  while (true) {
    const current = await loadGenerationRow(generation.id);
    if (!current || current.status !== "running") return;

    const taskId = current.providerTaskId;
    if (taskId) {
      try {
        const poll = await fetchImageGenerationTask(taskId);
        if (poll.status === "failed") {
          await failGeneration(current, poll.message);
          return;
        }
        if (poll.status === "completed") {
          try {
            const verified = await finalizeGeneratedAsset({
              expectedPublicId: generatedPublicId(current.id),
              asset: poll.asset,
            });
            await completeGeneration(current, verified);
            return;
          } catch (error) {
            if (
              error instanceof GeneratedAssetError &&
              !error.retryable
            ) {
              await failGeneration(current, error.message);
              return;
            }
            console.error("Generated asset finalize retry", error);
          }
        }
      } catch (error) {
        console.error("Generation task poll retry", error);
      }
    } else {
      try {
        const found = await findGeneratedAssetByPublicId(
          generatedPublicId(current.id)
        );
        if (found) {
          await completeGeneration(current, found);
          return;
        }
      } catch (error) {
        if (error instanceof GeneratedAssetError && !error.retryable) {
          await failGeneration(current, error.message);
          return;
        }
        console.error("Generation result lookup retry", error);
      }
    }

    if (Date.now() >= deadline) {
      await failGeneration(
        current,
        taskId
          ? "Image generation took too long. Your credit was refunded."
          : "We could not confirm the image generation. Your credit was refunded."
      );
      return;
    }

    await sleep(POLL_INTERVAL_MS);
  }
}

/**
 * Drives every live generation on one assistant message until each finishes,
 * fails and refunds, or reaches its deadline. Safe to call more than once.
 */
export async function processMessageGenerations(
  messageId: string
): Promise<void> {
  const key = messageId;
  const existing = activeMessageJobs.get(key);
  if (existing) return existing;

  const task = (async () => {
    const generations = await db.orm.public.Generation.where({
      messageId,
    })
      .orderBy((g) => g.createdAt.desc())
      .all();

    const live = generations.filter(
      (g) => g.status === "queued" || g.status === "running"
    );
    await Promise.allSettled(
      live.map((generation) => runGenerationJob(generation.id))
    );
  })()
    .catch((error) => {
      console.error("Generation job runner error", error);
    })
    .finally(() => {
      activeMessageJobs.delete(key);
    });

  activeMessageJobs.set(key, task);
  return task;
}
