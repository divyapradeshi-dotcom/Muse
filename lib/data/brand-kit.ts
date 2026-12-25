import { randomUUID } from "node:crypto";
import type { WorkspaceScope } from "@/lib/auth";
import { deleteCloudinaryAssets, signedImageUrl } from "@/lib/cloudinary/uploads";
import { usageScopeFor } from "@/lib/entitlements";
import {
  DEFAULT_BRAND_ACCENT_COLOR,
  normalizeHexColor,
} from "@/lib/headline-styles";
import type { VerifiedUpload } from "@/lib/uploads";
import { db } from "@/prisma/db";

export interface BrandKitSummary {
  brandName: string;
  accentColor: string;
  logoPublicId: string | null;
  logoAssetId: string | null;
  logoFormat: string | null;
  logoUrl: string | null;
}

export const EMPTY_BRAND_KIT: BrandKitSummary = {
  brandName: "",
  accentColor: DEFAULT_BRAND_ACCENT_COLOR,
  logoPublicId: null,
  logoAssetId: null,
  logoFormat: null,
  logoUrl: null,
};

function toSummary(row: {
  brandName: string;
  accentColor: string;
  logoPublicId: string | null;
  logoAssetId: string | null;
  logoFormat: string | null;
}): BrandKitSummary {
  return {
    brandName: row.brandName,
    accentColor: normalizeHexColor(row.accentColor),
    logoPublicId: row.logoPublicId,
    logoAssetId: row.logoAssetId,
    logoFormat: row.logoFormat,
    logoUrl: row.logoPublicId
      ? signedImageUrl(row.logoPublicId, row.logoFormat)
      : null,
  };
}

export async function getBrandKitForScope(
  scope: WorkspaceScope
): Promise<BrandKitSummary> {
  const usageScope = usageScopeFor(scope);
  const row = await db.orm.public.BrandKit.where({ usageScope }).first();
  if (!row) {
    return { ...EMPTY_BRAND_KIT };
  }
  return toSummary(row);
}

export async function upsertBrandKitForScope(
  scope: WorkspaceScope,
  input: {
    brandName: string;
    accentColor: string;
    logo?: VerifiedUpload | null;
    removeLogo?: boolean;
  }
): Promise<BrandKitSummary> {
  const usageScope = usageScopeFor(scope);
  const normalizedColor = normalizeHexColor(input.accentColor);
  const trimmedName = input.brandName.trim().slice(0, 40);

  const existing = await db.orm.public.BrandKit.where({ usageScope }).first();
  const previousLogoPublicId = existing?.logoPublicId ?? null;

  const nextLogoPublicId = input.removeLogo
    ? null
    : input.logo
      ? input.logo.publicId
      : (existing?.logoPublicId ?? null);
  const nextLogoAssetId = input.removeLogo
    ? null
    : input.logo
      ? input.logo.assetId
      : (existing?.logoAssetId ?? null);
  const nextLogoFormat = input.removeLogo
    ? null
    : input.logo
      ? input.logo.format
      : (existing?.logoFormat ?? null);

  const saved = await db.transaction(async (tx) => {
    await tx.raw.sql`
      INSERT INTO "User" ("id", "createdAt")
      VALUES (${scope.userId}, now())
      ON CONFLICT ("id") DO NOTHING
    `;

    if (existing) {
      await tx.orm.public.BrandKit.where({ usageScope }).updateFirst({
        brandName: trimmedName,
        accentColor: normalizedColor,
        logoPublicId: nextLogoPublicId,
        logoAssetId: nextLogoAssetId,
        logoFormat: nextLogoFormat,
        updatedAt: new Date(),
      });
      return {
        brandName: trimmedName,
        accentColor: normalizedColor,
        logoPublicId: nextLogoPublicId,
        logoAssetId: nextLogoAssetId,
        logoFormat: nextLogoFormat,
      };
    }

    const created = await tx.orm.public.BrandKit.create({
      id: randomUUID(),
      usageScope,
      userId: scope.userId,
      brandName: trimmedName,
      accentColor: normalizedColor,
      logoPublicId: nextLogoPublicId,
      logoAssetId: nextLogoAssetId,
      logoFormat: nextLogoFormat,
    });
    return created;
  });

  if (
    previousLogoPublicId &&
    previousLogoPublicId !== nextLogoPublicId
  ) {
    try {
      await deleteCloudinaryAssets([previousLogoPublicId]);
    } catch (error) {
      console.error("Failed to delete previous brand logo", error);
    }
  }

  return toSummary(saved);
}
