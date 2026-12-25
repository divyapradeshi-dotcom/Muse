"use client";

import React, { useRef, useState } from "react";
import { ImagePlus, Palette, Sparkles, Trash2 } from "lucide-react";
import { Button, Input, Pill } from "@/components/ui";
import { saveBrandKitAction } from "@/lib/actions/studio";
import { createBrandLogoTicketAction } from "@/lib/actions/uploads";
import type { BrandKitSummary } from "@/lib/data/brand-kit";
import {
  getContrastTextColor,
  HEX_COLOR_PATTERN,
  normalizeHexColor,
} from "@/lib/headline-styles";
import type { UploadReference } from "@/lib/uploads";

const MAX_BRAND_LOGO_BYTES = 5 * 1024 * 1024;
const ALLOWED_LOGO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const ACCENT_PRESETS = [
  "#FACC15",
  "#18181B",
  "#0D9488",
  "#E11D48",
  "#2563EB",
];

export interface BrandKitCardProps {
  initialBrandKit: BrandKitSummary;
  workspaceLabel: string;
  onSaved?: () => void;
}

export function BrandKitCard({
  initialBrandKit,
  workspaceLabel,
  onSaved,
}: BrandKitCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [brandName, setBrandName] = useState(initialBrandKit.brandName);
  const [accentColor, setAccentColor] = useState(initialBrandKit.accentColor);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(
    initialBrandKit.logoUrl
  );
  const [pendingLogoUpload, setPendingLogoUpload] =
    useState<UploadReference | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const normalizedColor = normalizeHexColor(accentColor);
  const badgeTextColor = getContrastTextColor(normalizedColor);

  const handleFileSelected = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError(null);
    setSavedNotice(null);

    if (!ALLOWED_LOGO_TYPES.has(file.type)) {
      setError("Brand logo must be a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size <= 0 || file.size > MAX_BRAND_LOGO_BYTES) {
      setError("Brand logo must be 5 MB or smaller.");
      return;
    }

    setUploadingLogo(true);
    try {
      const ticket = await createBrandLogoTicketAction({
        mimeType: file.type,
        size: file.size,
      });

      const formData = new FormData();
      formData.append("file", file);
      formData.append("api_key", ticket.apiKey);
      formData.append("timestamp", String(ticket.timestamp));
      formData.append("signature", ticket.signature);
      formData.append("public_id", ticket.publicId);
      formData.append("asset_folder", ticket.assetFolder);
      formData.append("type", ticket.type);
      formData.append("allowed_formats", ticket.allowedFormats);

      const response = await fetch(ticket.uploadUrl, {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json()) as {
        public_id?: string;
        asset_id?: string;
        error?: { message?: string };
      };

      if (!response.ok || !payload.public_id || !payload.asset_id) {
        throw new Error(
          payload.error?.message || "Could not upload brand logo."
        );
      }

      setPendingLogoUpload({
        publicId: payload.public_id,
        assetId: payload.asset_id,
      });
      setRemoveLogo(false);
      setLogoPreviewUrl(URL.createObjectURL(file));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not upload brand logo."
      );
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleRemoveLogo = () => {
    setError(null);
    setSavedNotice(null);
    setPendingLogoUpload(null);
    setRemoveLogo(true);
    setLogoPreviewUrl(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || uploadingLogo) return;

    if (!HEX_COLOR_PATTERN.test(accentColor.trim())) {
      setError("Accent color must be a 6-digit hex code like #FACC15.");
      return;
    }

    setSaving(true);
    setError(null);
    setSavedNotice(null);

    try {
      const updated = await saveBrandKitAction({
        brandName: brandName.trim(),
        accentColor: normalizedColor,
        logoUpload: pendingLogoUpload ?? undefined,
        removeLogo,
      });
      setBrandName(updated.brandName);
      setAccentColor(updated.accentColor);
      setLogoPreviewUrl(updated.logoUrl);
      setPendingLogoUpload(null);
      setRemoveLogo(false);
      setSavedNotice("Brand Kit saved for this workspace.");
      onSaved?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save Brand Kit."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="brand-kit-heading" className="pt-2">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2
            id="brand-kit-heading"
            className="font-display text-xl sm:text-h2 font-bold text-ink"
          >
            Brand Kit
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Applied to CTA badges and optional logo overlays in {workspaceLabel}
          </p>
        </div>
        <Pill variant="subtle" icon={<Sparkles className="h-3 w-3" />}>
          0 AI Credits
        </Pill>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-card border border-ink-border bg-cream p-4 sm:p-5 space-y-5 shadow-card"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Brand Name & Accent Color */}
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="brand-name-input"
                className="text-xs font-semibold uppercase tracking-wider text-ink-muted"
              >
                Brand Name
              </label>
              <Input
                id="brand-name-input"
                value={brandName}
                onChange={(e) => {
                  setBrandName(e.target.value.slice(0, 40));
                  setSavedNotice(null);
                }}
                placeholder="e.g. Lumière Studio"
                maxLength={40}
                disabled={saving}
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="brand-accent-input"
                className="text-xs font-semibold uppercase tracking-wider text-ink-muted flex items-center gap-1.5"
              >
                <Palette className="h-3.5 w-3.5" />
                <span>CTA Accent Color</span>
              </label>
              <div className="flex items-center gap-2.5">
                <input
                  type="color"
                  aria-label="Pick brand accent color"
                  value={normalizedColor}
                  onChange={(e) => {
                    setAccentColor(e.target.value.toUpperCase());
                    setSavedNotice(null);
                  }}
                  className="h-10 w-12 rounded-inner border border-ink-border bg-cream p-1 cursor-pointer shrink-0"
                />
                <Input
                  id="brand-accent-input"
                  value={accentColor}
                  onChange={(e) => {
                    setAccentColor(e.target.value);
                    setSavedNotice(null);
                  }}
                  placeholder="#FACC15"
                  maxLength={7}
                  disabled={saving}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {ACCENT_PRESETS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Select accent color ${hex}`}
                    onClick={() => {
                      setAccentColor(hex);
                      setSavedNotice(null);
                    }}
                    className={`h-6 w-6 rounded-pill border transition-transform cursor-pointer ${
                      normalizedColor === hex
                        ? "border-ink scale-110 ring-2 ring-ink/20"
                        : "border-ink-border/60 hover:scale-105"
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <span className="ml-auto inline-flex items-center rounded-pill px-3 py-1 text-[11px] font-bold tracking-wide border border-ink-border/20"
                  style={{
                    backgroundColor: normalizedColor,
                    color: badgeTextColor,
                  }}
                >
                  Shop Now
                </span>
              </div>
            </div>
          </div>

          {/* Brand Logo */}
          <div className="space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted block">
              Brand Logo (Optional)
            </span>
            <div className="rounded-inner border border-dashed border-ink-border bg-cream-subtle/60 p-4 flex items-center gap-4">
              <div className="h-16 w-16 rounded-inner border border-ink-border bg-cream flex items-center justify-center overflow-hidden shrink-0">
                {logoPreviewUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={logoPreviewUrl}
                    alt="Workspace brand logo"
                    className="h-full w-full object-contain p-1.5"
                  />
                ) : (
                  <ImagePlus className="h-6 w-6 text-ink-muted" />
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-xs text-ink-muted leading-relaxed">
                  PNG or WebP with transparent background works best (up to 5 MB).
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileSelected}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={uploadingLogo || saving}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {uploadingLogo
                      ? "Uploading..."
                      : logoPreviewUrl
                        ? "Replace Logo"
                        : "Upload Logo"}
                  </Button>
                  {logoPreviewUrl && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                      disabled={uploadingLogo || saving}
                      onClick={handleRemoveLogo}
                      className="text-danger border-danger/40 hover:bg-danger/5"
                    >
                      Remove
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-ink-border/15">
          <div className="text-xs">
            {error && (
              <span role="alert" className="font-medium text-danger">
                {error}
              </span>
            )}
            {!error && savedNotice && (
              <span className="font-medium text-teal">{savedNotice}</span>
            )}
          </div>

          <Button
            type="submit"
            variant="action"
            size="md"
            disabled={saving || uploadingLogo}
          >
            {saving ? "Saving..." : "Save Brand Kit"}
          </Button>
        </div>
      </form>
    </section>
  );
}
