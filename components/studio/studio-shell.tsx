"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Eye,
  MessageSquare,
  PanelLeft,
  Sparkles,
  Tag,
  User,
} from "lucide-react";
import { TopNav } from "@/components/ui";
import type { BrandKitSummary } from "@/lib/data/brand-kit";
import { createDbStudioRepository } from "@/lib/data/db-repository";
import {
  type AspectRatio,
  type PromptAction,
  type StudioChat,
  type StudioMessageStatus,
  type StudioRepository,
} from "@/lib/data/studio";
import type { BillingSummary } from "@/lib/entitlements";
import type { HeadlineStyle } from "@/lib/headline-styles";
import type { UploadReference } from "@/lib/uploads";
import { ChatPanel } from "./chat-panel";
import { ChatSidebar } from "./chat-sidebar";
import { PreviewPanel } from "./preview-panel";

export interface StudioShellProps {
  repository?: StudioRepository;
  initialChats?: StudioChat[];
  initialCredits?: number;
  initialBilling?: BillingSummary;
  initialBrandKit?: BrandKitSummary;
}

const TOP_NAV_ITEMS = [
  {
    id: "studio",
    label: "STUDIO",
    href: "/",
    icon: <Sparkles className="h-3.5 w-3.5" />,
  },
  {
    id: "pricing",
    label: "PRICING",
    href: "/pricing",
    icon: <Tag className="h-3.5 w-3.5" />,
  },
  {
    id: "profile",
    label: "PROFILE",
    href: "/profile",
    icon: <User className="h-3.5 w-3.5" />,
  },
];

/**
 * Responsive AdMuse Studio shell: 3-column layout on desktop (1440px)
 * and drawer + Chat/Preview switcher on phone (390px).
 */
export function StudioShell({
  repository,
  initialChats,
  initialCredits,
  initialBilling,
  initialBrandKit,
}: StudioShellProps) {
  const repo = useMemo(
    () => repository ?? createDbStudioRepository(),
    [repository]
  );

  const [chats, setChats] = useState<StudioChat[]>(() => initialChats ?? []);
  const [activeChatId, setActiveChatId] = useState<string>(
    () => initialChats?.[0]?.id ?? ""
  );
  const [credits, setCredits] = useState<number>(
    () => initialBilling?.remaining ?? initialCredits ?? 10
  );
  const [billing, setBilling] = useState<BillingSummary | null>(
    () => initialBilling ?? null
  );
  const [hasLoaded, setHasLoaded] = useState<boolean>(
    () => initialChats !== undefined
  );
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<"chat" | "preview">("chat");
  const [resizeOpen, setResizeOpen] = useState(false);
  const [headlineOpen, setHeadlineOpen] = useState(false);

  useEffect(() => {
    if (initialChats !== undefined && !repository) {
      return;
    }

    let cancelled = false;
    async function load() {
      const [loadedChats, loadedCredits, loadedBilling] = await Promise.all([
        repo.listChats(),
        repo.getCredits(),
        repo.getBillingSummary ? repo.getBillingSummary() : Promise.resolve(null),
      ]);
      if (cancelled) return;
      setChats(loadedChats);
      setCredits(loadedBilling?.remaining ?? loadedCredits);
      if (loadedBilling) setBilling(loadedBilling);
      setHasLoaded(true);
      if (loadedChats.length > 0) {
        setActiveChatId((prev) => prev || loadedChats[0].id);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [repo, initialChats, repository]);

  const activeChat =
    chats.find((c) => c.id === activeChatId) || chats[0] || null;

  const refreshAll = useCallback(
    async (selectId?: string) => {
      const [loadedChats, loadedCredits, loadedBilling] = await Promise.all([
        repo.listChats(),
        repo.getCredits(),
        repo.getBillingSummary ? repo.getBillingSummary() : Promise.resolve(null),
      ]);
      setChats(loadedChats);
      setCredits(loadedBilling?.remaining ?? loadedCredits);
      if (loadedBilling) setBilling(loadedBilling);
      if (selectId) setActiveChatId(selectId);
    },
    [repo]
  );

  const liveMessageKey = useMemo(() => {
    const ids: string[] = [];
    for (const chat of chats) {
      for (const message of chat.messages) {
        if (
          message.variationJobs?.some(
            (variation) =>
              variation.status === "waiting" ||
              variation.status === "generating"
          )
        ) {
          ids.push(message.id);
        }
      }
    }
    return ids.join(",");
  }, [chats]);

  useEffect(() => {
    if (!hasLoaded || !liveMessageKey) return;
    const messageIds = liveMessageKey.split(",").filter(Boolean);
    let cancelled = false;
    let inFlight = false;
    let lastTerminalKey = "";

    async function poll() {
      if (cancelled || inFlight) return;
      inFlight = true;
      try {
        const results = await Promise.all(
          messageIds.map(async (messageId) => {
            try {
              const response = await fetch(
                `/api/messages/${encodeURIComponent(messageId)}/status`,
                { cache: "no-store" }
              );
              if (!response.ok) return null;
              return (await response.json()) as StudioMessageStatus;
            } catch {
              return null;
            }
          })
        );
        if (cancelled) return;

        const byMessage = new Map<string, StudioMessageStatus>();
        for (const result of results) {
          if (result) byMessage.set(result.messageId, result);
        }
        if (byMessage.size === 0) return;

        setChats((prev) =>
          prev.map((chat) => {
            let changed = false;
            let chatStatus: StudioMessageStatus | undefined;
            const messages = chat.messages.map((message) => {
              const status = byMessage.get(message.id);
              if (!status) return message;
              if (status.chatId === chat.id) chatStatus = status;
              const previous = message.variationJobs;
              const same =
                previous !== undefined &&
                JSON.stringify(previous) === JSON.stringify(status.variations);
              if (same) return message;
              changed = true;
              return { ...message, variationJobs: status.variations };
            });
            if (!changed) return chat;
            return {
              ...chat,
              messages,
              ...(chatStatus
                ? {
                    status: chatStatus.status,
                    errorMessage: chatStatus.errorMessage,
                  }
                : {}),
            };
          })
        );

        const hasFinished = results.some(
          (result) =>
            result &&
            (!result.hasLive ||
              result.variations.some(
                (variation) =>
                  variation.status === "done" || variation.status === "failed"
              ))
        );
        const terminalKey = results
          .filter((result): result is StudioMessageStatus => result !== null)
          .map(
            (result) =>
              `${result.messageId}:${result.variations
                .map((variation) => variation.status)
                .join(",")}`
          )
          .join("|");
        if (hasFinished && terminalKey !== lastTerminalKey) {
          lastTerminalKey = terminalKey;
          await refreshAll();
        }
      } finally {
        inFlight = false;
      }
    }

    void poll();
    const interval = setInterval(() => {
      void poll();
    }, 2000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [liveMessageKey, hasLoaded, refreshAll]);

  const handleNewChat = async () => {
    const created = await repo.createChat();
    await refreshAll(created.id);
    setResizeOpen(false);
    setHeadlineOpen(false);
    setMobileTab("chat");
  };

  const handleDeleteChat = async (chatId: string) => {
    await repo.deleteChat(chatId);
    const remaining = await repo.listChats();
    if (remaining.length === 0) {
      const created = await repo.createChat();
      await refreshAll(created.id);
    } else {
      setChats(remaining);
      if (activeChatId === chatId) {
        setActiveChatId(remaining[0].id);
      }
    }
  };

  const handleSubmitPrompt = async (
    prompt: string,
    upload?: UploadReference,
    requestId?: string,
    mode?: PromptAction
  ) => {
    if (!activeChat) return;
    await repo.sendPrompt({
      chatId: activeChat.id,
      prompt,
      upload,
      requestId,
      mode,
    });
    await refreshAll();
  };

  const handleSelectVariation = async (assetId: string) => {
    if (!activeChat) return;
    await repo.selectVariation(activeChat.id, assetId);
    await refreshAll();
  };

  const handleChangeAspectRatio = async (ratio: AspectRatio) => {
    if (!activeChat) return;
    await repo.updateAspectRatio(activeChat.id, ratio);
    await refreshAll();
  };

  const handleChangeHeadline = async (
    headline: string,
    headlineStyle?: HeadlineStyle
  ) => {
    if (!activeChat) return;
    await repo.updateHeadline(activeChat.id, headline, headlineStyle);
    await refreshAll();
  };

  const handleChangeAdCopy = async (input: {
    headline: string;
    subheadline: string;
    ctaText: string;
    headlineStyle?: HeadlineStyle;
    showBrandLogo: boolean;
  }) => {
    if (!activeChat) return;
    await repo.updateAdCopy(activeChat.id, input);
    await refreshAll();
  };

  const handleRetry = async (generationId?: string) => {
    if (!activeChat) return;
    if (generationId) {
      await repo.retryVariation(activeChat.id, generationId);
    } else {
      await repo.retryGeneration(activeChat.id);
    }
    await refreshAll();
  };

  return (
    <div className="h-dvh lg:h-screen flex flex-col bg-cream px-3 py-3 sm:px-5 sm:py-4 gap-3 sm:gap-4 max-w-[1440px] 2xl:max-w-[1680px] w-full mx-auto overflow-hidden">
      <TopNav
        items={TOP_NAV_ITEMS}
        activeId="studio"
        credits={credits}
        billing={billing ?? undefined}
        onBillingUpdated={() => {
          void refreshAll();
        }}
        className="shrink-0"
      />

      {/* Mobile navigation bar (< lg) */}
      <div className="flex lg:hidden items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="inline-flex items-center gap-2 rounded-pill border border-ink-border bg-cream px-3 py-1.5 text-xs font-medium text-ink hover:bg-cream-subtle cursor-pointer min-w-0"
        >
          <PanelLeft className="h-4 w-4 shrink-0" />
          <span className="truncate max-w-[140px]">
            {activeChat?.title || "Chats"}
          </span>
        </button>

        <div className="inline-flex rounded-pill border border-ink-border bg-cream-subtle p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileTab("chat")}
            className={[
              "inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
              mobileTab === "chat"
                ? "bg-ink text-cream"
                : "text-ink-muted hover:text-ink",
            ].join(" ")}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Chat
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("preview")}
            className={[
              "inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
              mobileTab === "preview"
                ? "bg-ink text-cream"
                : "text-ink-muted hover:text-ink",
            ].join(" ")}
          >
            <Eye className="h-3.5 w-3.5" />
            Preview
          </button>
        </div>
      </div>

      {/* Main 3-column studio workspace */}
      {activeChat ? (
        <main className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3 sm:gap-4">
          <ChatSidebar
            chats={chats}
            activeChatId={activeChat.id}
            onSelectChat={(id) => {
              setActiveChatId(id);
              setResizeOpen(false);
              setHeadlineOpen(false);
            }}
            onNewChat={handleNewChat}
            onDeleteChat={handleDeleteChat}
            mobileOpen={mobileDrawerOpen}
            onCloseMobile={() => setMobileDrawerOpen(false)}
          />

          <div
            className={[
              "flex-1 min-w-0 min-h-0 lg:flex",
              mobileTab === "chat" ? "flex flex-col" : "hidden",
            ].join(" ")}
          >
            <ChatPanel
              key={activeChat.id}
              chat={activeChat}
              billing={billing ?? undefined}
              onSubmitPrompt={handleSubmitPrompt}
              onSelectVariation={handleSelectVariation}
              onRetryVariation={(generationId) => {
                void handleRetry(generationId);
              }}
              onNewChat={handleNewChat}
              onRequestResize={() => {
                setResizeOpen((prev) => !prev);
                setMobileTab("preview");
              }}
            />
          </div>

          <div
            className={[
              "flex-1 lg:flex-none min-h-0 lg:flex",
              mobileTab === "preview" ? "flex flex-col" : "hidden",
            ].join(" ")}
          >
            <PreviewPanel
              chat={activeChat}
              billing={billing ?? undefined}
              brandKit={initialBrandKit}
              resizeOpen={resizeOpen}
              headlineOpen={headlineOpen}
              onToggleResize={() => setResizeOpen((prev) => !prev)}
              onToggleHeadline={() => setHeadlineOpen((prev) => !prev)}
              onSelectVariation={handleSelectVariation}
              onChangeAspectRatio={handleChangeAspectRatio}
              onChangeHeadline={handleChangeHeadline}
              onChangeAdCopy={handleChangeAdCopy}
              onRetry={() => {
                void handleRetry();
              }}
            />
          </div>
        </main>
      ) : hasLoaded ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center px-4">
          <p className="text-sm text-ink-muted">
            No campaigns yet. Start a new chat to create your first product ad.
          </p>
          <button
            type="button"
            onClick={handleNewChat}
            className="inline-flex items-center gap-2 rounded-pill bg-yellow px-4 py-2 text-xs font-semibold text-ink border border-ink hover:opacity-90 cursor-pointer"
          >
            New Campaign
          </button>
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center text-sm text-ink-muted">
          Loading studio…
        </div>
      )}
    </div>
  );
}
