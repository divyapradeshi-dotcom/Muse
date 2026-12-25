import { z } from "zod";
import { cloudinary, getCloudinaryConfig } from "./client";
import { normalizeUploadFormat, signedImageUrl } from "./uploads";

export const IMAGE_GENERATION_MODEL_ID = "gpt-image-2.5-flare-edit";

const START_TIMEOUT_MS = 15_000;
const POLL_TIMEOUT_MS = 10_000;
const ADMIN_TIMEOUT_MS = 10_000;

const errorEnvelopeSchema = z
  .object({
    error: z
      .object({
        category: z.string().optional(),
        code: z.string().optional(),
        message: z.string().optional(),
      })
      .optional(),
    request_id: z.string().optional(),
  })
  .passthrough();

const startResponseSchema = z.object({
  data: z.object({
    task_id: z.string().min(1),
    status: z.string().optional(),
  }),
});

const storageSchema = z.object({
  storage_type: z.string().min(1),
  asset_id: z.string().min(1),
  public_id: z.string().min(1),
  resource_type: z.string().min(1),
  type: z.string().min(1),
  secure_url: z.string().optional(),
  version: z.number().optional(),
});

const generatedAssetSchema = z.object({
  bytes: z.number().int().positive().optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  format: z.string().optional(),
  storage: storageSchema,
});

const taskResponseSchema = z.object({
  data: z.object({
    task_id: z.string().optional(),
    status: z.string().min(1),
    result: z
      .object({
        assets: z.array(generatedAssetSchema).optional(),
      })
      .passthrough()
      .nullable()
      .optional(),
    assets: z.array(generatedAssetSchema).optional(),
    error: z.unknown().optional(),
  }),
});

export type StartedGeneration =
  | { kind: "accepted"; taskId: string }
  | { kind: "rejected"; message: string }
  | { kind: "unknown"; message: string };

export type GeneratedAsset = z.infer<typeof generatedAssetSchema>;

export type TaskPollResult =
  | { status: "pending" }
  | { status: "processing" }
  | { status: "completed"; asset: GeneratedAsset }
  | { status: "failed"; message: string };

export interface PrivateGeneratedImage {
  publicId: string;
  assetId: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
  url: string;
}

export class GeneratedAssetError extends Error {
  readonly retryable: boolean;

  constructor(message: string, retryable: boolean) {
    super(message);
    this.name = "GeneratedAssetError";
    this.retryable = retryable;
  }
}

function authHeader(apiKey: string, apiSecret: string): string {
  return `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      cache: "no-store",
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`${label} timed out.`)),
      timeoutMs
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

function isNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as {
    http_code?: number;
    error?: { http_code?: number };
    message?: string;
  };
  return (
    candidate.http_code === 404 ||
    candidate.error?.http_code === 404 ||
    (typeof candidate.message === "string" &&
      candidate.message.toLowerCase().includes("not found"))
  );
}

function extractProviderErrorMessage(payload: unknown): string {
  const parsed = errorEnvelopeSchema.safeParse(payload);
  const message = parsed.success ? parsed.data.error?.message : undefined;
  return (
    message ||
    "The image service could not start this variation. Please try again."
  );
}

/**
 * Starts one asynchronous image_to_image generation from a managed Cloudinary
 * reference asset. A 4xx response is a definite rejection; timeout, network,
 * 429 and 5xx responses are unknown starts and must be looked up, never resent.
 */
export async function startImageToImageGeneration(input: {
  sourceAssetId: string;
  publicId: string;
  prompt: string;
}): Promise<StartedGeneration> {
  const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();
  const url = `https://api.cloudinary.com/v2/generate/${encodeURIComponent(
    cloudName
  )}/image_to_image`;

  let response: Response;
  try {
    response = await fetchWithTimeout(
      url,
      {
        method: "POST",
        headers: {
          Authorization: authHeader(apiKey, apiSecret),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt: input.prompt,
          reference_images: [
            {
              source_type: "managed_asset",
              asset_id: input.sourceAssetId,
            },
          ],
          model: { id: IMAGE_GENERATION_MODEL_ID },
          target: {
            target_type: "managed_asset",
            public_id: input.publicId,
          },
          async: true,
        }),
      },
      START_TIMEOUT_MS
    );
  } catch (error) {
    const timedOut =
      error instanceof Error &&
      (error.name === "AbortError" || error.message.includes("abort"));
    return {
      kind: "unknown",
      message: timedOut
        ? "The image service did not confirm the start request in time."
        : "The start request did not receive a response.",
    };
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (response.status === 202 || response.ok) {
    const parsed = startResponseSchema.safeParse(payload);
    if (parsed.success) {
      return { kind: "accepted", taskId: parsed.data.data.task_id };
    }
    return {
      kind: "unknown",
      message: "The image service returned an unexpected start response.",
    };
  }

  if (
    response.status >= 400 &&
    response.status < 500 &&
    response.status !== 408 &&
    response.status !== 429
  ) {
    return {
      kind: "rejected",
      message: extractProviderErrorMessage(payload),
    };
  }

  return {
    kind: "unknown",
    message: `The image service returned HTTP ${response.status}.`,
  };
}

export async function fetchImageGenerationTask(
  taskId: string
): Promise<TaskPollResult> {
  const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();
  const url = `https://api.cloudinary.com/v2/generate/${encodeURIComponent(
    cloudName
  )}/tasks/${encodeURIComponent(taskId)}`;

  let response: Response;
  try {
    response = await fetchWithTimeout(
      url,
      {
        method: "GET",
        headers: {
          Authorization: authHeader(apiKey, apiSecret),
        },
      },
      POLL_TIMEOUT_MS
    );
  } catch (error) {
    throw new Error(
      error instanceof Error
        ? `Task status request failed: ${error.message}`
        : "Task status request failed."
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new Error(`Task status request returned HTTP ${response.status}.`);
  }

  const parsed = taskResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error("Task status response was not valid.");
  }

  const data = parsed.data.data;
  if (data.status === "pending") return { status: "pending" };
  if (data.status === "processing") return { status: "processing" };
  if (data.status === "failed") {
    return {
      status: "failed",
      message: "The image service could not generate this variation.",
    };
  }
  if (data.status === "completed") {
    const assets = data.result?.assets ?? data.assets ?? [];
    const asset = assets[0];
    if (!asset) {
      return {
        status: "failed",
        message: "The image service completed without an image.",
      };
    }
    return { status: "completed", asset };
  }

  throw new Error(`Unknown task status: ${data.status}`);
}

async function getAdminImage(
  publicId: string,
  type: "authenticated" | "upload"
): Promise<Record<string, unknown> | null> {
  try {
    const resource = await withTimeout(
      cloudinary.api.resource(publicId, {
        resource_type: "image",
        type,
      }),
      ADMIN_TIMEOUT_MS,
      "Cloudinary asset lookup"
    );
    return resource as Record<string, unknown>;
  } catch (error) {
    if (isNotFoundError(error)) return null;
    throw error;
  }
}

async function renameToAuthenticated(
  publicId: string,
  currentType: string
): Promise<void> {
  if (currentType === "authenticated") return;
  try {
    await withTimeout(
      cloudinary.uploader.rename(publicId, publicId, {
        resource_type: "image",
        type: currentType as "upload" | "private" | "authenticated",
        to_type: "authenticated",
        overwrite: false,
        invalidate: true,
      }),
      ADMIN_TIMEOUT_MS,
      "Cloudinary asset rename"
    );
  } catch (error) {
    // Another worker may have completed the same rename already.
    const alreadyPrivate = await getAdminImage(publicId, "authenticated");
    if (alreadyPrivate) return;
    throw error;
  }
}

/**
 * Reads the Admin API metadata for an authenticated generated image and checks
 * that it really is private, an image, inside the deterministic target id, and
 * has valid media dimensions.
 */
export async function verifyPrivateGeneratedImage(
  expectedPublicId: string,
  expectedAssetId?: string
): Promise<PrivateGeneratedImage> {
  const resource = await getAdminImage(expectedPublicId, "authenticated");
  if (!resource) {
    throw new GeneratedAssetError(
      "The generated image is not available as a private asset yet.",
      true
    );
  }

  const format = normalizeUploadFormat(
    typeof resource.format === "string" ? resource.format : undefined
  );
  const assetId =
    typeof resource.asset_id === "string" ? resource.asset_id : "";
  const publicId =
    typeof resource.public_id === "string" ? resource.public_id : "";
  const width = resource.width;
  const height = resource.height;
  const bytes = resource.bytes;

  const valid =
    publicId === expectedPublicId &&
    assetId.length > 0 &&
    (!expectedAssetId || assetId === expectedAssetId) &&
    resource.type === "authenticated" &&
    resource.resource_type === "image" &&
    Boolean(format) &&
    Number.isInteger(width) &&
    (width as number) > 0 &&
    Number.isInteger(height) &&
    (height as number) > 0 &&
    Number.isInteger(bytes) &&
    (bytes as number) > 0;

  if (!valid) {
    throw new GeneratedAssetError(
      "The generated image did not pass private-asset verification.",
      false
    );
  }

  return {
    publicId,
    assetId,
    width: width as number,
    height: height as number,
    format: format!,
    bytes: bytes as number,
    url: signedImageUrl(publicId, format),
  };
}

/**
 * Takes a completed Cloudinary generation asset, moves it from the public
 * upload delivery type to authenticated, and verifies the private asset.
 */
export async function finalizeGeneratedAsset(input: {
  expectedPublicId: string;
  asset: GeneratedAsset;
}): Promise<PrivateGeneratedImage> {
  const { storage } = input.asset;

  if (storage.storage_type !== "managed_asset") {
    throw new GeneratedAssetError(
      "The image service did not save a permanent managed asset.",
      false
    );
  }
  if (storage.resource_type !== "image") {
    throw new GeneratedAssetError(
      "The generated asset is not an image.",
      false
    );
  }
  if (storage.public_id !== input.expectedPublicId) {
    throw new GeneratedAssetError(
      "The generated asset was saved at an unexpected location.",
      false
    );
  }

  if (storage.type !== "authenticated") {
    await renameToAuthenticated(storage.public_id, storage.type);
  }

  return verifyPrivateGeneratedImage(input.expectedPublicId, storage.asset_id);
}

/**
 * Finds an already completed generation by its deterministic public id. Used
 * when a start request timed out so the paid task is never started twice.
 */
export async function findGeneratedAssetByPublicId(
  publicId: string
): Promise<PrivateGeneratedImage | null> {
  const privateResource = await getAdminImage(publicId, "authenticated");
  if (privateResource) {
    return verifyPrivateGeneratedImage(publicId);
  }

  const uploadResource = await getAdminImage(publicId, "upload");
  if (!uploadResource) return null;

  const assetId =
    typeof uploadResource.asset_id === "string"
      ? uploadResource.asset_id
      : undefined;
  await renameToAuthenticated(publicId, "upload");
  return verifyPrivateGeneratedImage(publicId, assetId);
}
