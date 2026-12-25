import { randomUUID } from "node:crypto";
import type { WorkspaceScope } from "@/lib/auth";
import {
  MAX_UPLOAD_BYTES,
  type UploadFormat,
  type UploadReference,
  type UploadTicket,
  type VerifiedUpload,
} from "@/lib/uploads";
import { cloudinary, getCloudinaryConfig } from "./client";

const ADMUSE_ROOT = "admuse";
const UPLOADS_SEGMENT = "uploads";
const BRAND_SEGMENT = "brand";
const ADMIN_TIMEOUT_MS = 10_000;
const MAX_BRAND_LOGO_BYTES = 5 * 1024 * 1024;
const ALLOWED_FORMATS_PARAM = "jpg,png,webp";

const USER_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const UPLOAD_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export class UploadVerificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UploadVerificationError";
  }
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

export function userUploadFolder(userId: string): string {
  if (!USER_ID_PATTERN.test(userId)) {
    throw new UploadVerificationError("Invalid user id.");
  }
  return `${ADMUSE_ROOT}/${userId}/${UPLOADS_SEGMENT}`;
}

export function isUserUploadPublicId(
  userId: string,
  publicId: string
): boolean {
  const folder = userUploadFolder(userId);
  if (!publicId.startsWith(`${folder}/`)) {
    return false;
  }
  const uploadId = publicId.slice(folder.length + 1);
  return UPLOAD_ID_PATTERN.test(uploadId);
}

export function normalizeUploadFormat(
  format: string | null | undefined
): UploadFormat | null {
  if (!format) return null;
  const normalized = format.toLowerCase();
  if (normalized === "jpeg") return "jpg";
  if (normalized === "jpg" || normalized === "png" || normalized === "webp") {
    return normalized;
  }
  return null;
}

export function isRealCloudinaryAsset(asset: {
  cloudinaryPublicId: string;
  cloudinaryAssetId: string;
}): boolean {
  if (asset.cloudinaryPublicId.startsWith("sample/")) return false;
  if (asset.cloudinaryPublicId.startsWith("/")) return false;
  if (asset.cloudinaryAssetId.startsWith("/")) return false;
  return true;
}

export function signedImageUrl(
  publicId: string,
  format?: string | null
): string {
  const normalizedFormat = normalizeUploadFormat(format);
  return cloudinary.url(publicId, {
    resource_type: "image",
    type: "authenticated",
    sign_url: true,
    secure: true,
    ...(normalizedFormat ? { format: normalizedFormat } : {}),
  });
}

/**
 * Picks the user's private upload folder and returns a short-lived signature
 * for the browser to POST directly to Cloudinary. The browser never chooses
 * the folder, public id, delivery type, or format list.
 */
export function createUploadTicket(userId: string): UploadTicket {
  const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();
  const assetFolder = userUploadFolder(userId);
  const publicId = `${assetFolder}/${randomUUID()}`;
  const timestamp = Math.floor(Date.now() / 1000);

  const paramsToSign = {
    allowed_formats: ALLOWED_FORMATS_PARAM,
    asset_folder: assetFolder,
    public_id: publicId,
    timestamp,
    type: "authenticated",
  };
  const signature = cloudinary.utils.api_sign_request(
    paramsToSign,
    apiSecret
  );

  return {
    cloudName,
    apiKey,
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    timestamp,
    signature,
    publicId,
    assetFolder,
    type: "authenticated",
    allowedFormats: ALLOWED_FORMATS_PARAM,
  };
}

/**
 * Confirms with Cloudinary's Admin API that an upload exists as an
 * authenticated image inside this user's folder, then returns its canonical
 * metadata and a signed delivery URL.
 */
export async function verifyUploadForUser(
  userId: string,
  upload: UploadReference
): Promise<VerifiedUpload> {
  getCloudinaryConfig();
  const expectedFolder = userUploadFolder(userId);

  if (!isUserUploadPublicId(userId, upload.publicId)) {
    throw new UploadVerificationError(
      "That product photo does not belong to this account."
    );
  }

  let resource;
  try {
    resource = await withTimeout(
      cloudinary.api.resource(upload.publicId, {
        resource_type: "image",
        type: "authenticated",
      }),
      ADMIN_TIMEOUT_MS,
      "Cloudinary upload verification"
    );
  } catch {
    throw new UploadVerificationError(
      "We could not verify that product photo with Cloudinary."
    );
  }

  const format = normalizeUploadFormat(resource.format);

  if (
    resource.public_id !== upload.publicId ||
    resource.asset_id !== upload.assetId ||
    resource.type !== "authenticated" ||
    resource.resource_type !== "image" ||
    resource.asset_folder !== expectedFolder ||
    !format ||
    !Number.isInteger(resource.width) ||
    resource.width <= 0 ||
    !Number.isInteger(resource.height) ||
    resource.height <= 0 ||
    !Number.isInteger(resource.bytes) ||
    resource.bytes <= 0 ||
    resource.bytes > MAX_UPLOAD_BYTES
  ) {
    throw new UploadVerificationError(
      "That product photo could not be verified. Please upload it again."
    );
  }

  return {
    publicId: resource.public_id,
    assetId: resource.asset_id,
    width: resource.width,
    height: resource.height,
    format,
    bytes: resource.bytes,
    url: signedImageUrl(resource.public_id, format),
  };
}

export function brandLogoFolder(scope: WorkspaceScope): string {
  if (scope.orgId) {
    if (!USER_ID_PATTERN.test(scope.orgId)) {
      throw new UploadVerificationError("Invalid organization id.");
    }
    return `${ADMUSE_ROOT}/org/${scope.orgId}/${BRAND_SEGMENT}`;
  }
  if (!USER_ID_PATTERN.test(scope.userId)) {
    throw new UploadVerificationError("Invalid user id.");
  }
  return `${ADMUSE_ROOT}/${scope.userId}/${BRAND_SEGMENT}`;
}

export function isBrandLogoPublicId(
  scope: WorkspaceScope,
  publicId: string
): boolean {
  const folder = brandLogoFolder(scope);
  if (!publicId.startsWith(`${folder}/`)) {
    return false;
  }
  const logoId = publicId.slice(folder.length + 1);
  return UPLOAD_ID_PATTERN.test(logoId);
}

/**
 * Issues a short-lived signed upload ticket for a workspace's Brand Kit logo.
 */
export function createBrandLogoTicket(scope: WorkspaceScope): UploadTicket {
  const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();
  const assetFolder = brandLogoFolder(scope);
  const publicId = `${assetFolder}/${randomUUID()}`;
  const timestamp = Math.floor(Date.now() / 1000);

  const paramsToSign = {
    allowed_formats: ALLOWED_FORMATS_PARAM,
    asset_folder: assetFolder,
    public_id: publicId,
    timestamp,
    type: "authenticated",
  };
  const signature = cloudinary.utils.api_sign_request(
    paramsToSign,
    apiSecret
  );

  return {
    cloudName,
    apiKey,
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    timestamp,
    signature,
    publicId,
    assetFolder,
    type: "authenticated",
    allowedFormats: ALLOWED_FORMATS_PARAM,
  };
}

/**
 * Confirms with Cloudinary's Admin API that a brand logo exists as an
 * authenticated image inside the active workspace's brand folder (<= 5 MB).
 */
export async function verifyBrandLogoForScope(
  scope: WorkspaceScope,
  upload: UploadReference
): Promise<VerifiedUpload> {
  getCloudinaryConfig();
  const expectedFolder = brandLogoFolder(scope);

  if (!isBrandLogoPublicId(scope, upload.publicId)) {
    throw new UploadVerificationError(
      "That brand logo does not belong to this workspace."
    );
  }

  let resource;
  try {
    resource = await withTimeout(
      cloudinary.api.resource(upload.publicId, {
        resource_type: "image",
        type: "authenticated",
      }),
      ADMIN_TIMEOUT_MS,
      "Cloudinary brand logo verification"
    );
  } catch {
    throw new UploadVerificationError(
      "We could not verify that brand logo with Cloudinary."
    );
  }

  const format = normalizeUploadFormat(resource.format);

  if (
    resource.public_id !== upload.publicId ||
    resource.asset_id !== upload.assetId ||
    resource.type !== "authenticated" ||
    resource.resource_type !== "image" ||
    resource.asset_folder !== expectedFolder ||
    !format ||
    !Number.isInteger(resource.width) ||
    resource.width <= 0 ||
    !Number.isInteger(resource.height) ||
    resource.height <= 0 ||
    !Number.isInteger(resource.bytes) ||
    resource.bytes <= 0 ||
    resource.bytes > MAX_BRAND_LOGO_BYTES
  ) {
    throw new UploadVerificationError(
      "Brand logo must be a JPG, PNG, or WebP under 5 MB. Please upload it again."
    );
  }

  return {
    publicId: resource.public_id,
    assetId: resource.asset_id,
    width: resource.width,
    height: resource.height,
    format,
    bytes: resource.bytes,
    url: signedImageUrl(resource.public_id, format),
  };
}

const DELETE_BATCH_SIZE = 100;

/**
 * Deletes authenticated Cloudinary image assets in batches.
 * Missing assets ("not_found") are ignored so retries are idempotent.
 */
export async function deleteCloudinaryAssets(publicIds: string[]): Promise<void> {
  const uniqueIds = Array.from(
    new Set(
      publicIds.filter(
        (id) =>
          Boolean(id) && !id.startsWith("sample/") && !id.startsWith("/")
      )
    )
  );
  if (uniqueIds.length === 0) return;

  getCloudinaryConfig();

  for (let i = 0; i < uniqueIds.length; i += DELETE_BATCH_SIZE) {
    const batch = uniqueIds.slice(i, i + DELETE_BATCH_SIZE);
    await withTimeout(
      cloudinary.api.delete_resources(batch, {
        resource_type: "image",
        type: "authenticated",
        invalidate: true,
      }),
      ADMIN_TIMEOUT_MS,
      "Cloudinary asset deletion"
    );
  }
}
