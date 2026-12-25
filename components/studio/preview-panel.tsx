"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Clock,
  Crop,
  Download,
  Loader2,
  Pencil,
  RotateCcw,
  Sparkles,
  Type,
} from "lucide-react";
import {
  AmbientGlow,
  Barcode,
  Button,
  CornerFrame,
  Input,
  Pill,
} from "@/components/ui";
import { getCopySuggestions } from "@/lib/ad-copy-presets";
import type { BrandKitSummary } from "@/lib/data/brand-kit";
import type { AspectRatio, StudioAction, StudioChat } from "@/lib/data/studio";
import type { BillingSummary } from "@/lib/entitlements";
import {
  HEADLINE_STYLE_OPTIONS,
  normalizeHeadlineStyle,
  type HeadlineStyle,
} from "@/lib/headline-styles";

export interface PreviewPanelProps {
  chat: StudioChat;
  billing?: BillingSummary;
  brandKit?: BrandKitSummary;
  resizeOpen?: boolean;
  headlineOpen?: boolean;
  onToggleResize?: () => void;
  onToggleHeadline?: () => void;
  onSelectVariation: (assetId: string) => void;
  onChangeAspectRatio: (ratio: AspectRatio) => void;
  onChangeHeadline: (headline: string, headlineStyle?: HeadlineStyle) => void;
  onChangeAdCopy?: (input: {
    headline: string;
    subheadline: string;
    ctaText: string;
    headlineStyle?: HeadlineStyle;
    showBrandLogo: boolean;
  }) => void;
  onRetry: () => void;
}

const ASPECT_CLASS: Record<AspectRatio, string> = {
  "1:1": "aspect-square max-w-[300px] sm:max-w-[340px] xl:max-w-[380px]",
  "4:5": "aspect-[4/5] max-w-[260px] sm:max-w-[300px] xl:max-w-[336px]",
  "16:9": "aspect-video max-w-full",
};

const RATIOS: { value: AspectRatio; label: string }[] = [
  { value: "1:1", label: "1:1 Square" },
  { value: "4:5", label: "4:5 Portrait" },
  { value: "16:9", label: "16:9 Wide" },
];

function latestJobAction(chat: StudioChat): StudioAction | undefined {
  for (let i = chat.messages.length - 1; i >= 0; i -= 1) {
    const jobs = chat.messages[i].variationJobs;
    if (jobs && jobs.length > 0) {
      return jobs[0].action;
    }
  }
  return undefined;
}

function previewGeneratingLabel(action: StudioAction | undefined): string {
  switch (action) {
    case "edit":
      return "Applying edit";
    case "background":
      return "Replacing background";
    case "remove":
      return "Removing element";
    case "fill_16_9":
      return "Extending to 16:9";
    default:
      return "Generating ad";
  }
}

function previewFailedLabel(action: StudioAction | undefined): string {
  switch (action) {
    case "edit":
      return "Edit failed";
    case "background":
      return "Background replace failed";
    case "remove":
      return "Remove failed";
    case "fill_16_9":
      return "16:9 fill failed";
    default:
      return "Generation failed";
  }
}

/**
 * Right-hand ad preview panel showing waiting, generating, done, and failed states,
 * variation selector, aspect-ratio resize controls, headline overlay editor, and download.
 */
export function PreviewPanel({
  chat,
  billing,
  brandKit,
  resizeOpen: controlledResizeOpen,
  headlineOpen: controlledHeadlineOpen,
  onToggleResize,
  onToggleHeadline,
  onSelectVariation,
  onChangeAspectRatio,
  onChangeHeadline,
  onChangeAdCopy,
  onRetry,
}: PreviewPanelProps) {
  const [localResizeOpen, setLocalResizeOpen] = useState(false);
  const [localHeadlineOpen, setLocalHeadlineOpen] = useState(false);

  const isResizeOpen = controlledResizeOpen ?? localResizeOpen;
  const isHeadlineOpen = controlledHeadlineOpen ?? localHeadlineOpen;

  const toggleResize = () => {
    if (onToggleResize) onToggleResize();
    else setLocalResizeOpen((prev) => !prev);
  };

  const toggleHeadline = () => {
    if (onToggleHeadline) onToggleHeadline();
    else setLocalHeadlineOpen((prev) => !prev);
  };

  const activeAsset =
    chat.variations.find((v) => v.id === chat.selectedAssetId) ||
    chat.variations[0];
  const [headlineDraft, setHeadlineDraft] = useState(chat.headline);
  const [subheadlineDraft, setSubheadlineDraft] = useState(
    chat.subheadline ?? ""
  );
  const [ctaDraft, setCtaDraft] = useState(chat.ctaText ?? "");
  const [styleDraft, setStyleDraft] = useState<HeadlineStyle>(
    normalizeHeadlineStyle(chat.headlineStyle)
  );
  const [showLogoDraft, setShowLogoDraft] = useState(
    Boolean(chat.showBrandLogo)
  );

  const [prevSyncKey, setPrevSyncKey] = useState(
    `${chat.id}:${activeAsset?.id ?? ""}:${chat.headline}:${chat.subheadline ?? ""}:${chat.ctaText ?? ""}:${chat.headlineStyle ?? ""}:${chat.showBrandLogo ? "1" : "0"}`
  );
  const currentSyncKey = `${chat.id}:${activeAsset?.id ?? ""}:${chat.headline}:${chat.subheadline ?? ""}:${chat.ctaText ?? ""}:${chat.headlineStyle ?? ""}:${chat.showBrandLogo ? "1" : "0"}`;
  if (currentSyncKey !== prevSyncKey) {
    setPrevSyncKey(currentSyncKey);
    setHeadlineDraft(chat.headline);
    setSubheadlineDraft(chat.subheadline ?? "");
    setCtaDraft(chat.ctaText ?? "");
    setStyleDraft(normalizeHeadlineStyle(chat.headlineStyle));
    setShowLogoDraft(Boolean(chat.showBrandLogo));
  }

  const latestUserPrompt = useMemo(() => {
    for (let i = chat.messages.length - 1; i >= 0; i -= 1) {
      if (chat.messages[i].role === "user" && chat.messages[i].content.trim()) {
        return chat.messages[i].content;
      }
    }
    return chat.title;
  }, [chat.messages, chat.title]);

  const copyPresets = useMemo(
    () => getCopySuggestions(latestUserPrompt, brandKit?.brandName),
    [latestUserPrompt, brandKit?.brandName]
  );

  const applyCopy = (overrides?: {
    headline?: string;
    subheadline?: string;
    ctaText?: string;
    headlineStyle?: HeadlineStyle;
    showBrandLogo?: boolean;
  }) => {
    const nextHeadline = overrides?.headline ?? headlineDraft;
    const nextSubheadline = overrides?.subheadline ?? subheadlineDraft;
    const nextCta = overrides?.ctaText ?? ctaDraft;
    const nextStyle = overrides?.headlineStyle ?? styleDraft;
    const nextShowLogo = overrides?.showBrandLogo ?? showLogoDraft;

    if (onChangeAdCopy) {
      onChangeAdCopy({
        headline: nextHeadline,
        subheadline: nextSubheadline,
        ctaText: nextCta,
        headlineStyle: nextStyle,
        showBrandLogo: nextShowLogo,
      });
    } else {
      onChangeHeadline(nextHeadline, nextStyle);
    }
  };

  const currentJobAction = latestJobAction(chat);
  const versionItems = chat.variations.filter((v) => v.kind !== "upload");
  const hasSaved16x9 = Boolean(
    activeAsset &&
      (activeAsset.kind === "fill_16_9" ||
        versionItems.some(
          (v) => v.kind === "fill_16_9" && v.parentId === activeAsset.id
        ))
  );
  const activeVersionCaption =
    activeAsset?.kind !== "upload" && activeAsset?.versionLabel
      ? [activeAsset.versionLabel, activeAsset.parentVersionLabel]
          .filter(Boolean)
          .join(" · ")
      : null;

  const previewImageSrc = chat.previewUrl || activeAsset?.url || "";

  const handleDownload = () => {
    if (!activeAsset) return;
    const link = document.createElement("a");
    link.href = chat.downloadUrl || previewImageSrc;
    const slug =
      chat.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "admuse-ad";
    link.download = `${slug}-${chat.aspectRatio.replace(":", "x")}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <CornerFrame className="w-full lg:w-[330px] xl:w-[390px] 2xl:w-[430px] shrink-0 h-full rounded-card border border-ink-border bg-cream shadow-card p-3.5 sm:p-5 flex flex-col relative">
      {/* Vertical barcode on the right edge matching the design */}
      <div className="hidden sm:flex absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none">
        <Barcode orientation="vertical" className="h-32 w-2.5" />
      </div>

      {/* Main preview stage */}
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center sm:pr-3">
        <div className="my-auto w-full flex flex-col items-center">
        {chat.status === "waiting" && (
          <div className="w-full max-w-[300px] sm:max-w-[336px] aspect-[4/5] rounded-inner border border-ink-border bg-cream-subtle/80 p-6 flex flex-col items-center justify-center text-center">
            <div className="h-12 w-12 rounded-pill bg-cream border border-ink-border flex items-center justify-center mb-4">
              <Clock className="h-5 w-5 text-ink-muted animate-pulse" />
            </div>
            <Pill variant="subtle" dot className="mb-2.5 uppercase text-[11px]">
              Waiting in queue
            </Pill>
            <p className="text-sm font-medium text-ink mb-1">
              Preparing your studio slot
            </p>
            <p className="text-xs text-ink-muted max-w-[240px]">
              Your request is queued. Generation starts automatically in a
              moment.
            </p>
          </div>
        )}

        {chat.status === "generating" && (
          <div className="relative w-full max-w-[300px] sm:max-w-[336px] aspect-[4/5] rounded-inner border border-ink-border bg-cream overflow-hidden p-6 flex flex-col items-center justify-center text-center">
            <AmbientGlow />
            <div className="relative z-10 flex flex-col items-center">
              <div className="h-12 w-12 rounded-pill bg-mint border border-teal/50 flex items-center justify-center mb-4 shadow-glow-mint">
                <Loader2 className="h-5 w-5 text-ink animate-spin" />
              </div>
              <Pill
                variant="mint"
                icon={<Sparkles className="h-3.5 w-3.5 text-teal" />}
                className="mb-2.5 uppercase text-[11px]"
              >
                {previewGeneratingLabel(currentJobAction)}
              </Pill>
              <p className="text-sm font-medium text-ink mb-1">
                Composing lighting &amp; variations…
              </p>
              <p className="text-xs text-ink-muted max-w-[240px]">
                Rendering high-resolution concepts for {chat.title}.
              </p>
            </div>
          </div>
        )}

        {chat.status === "failed" && (
          <div className="w-full max-w-[300px] sm:max-w-[336px] aspect-[4/5] rounded-inner border border-danger/60 bg-cream-subtle/50 p-6 flex flex-col items-center justify-center text-center">
            <div className="h-12 w-12 rounded-pill bg-danger/10 border border-danger/40 flex items-center justify-center mb-4">
              <AlertTriangle className="h-5 w-5 text-danger" />
            </div>
            <p className="font-display font-bold text-base text-ink mb-1.5">
              {previewFailedLabel(currentJobAction)}
            </p>
            <p className="text-xs text-ink-muted max-w-[260px] mb-5 leading-relaxed">
              {chat.errorMessage ||
                "Something went wrong while rendering this ad. Your credit was refunded."}
            </p>
            <Button
              variant="action"
              size="sm"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={onRetry}
              className="font-display font-semibold uppercase tracking-wide"
            >
              Retry generation
            </Button>
          </div>
        )}

        {chat.status === "done" && !activeAsset && (
          <div className="w-full max-w-[300px] sm:max-w-[336px] aspect-[4/5] rounded-inner border border-dashed border-ink-border bg-cream-subtle/50 p-6 flex flex-col items-center justify-center text-center">
            {chat.productImageUrl ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={chat.productImageUrl}
                  alt="Uploaded product preview"
                  className="h-28 w-28 rounded-inner object-cover border border-ink-border mb-4"
                />
                <Pill variant="mint" className="mb-2 uppercase text-[11px]">
                  Product ready
                </Pill>
                <p className="text-xs text-ink-muted max-w-[220px]">
                  Enter a prompt in the studio chat to generate your first ad
                  variations.
                </p>
              </>
            ) : (
              <>
                <div className="h-12 w-12 rounded-inner bg-cream border border-ink-border flex items-center justify-center mb-3">
                  <Sparkles className="h-5 w-5 text-ink-muted" />
                </div>
                <p className="text-sm font-medium text-ink mb-1">
                  Ad preview canvas
                </p>
                <p className="text-xs text-ink-muted max-w-[220px]">
                  Upload a product photo and describe your ad to preview
                  variations here.
                </p>
              </>
            )}
          </div>
        )}

        {chat.status === "done" && activeAsset && (
          <div className="w-full flex flex-col items-center">
            <div
              className={[
                "relative w-full mx-auto rounded-inner overflow-hidden border border-ink-border/40 bg-cream-subtle shadow-card transition-all duration-200",
                ASPECT_CLASS[chat.aspectRatio],
              ].join(" ")}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewImageSrc}
                alt={activeAsset.alt}
                className="h-full w-full object-cover"
              />

              <div className="absolute bottom-2.5 right-2.5">
                <Pill variant="outline" className="text-[10px] px-2 py-0.5 bg-cream/90">
                  {chat.aspectRatio}
                </Pill>
              </div>
            </div>

            {/* Active version caption & horizontal version strip */}
            {activeVersionCaption && (
              <div className="w-full flex items-center justify-between gap-2 mt-2.5 px-0.5">
                <span className="text-[11px] font-medium text-ink-muted truncate">
                  {activeVersionCaption}
                </span>
              </div>
            )}

            {versionItems.length > 0 && (
              <div className="w-full flex items-stretch gap-2 mt-2 overflow-x-auto pb-1">
                {versionItems.map((v, index) => {
                  const isSelected = activeAsset.id === v.id;
                  const shortLabel = v.versionLabel ?? `V${index + 1}`;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onSelectVariation(v.id)}
                      aria-label={`Preview ${shortLabel}${
                        v.parentVersionLabel ? ` ${v.parentVersionLabel}` : ""
                      }`}
                      className={[
                        "w-[76px] shrink-0 rounded-inner p-1 border transition-all cursor-pointer text-left flex flex-col gap-1",
                        isSelected
                          ? "border-teal ring-2 ring-teal/35 bg-mint/25"
                          : "border-ink-border hover:border-ink-border-strong bg-cream",
                      ].join(" ")}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={v.url}
                        alt={v.alt}
                        className="w-full aspect-square rounded-sm object-cover bg-cream-subtle"
                      />
                      <div className="px-0.5 min-w-0">
                        <div className="text-[10px] font-semibold text-ink truncate">
                          {shortLabel}
                        </div>
                        {v.parentVersionLabel && (
                          <div className="text-[9px] text-ink-muted truncate">
                            {v.parentVersionLabel}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
        </div>
      </div>

      {/* Expandable Resize or Headline panel */}
      {isResizeOpen && (
        <div className="mt-3 pt-3 border-t border-ink-border/20 sm:pr-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              Aspect ratio
            </span>
            <span className="text-[10px] text-ink-muted">
              {hasSaved16x9
                ? "16:9 fill saved (reused free)"
                : "16:9 uses 1 credit once"}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {RATIOS.map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => onChangeAspectRatio(r.value)}
                className="cursor-pointer"
              >
                <Pill
                  interactive
                  selected={chat.aspectRatio === r.value}
                  variant="outline"
                >
                  {r.label}
                </Pill>
              </button>
            ))}
          </div>
        </div>
      )}

      {isHeadlineOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            applyCopy();
          }}
          className="mt-3 pt-3 border-t border-ink-border/20 space-y-2.5 sm:pr-3 max-h-[260px] overflow-y-auto"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-medium uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
              <Type className="h-3.5 w-3.5" />
              Ad Copy &amp; CTA
            </div>
            <span className="text-[10px] text-ink-muted">0 credits</span>
          </div>

          {/* 1-click curated copy ideas */}
          <div className="flex flex-wrap items-center gap-1.5">
            {copyPresets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setHeadlineDraft(preset.headline);
                  setSubheadlineDraft(preset.subheadline);
                  setCtaDraft(preset.ctaText);
                  applyCopy({
                    headline: preset.headline,
                    subheadline: preset.subheadline,
                    ctaText: preset.ctaText,
                  });
                }}
                className="cursor-pointer"
              >
                <Pill variant="subtle" interactive className="text-[10px] px-2 py-0.5">
                  <Sparkles className="h-2.5 w-2.5 mr-1 inline" />
                  {preset.label}
                </Pill>
              </button>
            ))}
          </div>

          <Input
            value={headlineDraft}
            onChange={(e) => setHeadlineDraft(e.target.value)}
            placeholder="Headline (e.g. Run Beyond Limits)"
            aria-label="Headline"
            maxLength={40}
          />
          <Input
            value={subheadlineDraft}
            onChange={(e) => setSubheadlineDraft(e.target.value)}
            placeholder="Subheadline (e.g. Lightweight cushion for daily miles)"
            aria-label="Subheadline"
            maxLength={80}
          />
          <div className="flex items-center gap-1.5">
            <Input
              value={ctaDraft}
              onChange={(e) => setCtaDraft(e.target.value)}
              placeholder="CTA badge (e.g. Shop Now)"
              aria-label="CTA badge"
              maxLength={24}
              className="flex-1"
            />
            <Button
              type="submit"
              variant="action"
              size="sm"
              className="font-display font-semibold uppercase tracking-wide shrink-0"
            >
              Apply
            </Button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {HEADLINE_STYLE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  setStyleDraft(option.value);
                  if (
                    headlineDraft.trim() ||
                    subheadlineDraft.trim() ||
                    ctaDraft.trim() ||
                    showLogoDraft
                  ) {
                    applyCopy({ headlineStyle: option.value });
                  }
                }}
                className="cursor-pointer"
              >
                <Pill
                  interactive
                  selected={styleDraft === option.value}
                  variant="outline"
                >
                  {option.label}
                </Pill>
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            {brandKit?.logoPublicId ? (
              <button
                type="button"
                onClick={() => {
                  const next = !showLogoDraft;
                  setShowLogoDraft(next);
                  applyCopy({ showBrandLogo: next });
                }}
                className="cursor-pointer"
              >
                <Pill
                  interactive
                  selected={showLogoDraft}
                  variant={showLogoDraft ? "mint" : "outline"}
                >
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-full border border-ink-border/40 mr-1.5"
                    style={{ backgroundColor: brandKit.accentColor }}
                  />
                  {showLogoDraft ? "Brand Logo On" : "Show Brand Logo"}
                </Pill>
              </button>
            ) : (
              <Link
                href="/profile"
                className="text-[11px] text-ink-muted hover:text-ink underline underline-offset-4"
              >
                Add brand logo &amp; color in Profile
              </Link>
            )}
          </div>
        </form>
      )}

      {/* Bottom action bar matching design */}
      <div className="pt-3 mt-3 border-t border-ink-border/20 flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 sm:gap-2 sm:pr-3 shrink-0">
        <Button
          variant={isHeadlineOpen ? "ghost" : "secondary"}
          size="sm"
          leftIcon={<Pencil className="h-3.5 w-3.5" />}
          disabled={chat.status !== "done" || !activeAsset}
          onClick={toggleHeadline}
          aria-label="HEADLINE"
          className="font-display font-semibold uppercase tracking-wide flex-1 px-2.5 sm:px-3 text-[11px] sm:text-xs"
        >
          HEADLINE
        </Button>
        <Button
          variant={isResizeOpen ? "ghost" : "secondary"}
          size="sm"
          leftIcon={<Crop className="h-3.5 w-3.5" />}
          disabled={chat.status !== "done" || !activeAsset}
          onClick={toggleResize}
          className="font-display font-semibold uppercase tracking-wide flex-1 px-2.5 sm:px-3 text-[11px] sm:text-xs"
        >
          RESIZE
        </Button>
        <Button
          variant="action"
          size="sm"
          leftIcon={<Download className="h-3.5 w-3.5" />}
          disabled={chat.status !== "done" || !activeAsset}
          onClick={handleDownload}
          className="font-display font-semibold uppercase tracking-wide flex-1 min-w-full sm:min-w-0 px-2.5 sm:px-3 text-[11px] sm:text-xs"
        >
          {billing && !billing.hdDownload ? "DOWNLOAD 1024px" : "DOWNLOAD HD"}
        </Button>
      </div>
    </CornerFrame>
  );
}
