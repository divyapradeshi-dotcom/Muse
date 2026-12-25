"use client";

import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  Clock,
  Crop,
  Eraser,
  ImagePlus,
  Loader2,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  SendHorizontal,
  Sparkles,
  Upload,
  User,
  X,
  Zap,
} from "lucide-react";
import { UpgradeButton } from "@/components/billing/upgrade-button";
import { Button, CornerFrame, Pill } from "@/components/ui";
import type { BillingSummary } from "@/lib/entitlements";
import {
  createUploadTicketAction,
  verifyUploadAction,
} from "@/lib/actions/uploads";
import {
  SAMPLE_PRODUCT_ASSETS,
  type PromptAction,
  type StudioAction,
  type StudioChat,
} from "@/lib/data/studio";
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  type UploadReference,
  type VerifiedUpload,
} from "@/lib/uploads";

export interface ChatPanelProps {
  chat: StudioChat;
  billing?: BillingSummary;
  onSubmitPrompt: (
    prompt: string,
    upload?: UploadReference,
    requestId?: string,
    mode?: PromptAction
  ) => Promise<void>;
  onSelectVariation: (assetId: string) => void;
  onRetryVariation: (generationId: string) => void;
  onNewChat: () => void;
  onRequestResize: () => void;
}

const STARTER_PROMPTS = [
  "Luxury studio water surface with soft light and white lilies",
  "Minimalist cream stone plinth with warm morning shadows",
  "Bold editorial campaign with clean product focus and headline",
];

const ALLOWED_TYPES = new Set<string>(ALLOWED_UPLOAD_MIME_TYPES);
const UPLOAD_TIMEOUT_MS = 60_000;

interface UploadResponse {
  public_id?: unknown;
  asset_id?: unknown;
  error?: { message?: unknown };
}

type EditMode = Exclude<PromptAction, "generate">;

const EDIT_PILLS: {
  action: EditMode;
  label: string;
  placeholder: string;
  icon: React.ReactNode;
}[] = [
  {
    action: "edit",
    label: "EDIT",
    placeholder: "Describe the edit…",
    icon: <Pencil className="h-3.5 w-3.5" />,
  },
  {
    action: "background",
    label: "BACKGROUND",
    placeholder: "Describe the new background…",
    icon: <Palette className="h-3.5 w-3.5" />,
  },
  {
    action: "remove",
    label: "REMOVE",
    placeholder: "What should be removed?",
    icon: <Eraser className="h-3.5 w-3.5" />,
  },
];

function jobActionLabel(action: StudioAction | undefined): string | null {
  switch (action) {
    case "edit":
      return "Edit";
    case "background":
      return "Background";
    case "remove":
      return "Remove";
    default:
      return null;
  }
}

function jobTileStatusCopy(
  action: StudioAction | undefined,
  isGenerating: boolean
): string {
  switch (action) {
    case "edit":
      return isGenerating ? "Applying edit…" : "Queued for edit";
    case "background":
      return isGenerating
        ? "Replacing background…"
        : "Queued for background";
    case "remove":
      return isGenerating ? "Removing element…" : "Queued for remove";
    default:
      return isGenerating ? "Rendering variation…" : "Queued for generation";
  }
}

/**
 * Center studio conversation panel: handles both the empty product-upload state
 * and active multi-turn ad generation/refinement with variation thumbnails.
 */
export function ChatPanel({
  chat,
  billing,
  onSubmitPrompt,
  onSelectVariation,
  onRetryVariation,
  onNewChat,
  onRequestResize,
}: ChatPanelProps) {
  const [prompt, setPrompt] = useState("");
  const [armedAction, setArmedAction] = useState<EditMode | null>(null);
  const [stagedUpload, setStagedUpload] = useState<VerifiedUpload | undefined>(
    undefined
  );
  const [selectedSampleId, setSelectedSampleId] = useState<string | undefined>(
    undefined
  );
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadRequestRef = useRef(0);
  const submitRequestIdRef = useRef<string | null>(null);

  const isEmpty = chat.messages.length === 0;
  const activeProductPreview = stagedUpload?.url || chat.productImageUrl;
  const isBusy =
    chat.status === "waiting" ||
    chat.status === "generating" ||
    submitting;
  const canInteract = !isBusy && !uploading;
  const selectedVariation =
    chat.variations.find((v) => v.id === chat.selectedAssetId) ??
    chat.variations[0];
  const canEditSelected = Boolean(selectedVariation?.isEditable);
  const activeMode: PromptAction =
    canEditSelected && armedAction ? armedAction : "generate";
  const activePill = EDIT_PILLS.find((p) => p.action === activeMode);

  const uploadWithTicket = async (
    file: File,
    sampleId: string | undefined,
    requestId: number
  ) => {
    try {
      const ticket = await createUploadTicketAction({
        mimeType: file.type,
        size: file.size,
      });

      const formData = new FormData();
      formData.append("file", file, file.name || "product-photo");
      formData.append("api_key", ticket.apiKey);
      formData.append("timestamp", String(ticket.timestamp));
      formData.append("signature", ticket.signature);
      formData.append("public_id", ticket.publicId);
      formData.append("asset_folder", ticket.assetFolder);
      formData.append("type", ticket.type);
      formData.append("allowed_formats", ticket.allowedFormats);

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), UPLOAD_TIMEOUT_MS);
      let response: Response;
      try {
        response = await fetch(ticket.uploadUrl, {
          method: "POST",
          body: formData,
          signal: controller.signal,
        });
      } catch (error) {
        if (controller.signal.aborted) {
          throw new Error("Upload timed out. Please try again.");
        }
        throw error;
      } finally {
        clearTimeout(timeout);
      }
      const result = (await response
        .json()
        .catch(() => null)) as UploadResponse | null;

      if (!response.ok) {
        const message =
          typeof result?.error?.message === "string"
            ? result.error.message
            : "Upload failed. Please try again.";
        throw new Error(message);
      }

      const publicId =
        typeof result?.public_id === "string" ? result.public_id : "";
      const assetId =
        typeof result?.asset_id === "string" ? result.asset_id : "";
      if (!publicId || !assetId) {
        throw new Error("Cloudinary returned an incomplete upload.");
      }

      const verification = await verifyUploadAction({ publicId, assetId });
      if (!verification.ok) {
        throw new Error(verification.message);
      }
      if (requestId !== uploadRequestRef.current) return;

      setStagedUpload(verification.upload);
      setSelectedSampleId(sampleId);
    } catch (error) {
      if (requestId !== uploadRequestRef.current) return;
      setStagedUpload(undefined);
      setSelectedSampleId(undefined);
      setUploadError(
        error instanceof Error
          ? error.message
          : "Upload failed. Please try again."
      );
    } finally {
      if (requestId === uploadRequestRef.current) {
        setUploading(false);
      }
    }
  };

  const handleFile = (file: File | undefined) => {
    if (!file || !canInteract) return;
    setUploadError(null);

    if (!ALLOWED_TYPES.has(file.type)) {
      setUploadError("Please upload a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
      setUploadError("Image must be 10 MB or smaller.");
      return;
    }

    const requestId = ++uploadRequestRef.current;
    setUploading(true);
    void uploadWithTicket(file, undefined, requestId);
  };

  const handleSampleClick = async (
    sample: (typeof SAMPLE_PRODUCT_ASSETS)[number]
  ) => {
    if (!canInteract) return;
    setUploadError(null);
    const requestId = ++uploadRequestRef.current;
    setUploading(true);

    try {
      const response = await fetch(sample.url);
      if (!response.ok) {
        throw new Error("Could not load that sample product.");
      }
      const blob = await response.blob();
      const file = new File([blob], `${sample.id}.png`, {
        type: blob.type || "image/png",
      });
      if (!ALLOWED_TYPES.has(file.type)) {
        throw new Error("Please pick a JPG, PNG, or WebP image.");
      }
      if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
        throw new Error("Image must be 10 MB or smaller.");
      }
      if (requestId !== uploadRequestRef.current) return;
      await uploadWithTicket(file, sample.id, requestId);
    } catch (error) {
      if (requestId !== uploadRequestRef.current) return;
      setUploading(false);
      setUploadError(
        error instanceof Error
          ? error.message
          : "Could not load that sample product."
      );
    }
  };

  const toggleArmedAction = (action: EditMode) => {
    if (!canInteract || !canEditSelected) return;
    setUploadError(null);
    if (armedAction === action) {
      setArmedAction(null);
    } else {
      setArmedAction(action);
      setStagedUpload(undefined);
      setSelectedSampleId(undefined);
    }
    inputRef.current?.focus();
  };

  const handleSend = async (
    e?: React.FormEvent,
    overrideMode?: PromptAction
  ) => {
    e?.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isBusy || uploading) return;

    const modeToSend = overrideMode ?? activeMode;
    setSubmitting(true);
    setUploadError(null);
    const requestId =
      submitRequestIdRef.current ?? globalThis.crypto.randomUUID();
    submitRequestIdRef.current = requestId;
    try {
      await onSubmitPrompt(
        trimmed,
        modeToSend === "generate" && stagedUpload
          ? { publicId: stagedUpload.publicId, assetId: stagedUpload.assetId }
          : undefined,
        requestId,
        modeToSend
      );
      submitRequestIdRef.current = null;
      setPrompt("");
      setArmedAction(null);
      setStagedUpload(undefined);
      setSelectedSampleId(undefined);
      setUploadError(null);
    } catch (error) {
      setUploadError(
        error instanceof Error
          ? error.message
          : "Could not send your prompt. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <CornerFrame className="flex-1 min-w-0 h-full rounded-card border border-ink-border bg-cream shadow-card p-4 sm:p-5 flex flex-col">
      {/* Header badge */}
      <div className="flex items-center justify-between gap-2 mb-3 shrink-0">
        <Pill
          variant="subtle"
          icon={<Zap className="h-3.5 w-3.5 text-teal fill-teal" />}
          className="font-display font-semibold tracking-wider uppercase text-[11px]"
        >
          AI PRODUCT AD GENERATOR
        </Pill>
        {chat.productImageUrl && !isEmpty && (
          <div className="flex items-center gap-1.5 text-xs text-ink-muted">
            <span className="hidden sm:inline">Source:</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={chat.productImageUrl}
              alt="Uploaded product"
              className="h-6 w-6 rounded-sm object-cover border border-ink-border/50"
            />
          </div>
        )}
      </div>

      {/* Main scroll area: Empty State OR Conversation */}
      <div className="flex-1 overflow-y-auto min-h-0 pr-1 space-y-4">
        {isEmpty ? (
          <div className="min-h-full flex flex-col items-center justify-center text-center py-4 sm:py-6 px-2 max-w-lg mx-auto">
            <div className="h-12 w-12 rounded-inner bg-mint border border-ink-border/30 flex items-center justify-center mb-4">
              <Upload className="h-5 w-5 text-ink" />
            </div>

            <h1 className="font-display text-h2 font-bold text-ink mb-1.5">
              Start a new product ad
            </h1>
            <p className="text-sm text-ink-muted mb-5">
              Upload your product photo (JPG, PNG, or WebP up to 10 MB) and
              describe the campaign below.
            </p>

            {/* Product upload dropzone */}
            <button
              type="button"
              disabled={!canInteract}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!canInteract) return;
                handleFile(e.dataTransfer.files?.[0]);
              }}
              className="w-full rounded-inner border-2 border-dashed border-ink-border hover:border-ink-border-strong bg-cream-subtle/60 hover:bg-cream-subtle transition-colors p-4 flex flex-col items-center gap-2 cursor-pointer mb-4 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {uploading ? (
                <div className="flex items-center gap-3">
                  <Loader2 className="h-5 w-5 text-ink-muted animate-spin shrink-0" />
                  <div className="text-left">
                    <div className="text-sm font-semibold text-ink">
                      Uploading product photo...
                    </div>
                    <div className="text-xs text-ink-muted">
                      Saving privately to your folder
                    </div>
                  </div>
                </div>
              ) : activeProductPreview ? (
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeProductPreview}
                    alt="Selected product"
                    className="h-16 w-16 rounded-input object-cover border border-ink-border"
                  />
                  <div className="text-left">
                    <div className="text-sm font-semibold text-ink">
                      Product photo ready
                    </div>
                    <div className="text-xs text-ink-muted">
                      Click or drop to replace
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <ImagePlus className="h-6 w-6 text-ink-muted" />
                  <span className="text-sm font-medium text-ink">
                    Click to upload product photo or drag &amp; drop
                  </span>
                  <span className="text-xs text-ink-muted">
                    Or pick a sample product below
                  </span>
                </>
              )}
            </button>

            {/* Quick sample product picker */}
            <div className="w-full mb-5">
              <div className="text-[11px] font-medium uppercase tracking-wider text-ink-muted mb-2">
                Sample products
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {SAMPLE_PRODUCT_ASSETS.map((sample) => {
                  const selected = selectedSampleId === sample.id;
                  return (
                    <button
                      key={sample.id}
                      type="button"
                      disabled={!canInteract}
                      onClick={() => void handleSampleClick(sample)}
                      className={[
                        "rounded-input p-1 border transition-all cursor-pointer text-left bg-cream disabled:cursor-not-allowed disabled:opacity-60",
                        selected
                          ? "border-teal ring-2 ring-teal/50"
                          : "border-ink-border hover:border-ink-border-strong",
                      ].join(" ")}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={sample.url}
                        alt={sample.alt}
                        className="w-full aspect-square object-cover rounded-sm"
                      />
                      <div className="text-[11px] font-medium text-ink truncate mt-1 px-0.5">
                        {sample.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Starter prompts */}
            <div className="w-full">
              <div className="text-[11px] font-medium uppercase tracking-wider text-ink-muted mb-2">
                Try a prompt
              </div>
              <div className="flex flex-wrap justify-center gap-1.5">
                {STARTER_PROMPTS.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => {
                      setPrompt(starter);
                      inputRef.current?.focus();
                    }}
                    className="rounded-pill border border-ink-border bg-cream hover:bg-cream-subtle px-3 py-1.5 text-xs text-ink transition-colors cursor-pointer text-left"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          chat.messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div key={msg.id} className="space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <div
                    className={[
                      "h-7 w-7 rounded-pill border border-ink-border flex items-center justify-center shrink-0 mt-0.5 overflow-hidden",
                      isUser ? "bg-cream" : "bg-mint",
                    ].join(" ")}
                    aria-hidden="true"
                  >
                    {isUser ? (
                      msg.sender?.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={msg.sender.imageUrl}
                          alt={msg.sender.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <User className="h-3.5 w-3.5 text-ink" />
                      )
                    ) : (
                      <span className="flex items-center gap-0.5">
                        <span className="h-2 w-2 rounded-pill bg-teal" />
                        <span className="h-2 w-2 rounded-pill bg-ink" />
                      </span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 rounded-inner border border-ink-border bg-cream px-3.5 py-2.5">
                    {isUser && msg.sender && (
                      <div className="text-[11px] font-semibold text-ink-muted mb-1 truncate">
                        {msg.sender.name}
                      </div>
                    )}
                    {!isUser &&
                      jobActionLabel(msg.variationJobs?.[0]?.action) && (
                        <div className="mb-1.5">
                          <Pill variant="subtle" className="text-[10px] px-2 py-0.5 uppercase">
                            {jobActionLabel(msg.variationJobs?.[0]?.action)}
                          </Pill>
                        </div>
                      )}
                    {msg.attachmentUrl && (
                      <div className="mb-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={msg.attachmentUrl}
                          alt="Attached product"
                          className="h-14 w-14 rounded-input object-cover border border-ink-border/50"
                        />
                      </div>
                    )}
                    <p className="text-sm text-ink leading-relaxed">
                      {msg.content}
                    </p>
                    <div className="text-[11px] text-ink-muted text-right mt-1">
                      {msg.timestamp}
                    </div>
                  </div>
                </div>

                {msg.variationJobs && msg.variationJobs.length > 0 ? (
                  <div className="pl-0 sm:pl-9 grid grid-cols-2 gap-2.5">
                    {msg.variationJobs.map((v) => {
                      if (v.status === "done" && v.assetId && v.url) {
                        const isSelected = chat.selectedAssetId === v.assetId;
                        return (
                          <button
                            key={v.generationId}
                            type="button"
                            onClick={() => onSelectVariation(v.assetId!)}
                            aria-label={`Select ${v.alt}`}
                            className={[
                              "rounded-inner overflow-hidden aspect-square border-2 transition-all cursor-pointer bg-cream-subtle relative",
                              isSelected
                                ? "border-teal ring-2 ring-teal/40"
                                : "border-transparent hover:border-ink-border-strong",
                            ].join(" ")}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={v.url}
                              alt={v.alt}
                              className="h-full w-full object-cover"
                            />
                          </button>
                        );
                      }

                      if (v.status === "failed") {
                        return (
                          <div
                            key={v.generationId}
                            className="rounded-inner aspect-square border border-danger/50 bg-danger/5 p-2 flex flex-col items-center justify-center text-center gap-1.5"
                          >
                            <AlertTriangle className="h-4 w-4 text-danger shrink-0" />
                            <div className="text-[11px] font-semibold text-ink">
                              Failed
                            </div>
                            <p className="text-[10px] leading-snug text-ink-muted line-clamp-3">
                              {v.errorMessage ||
                                "Generation failed. Your credit was refunded."}
                            </p>
                            <button
                              type="button"
                              onClick={() => onRetryVariation(v.generationId)}
                              className="inline-flex items-center gap-1 rounded-pill border border-ink-border bg-cream px-2 py-0.5 text-[10px] font-semibold text-ink hover:bg-cream-subtle cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Retry
                            </button>
                          </div>
                        );
                      }

                      const isGenerating = v.status === "generating";
                      return (
                        <div
                          key={v.generationId}
                          className="rounded-inner aspect-square border border-ink-border bg-cream-subtle/80 p-2 flex flex-col items-center justify-center text-center gap-1.5"
                          aria-live="polite"
                        >
                          {isGenerating ? (
                            <Loader2 className="h-4 w-4 text-ink-muted animate-spin" />
                          ) : (
                            <Clock className="h-4 w-4 text-ink-muted animate-pulse" />
                          )}
                          <div className="text-[11px] font-semibold text-ink">
                            {isGenerating ? "Generating" : "Waiting"}
                          </div>
                          <p className="text-[10px] leading-snug text-ink-muted">
                            {jobTileStatusCopy(v.action, isGenerating)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                ) : msg.variations && msg.variations.length > 0 ? (
                  <div className="pl-0 sm:pl-9 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {msg.variations.map((v) => {
                      const isSelected = chat.selectedAssetId === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => onSelectVariation(v.id)}
                          aria-label={`Select ${v.alt}`}
                          className={[
                            "rounded-inner overflow-hidden aspect-square border-2 transition-all cursor-pointer bg-cream-subtle",
                            isSelected
                              ? "border-teal ring-2 ring-teal/40"
                              : "border-transparent hover:border-ink-border-strong",
                          ].join(" ")}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={v.url}
                            alt={v.alt}
                            className="h-full w-full object-cover"
                          />
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>

      {/* Composer */}
      <div className="pt-3 mt-3 border-t border-ink-border/20 shrink-0 space-y-2.5">
        {uploadError && (
          <p className="text-xs text-danger font-medium">{uploadError}</p>
        )}

        {stagedUpload && !isEmpty && (
          <div className="inline-flex items-center gap-2 rounded-pill border border-ink-border bg-cream-subtle px-2.5 py-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={stagedUpload.url}
              alt="Staged product"
              className="h-5 w-5 rounded-pill object-cover"
            />
            <span className="text-xs text-ink">Product attached</span>
            <button
              type="button"
              aria-label="Remove attached product"
              disabled={submitting}
              onClick={() => {
                setStagedUpload(undefined);
                setSelectedSampleId(undefined);
                setUploadError(null);
              }}
              className="text-ink-muted hover:text-ink cursor-pointer disabled:cursor-not-allowed"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {uploading && !isEmpty && (
          <div className="inline-flex items-center gap-2 rounded-pill border border-ink-border bg-cream-subtle px-2.5 py-1">
            <Loader2 className="h-3.5 w-3.5 text-ink-muted animate-spin" />
            <span className="text-xs text-ink">Uploading product photo...</span>
          </div>
        )}

        {billing && !billing.canGenerate && (
          <div className="rounded-inner border border-ink-border bg-cream-subtle px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink">
            <span>
              {billing.isOrgAdmin
                ? "Upgrade to the Team plan to generate ads in this workspace. Invites still work."
                : "This team needs the Team plan to generate ads. Ask a team admin to upgrade."}
            </span>
            {billing.canUpgrade && billing.upgradeTarget && (
              <UpgradeButton
                target={billing.upgradeTarget}
                label="Upgrade to Team"
                size="sm"
                variant="action"
              />
            )}
          </div>
        )}

        {billing && billing.canGenerate && billing.remaining <= 0 && (
          <div className="rounded-inner border border-ink-border bg-cream-subtle px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink">
            <span>
              Monthly generation limit reached ({billing.limit} / month).
            </span>
            {billing.canUpgrade && billing.upgradeTarget && (
              <UpgradeButton
                target={billing.upgradeTarget}
                label="Upgrade"
                size="sm"
                variant="action"
              />
            )}
          </div>
        )}

        <form
          onSubmit={(e) => void handleSend(e)}
          className="flex items-center gap-2 rounded-pill border border-ink-border-strong bg-cream px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-teal/35"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              handleFile(file);
            }}
          />
          <button
            type="button"
            disabled={!canInteract || activeMode !== "generate"}
            onClick={() => fileInputRef.current?.click()}
            aria-label="Attach product photo"
            className="h-8 w-8 rounded-pill flex items-center justify-center text-ink hover:bg-cream-subtle transition-colors cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Plus className="h-4 w-4" />
          </button>

          <input
            ref={inputRef}
            type="text"
            maxLength={500}
            value={prompt}
            onChange={(e) => {
              submitRequestIdRef.current = null;
              setPrompt(e.target.value);
            }}
            placeholder={
              activePill
                ? activePill.placeholder
                : isEmpty
                  ? "Describe your product ad..."
                  : "Describe your next campaign..."
            }
            className="flex-1 min-w-0 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
          />

          <button
            type="submit"
            disabled={
              !prompt.trim() ||
              isBusy ||
              uploading ||
              (billing ? !billing.canGenerate : false)
            }
            aria-label="Send prompt"
            className="h-8 w-8 rounded-pill flex items-center justify-center text-ink hover:bg-cream-subtle disabled:opacity-40 transition-colors cursor-pointer shrink-0"
          >
            <SendHorizontal className="h-4 w-4" />
          </button>
        </form>

        {/* Action Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="action"
            size="sm"
            leftIcon={<Sparkles className="h-3.5 w-3.5" />}
            disabled={
              isBusy ||
              uploading ||
              (billing ? !billing.canGenerate : false)
            }
            onClick={() => {
              setArmedAction(null);
              if (prompt.trim()) {
                void handleSend(undefined, "generate");
              } else {
                inputRef.current?.focus();
              }
            }}
            className="font-display font-semibold uppercase tracking-wide"
          >
            GENERATE
          </Button>
          {EDIT_PILLS.map((pill) => {
            const isArmed = activeMode === pill.action;
            return (
              <Button
                key={pill.action}
                variant="secondary"
                size="sm"
                leftIcon={pill.icon}
                aria-pressed={isArmed}
                disabled={
                  !canEditSelected ||
                  isBusy ||
                  uploading ||
                  (billing ? !billing.canGenerate : false)
                }
                onClick={() => toggleArmedAction(pill.action)}
                className={[
                  "font-display font-semibold uppercase tracking-wide",
                  isArmed ? "border-teal bg-mint ring-2 ring-teal/35" : "",
                ].join(" ")}
              >
                {pill.label}
              </Button>
            );
          })}
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Crop className="h-3.5 w-3.5" />}
            onClick={onRequestResize}
            className="font-display font-semibold uppercase tracking-wide"
          >
            RESIZE
          </Button>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={onNewChat}
            className="font-display font-semibold uppercase tracking-wide"
          >
            NEW CHAT
          </Button>
        </div>

        {!isEmpty && !canEditSelected && (
          <p className="text-[11px] text-ink-muted">
            Generate or select a real ad version to unlock Edit, Background, and Remove.
          </p>
        )}
      </div>
    </CornerFrame>
  );
}
