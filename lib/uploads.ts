export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const ALLOWED_UPLOAD_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedUploadMimeType = (typeof ALLOWED_UPLOAD_MIME_TYPES)[number];

export const ALLOWED_UPLOAD_FORMATS = ["jpg", "png", "webp"] as const;

export type UploadFormat = (typeof ALLOWED_UPLOAD_FORMATS)[number];

export interface UploadReference {
  publicId: string;
  assetId: string;
}

export interface UploadTicket {
  cloudName: string;
  apiKey: string;
  uploadUrl: string;
  timestamp: number;
  signature: string;
  publicId: string;
  assetFolder: string;
  type: "authenticated";
  allowedFormats: string;
}

export interface VerifiedUpload extends UploadReference {
  width: number;
  height: number;
  format: UploadFormat;
  bytes: number;
  url: string;
}
