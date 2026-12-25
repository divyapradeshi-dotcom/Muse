"use server";

import { z } from "zod";
import { requireUserId, requireWorkspace } from "@/lib/auth";
import {
  createBrandLogoTicket,
  createUploadTicket,
  verifyUploadForUser,
} from "@/lib/cloudinary/uploads";
import { MAX_UPLOAD_BYTES } from "@/lib/uploads";

const MAX_BRAND_LOGO_BYTES = 5 * 1024 * 1024;

const createUploadTicketSchema = z.object({
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  size: z.number().int().min(1).max(MAX_UPLOAD_BYTES),
});

const createBrandLogoTicketSchema = z.object({
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  size: z.number().int().min(1).max(MAX_BRAND_LOGO_BYTES),
});

const verifyUploadSchema = z.object({
  publicId: z.string().trim().min(1).max(500),
  assetId: z.string().trim().min(1).max(200),
});

export async function createUploadTicketAction(input: {
  mimeType: string;
  size: number;
}) {
  const userId = await requireUserId();
  createUploadTicketSchema.parse(input);
  return createUploadTicket(userId);
}

export async function createBrandLogoTicketAction(input: {
  mimeType: string;
  size: number;
}) {
  const scope = await requireWorkspace();
  createBrandLogoTicketSchema.parse(input);
  return createBrandLogoTicket(scope);
}

export async function verifyUploadAction(input: {
  publicId: string;
  assetId: string;
}) {
  const userId = await requireUserId();
  const parsed = verifyUploadSchema.parse(input);

  try {
    const upload = await verifyUploadForUser(userId, parsed);
    return { ok: true as const, upload };
  } catch (error) {
    console.error("Upload verification failed", error);
    return {
      ok: false as const,
      message:
        "We could not verify that product photo. Please upload it again.",
    };
  }
}
