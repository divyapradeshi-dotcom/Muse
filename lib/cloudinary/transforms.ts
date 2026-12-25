import {
  getContrastTextColor,
  HEADLINE_STYLE_OPTIONS,
  normalizeHeadlineStyle,
  normalizeHexColor,
} from "@/lib/headline-styles";
import { cloudinary, getCloudinaryConfig } from "./client";
import { normalizeUploadFormat } from "./uploads";

export function sanitizeAttachmentSlug(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned.slice(0, 80) || "admuse-ad";
}

export function buildDownloadSlug(input: {
  chatTitle: string;
  versionLabel?: string;
  aspectRatio: "1:1" | "4:5" | "16:9";
}): string {
  const titlePart = sanitizeAttachmentSlug(input.chatTitle);
  const versionMatch = input.versionLabel?.match(/^(V\d+)/i);
  const versionPart = versionMatch ? versionMatch[1].toLowerCase() : "ad";
  const ratioPart = input.aspectRatio.replace(":", "x");
  return sanitizeAttachmentSlug(`${titlePart}-${versionPart}-${ratioPart}`);
}

export function signedPreviewImageUrl(input: {
  publicId: string;
  format?: string | null;
  aspectRatio: "1:1" | "4:5" | "16:9";
  headlineText?: string | null;
  headlineStyle?: string | null;
  subheadlineText?: string | null;
  ctaText?: string | null;
  ctaColor?: string | null;
  brandLogoPublicId?: string | null;
  downloadFilename?: string | null;
  maxDownloadWidth?: number | null;
}): string {
  getCloudinaryConfig();

  const transformation: Record<string, unknown>[] = [];

  if (input.aspectRatio === "4:5") {
    transformation.push({
      crop: "fill",
      gravity: "auto",
      aspect_ratio: "4:5",
    });
  }

  const styleKey = normalizeHeadlineStyle(input.headlineStyle);
  const style =
    HEADLINE_STYLE_OPTIONS.find((item) => item.value === styleKey) ??
    HEADLINE_STYLE_OPTIONS[0];

  const trimmedHeadline = input.headlineText?.trim() ?? "";
  const trimmedSubheadline = input.subheadlineText?.trim() ?? "";
  const trimmedCta = input.ctaText?.trim() ?? "";
  const hasHeadline = trimmedHeadline.length > 0;
  const hasSubheadline = trimmedSubheadline.length > 0;
  const hasCta = trimmedCta.length > 0;

  if (hasHeadline) {
    const headlineY =
      style.gravity === "north"
        ? 0.06
        : hasSubheadline && hasCta
          ? 0.22
          : hasSubheadline || hasCta
            ? 0.14
            : 0.06;

    transformation.push({
      overlay: {
        font_family: "Montserrat",
        font_size: 60,
        font_weight: "bold",
        text: trimmedHeadline,
      },
      color: style.color,
      crop: "fit",
      width: 0.85,
      flags: "relative",
    });
    transformation.push({
      flags: "layer_apply",
      gravity: style.gravity,
      y: headlineY,
    });
  }

  if (hasSubheadline) {
    const subheadlineY =
      style.gravity === "north"
        ? hasHeadline
          ? 0.15
          : 0.06
        : hasCta
          ? 0.14
          : 0.06;

    transformation.push({
      overlay: {
        font_family: "Montserrat",
        font_size: 32,
        font_weight: "normal",
        text: trimmedSubheadline,
      },
      color: style.color,
      crop: "fit",
      width: 0.82,
      flags: "relative",
    });
    transformation.push({
      flags: "layer_apply",
      gravity: style.gravity,
      y: subheadlineY,
    });
  }

  if (hasCta) {
    const ctaBg = normalizeHexColor(input.ctaColor);
    const ctaTextColor = getContrastTextColor(ctaBg);
    const ctaY =
      style.gravity === "north"
        ? hasHeadline && hasSubheadline
          ? 0.24
          : hasHeadline || hasSubheadline
            ? 0.16
            : 0.06
        : 0.06;

    transformation.push({
      overlay: {
        font_family: "Montserrat",
        font_size: 28,
        font_weight: "bold",
        text: `  ${trimmedCta}  `,
      },
      color: ctaTextColor,
      background: ctaBg,
      radius: 12,
      crop: "fit",
      width: 0.7,
      flags: "relative",
    });
    transformation.push({
      flags: "layer_apply",
      gravity: style.gravity,
      y: ctaY,
    });
  }

  const trimmedLogo = input.brandLogoPublicId?.trim() ?? "";
  if (trimmedLogo.length > 0) {
    transformation.push({
      overlay: trimmedLogo.replaceAll("/", ":"),
      crop: "limit",
      width: 0.16,
      flags: "relative",
    });
    transformation.push({
      flags: "layer_apply",
      gravity: style.gravity === "north" ? "south_east" : "north_east",
      x: 0.05,
      y: 0.05,
    });
  }

  const isDownload = Boolean(input.downloadFilename);
  if (isDownload && input.maxDownloadWidth) {
    transformation.push({
      crop: "limit",
      width: input.maxDownloadWidth,
    });
  }
  if (input.downloadFilename) {
    transformation.push({
      flags: `attachment:${sanitizeAttachmentSlug(input.downloadFilename)}`,
    });
  }

  const normalizedFormat = isDownload
    ? "png"
    : normalizeUploadFormat(input.format);

  return cloudinary.url(input.publicId, {
    resource_type: "image",
    type: "authenticated",
    sign_url: true,
    secure: true,
    ...(normalizedFormat ? { format: normalizedFormat } : {}),
    ...(transformation.length > 0 ? { transformation } : {}),
  });
}
