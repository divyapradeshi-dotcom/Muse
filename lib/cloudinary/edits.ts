import {
  GeneratedAssetError,
  findGeneratedAssetByPublicId,
  type PrivateGeneratedImage,
} from "./generations";
import { cloudinary, getCloudinaryConfig } from "./client";

const FETCH_TIMEOUT_MS = 20_000;
const UPLOAD_TIMEOUT_MS = 30_000;
const RETRY_INTERVAL_MS = 2_000;
const MAX_RESULT_BYTES = 25 * 1024 * 1024;
const ALLOWED_RESULT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export type GenerativeEditAction = "background" | "remove" | "fill_16_9";

export class GenerativeEditError extends Error {
  readonly nonRetryable: boolean;

  constructor(message: string, nonRetryable: boolean) {
    super(message);
    this.name = "GenerativeEditError";
    this.nonRetryable = nonRetryable;
  }
}

/**
 * Percent-encodes every non-alphanumeric UTF-8 byte so prompt text can never
 * become part of Cloudinary's transformation syntax.
 */
export function encodeTransformationPrompt(prompt: string): string {
  const bytes = new TextEncoder().encode(prompt);
  let encoded = "";
  for (const byte of bytes) {
    const isAlphaNumeric =
      (byte >= 0x30 && byte <= 0x39) ||
      (byte >= 0x41 && byte <= 0x5a) ||
      (byte >= 0x61 && byte <= 0x7a);
    encoded += isAlphaNumeric
      ? String.fromCharCode(byte)
      : `%${byte.toString(16).toUpperCase().padStart(2, "0")}`;
  }
  return encoded;
}

export function buildGenerativeEditEffect(
  action: GenerativeEditAction,
  prompt: string
): string {
  const effectName =
    action === "background" ? "gen_background_replace" : "gen_remove";
  return `${effectName}:prompt_${encodeTransformationPrompt(prompt)}`;
}

export function signedGenerativeEffectUrl(input: {
  publicId: string;
  effect: string;
}): string {
  getCloudinaryConfig();
  return cloudinary.url(input.publicId, {
    resource_type: "image",
    type: "authenticated",
    sign_url: true,
    secure: true,
    effect: input.effect,
  });
}

export function signedGenerativeFill16x9Url(publicId: string): string {
  getCloudinaryConfig();
  return cloudinary.url(publicId, {
    resource_type: "image",
    type: "authenticated",
    sign_url: true,
    secure: true,
    crop: "pad",
    aspect_ratio: "16:9",
    background: "gen_fill",
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out.`));
    }, timeoutMs);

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

type DownloadResult =
  | { kind: "image"; bytes: Buffer; contentType: string }
  | { kind: "pending"; status: number }
  | { kind: "failed"; status: number }
  | { kind: "network"; message: string };

async function fetchTransformedImage(
  url: string,
  timeoutMs: number
): Promise<DownloadResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    });

    if (
      response.status === 423 ||
      response.status === 429 ||
      response.status >= 500
    ) {
      return { kind: "pending", status: response.status };
    }
    if (!response.ok) {
      return { kind: "failed", status: response.status };
    }

    const rawType = response.headers.get("content-type") ?? "";
    const contentType = rawType.split(";")[0].trim().toLowerCase();
    if (!ALLOWED_RESULT_TYPES.has(contentType)) {
      throw new GenerativeEditError(
        "The image service returned an unsupported image. Your credit was refunded.",
        true
      );
    }

    const declaredLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(declaredLength) && declaredLength > MAX_RESULT_BYTES) {
      throw new GenerativeEditError(
        "The edited image was too large to save. Your credit was refunded.",
        true
      );
    }

    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength === 0) {
      return { kind: "network", message: "Empty image response." };
    }
    if (arrayBuffer.byteLength > MAX_RESULT_BYTES) {
      throw new GenerativeEditError(
        "The edited image was too large to save. Your credit was refunded.",
        true
      );
    }

    return {
      kind: "image",
      bytes: Buffer.from(arrayBuffer),
      contentType,
    };
  } catch (error) {
    if (error instanceof GenerativeEditError) throw error;
    return {
      kind: "network",
      message:
        error instanceof Error ? error.message : "The image request failed.",
    };
  } finally {
    clearTimeout(timer);
  }
}

function deadlineError(): GenerativeEditError {
  return new GenerativeEditError(
    "The edit took too long. Your credit was refunded.",
    true
  );
}

async function findExistingTarget(
  targetPublicId: string,
  deadlineAt: number
): Promise<PrivateGeneratedImage | null> {
  while (true) {
    try {
      return await findGeneratedAssetByPublicId(targetPublicId);
    } catch (error) {
      if (error instanceof GeneratedAssetError && !error.retryable) {
        throw new GenerativeEditError(
          "The saved edit could not be verified. Your credit was refunded.",
          true
        );
      }
      if (Date.now() >= deadlineAt) throw deadlineError();
      await sleep(
        Math.min(RETRY_INTERVAL_MS, Math.max(0, deadlineAt - Date.now()))
      );
    }
  }
}

async function uploadResultToTarget(input: {
  bytes: Buffer;
  contentType: string;
  targetPublicId: string;
  deadlineAt: number;
}): Promise<PrivateGeneratedImage> {
  const dataUri = `data:${input.contentType};base64,${input.bytes.toString(
    "base64"
  )}`;
  let lastMessage = "We could not save the edited image.";

  while (true) {
    if (Date.now() >= input.deadlineAt) throw deadlineError();

    try {
      await withTimeout(
        cloudinary.uploader.upload(dataUri, {
          public_id: input.targetPublicId,
          resource_type: "image",
          type: "authenticated",
          overwrite: false,
          unique_filename: false,
        }),
        UPLOAD_TIMEOUT_MS,
        "Cloudinary edit upload"
      );

      const verified = await findExistingTarget(
        input.targetPublicId,
        input.deadlineAt
      );
      if (verified) return verified;
      lastMessage = "The saved edit is not available yet.";
    } catch (error) {
      if (error instanceof GenerativeEditError) {
        if (error.nonRetryable) throw error;
      }
      lastMessage =
        error instanceof Error
          ? error.message
          : "The edit upload did not receive a response.";
    }

    // An upload can finish on Cloudinary after our request times out or
    // reports a conflict. Check the deterministic target before retrying.
    try {
      const existing = await findGeneratedAssetByPublicId(input.targetPublicId);
      if (existing) return existing;
    } catch (error) {
      if (error instanceof GeneratedAssetError && !error.retryable) {
        throw new GenerativeEditError(
          "The saved edit could not be verified. Your credit was refunded.",
          true
        );
      }
    }

    if (Date.now() >= input.deadlineAt) {
      console.error("Generative edit upload retry exhausted", lastMessage);
      throw deadlineError();
    }

    await sleep(
      Math.min(RETRY_INTERVAL_MS, Math.max(0, input.deadlineAt - Date.now()))
    );
  }
}

/**
 * Renders one generative Background or Remove result from the source asset,
 * saves the bytes as a new private authenticated asset at targetPublicId, and
 * verifies it. The transformation URL is deterministic and stays server-side.
 */
export async function materializeGenerativeEdit(input: {
  action: GenerativeEditAction;
  prompt: string;
  sourcePublicId: string;
  targetPublicId: string;
  deadlineAt: number;
}): Promise<PrivateGeneratedImage> {
  const existing = await findExistingTarget(input.targetPublicId, input.deadlineAt);
  if (existing) return existing;

  const url =
    input.action === "fill_16_9"
      ? signedGenerativeFill16x9Url(input.sourcePublicId)
      : signedGenerativeEffectUrl({
          publicId: input.sourcePublicId,
          effect: buildGenerativeEditEffect(input.action, input.prompt),
        });

  let image: { bytes: Buffer; contentType: string } | null = null;
  let lastMessage = "The image service could not apply this edit.";

  while (Date.now() < input.deadlineAt) {
    const remaining = input.deadlineAt - Date.now();
    const result = await fetchTransformedImage(
      url,
      Math.min(FETCH_TIMEOUT_MS, Math.max(1_000, remaining))
    );

    if (result.kind === "image") {
      image = { bytes: result.bytes, contentType: result.contentType };
      break;
    }
    if (result.kind === "failed") {
      throw new GenerativeEditError(
        "The image service could not apply this edit. Your credit was refunded.",
        true
      );
    }
    if (result.kind === "pending") {
      lastMessage = `The image service returned HTTP ${result.status}.`;
    } else {
      lastMessage = result.message;
    }

    if (Date.now() >= input.deadlineAt) break;
    await sleep(
      Math.min(RETRY_INTERVAL_MS, Math.max(0, input.deadlineAt - Date.now()))
    );
  }

  if (!image) {
    console.error("Generative edit render retry exhausted", lastMessage);
    throw deadlineError();
  }

  return uploadResultToTarget({
    bytes: image.bytes,
    contentType: image.contentType,
    targetPublicId: input.targetPublicId,
    deadlineAt: input.deadlineAt,
  });
}
