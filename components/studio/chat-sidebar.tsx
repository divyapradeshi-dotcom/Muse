"use client";

import React, { useState } from "react";
import { OrganizationSwitcher, UserButton } from "@clerk/nextjs";
import { MoreHorizontal, Plus, Trash2, User, X } from "lucide-react";
import { Barcode, Button, CornerFrame } from "@/components/ui";
import { useHasMounted } from "@/components/use-has-mounted";
import type { JobStatus, StudioChat } from "@/lib/data/studio";

export interface ChatSidebarProps {
  chats: StudioChat[];
  activeChatId: string;
  onSelectChat: (chatId: string) => void;
  onNewChat: () => void;
  onDeleteChat: (chatId: string) => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const statusDotClass: Record<JobStatus, string | null> = {
  waiting: "bg-ink-muted",
  generating: "bg-teal animate-pulse",
  done: null,
  failed: "bg-danger",
};

function SidebarContent({
  chats,
  activeChatId,
  onSelectChat,
  onNewChat,
  onDeleteChat,
  onCloseMobile,
}: Omit<ChatSidebarProps, "mobileOpen">) {
  const [menuChatId, setMenuChatId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const hasMounted = useHasMounted();

  return (
    <CornerFrame className="h-full rounded-card border border-ink-border bg-cream shadow-card p-3.5 flex flex-col">
      <div className="flex items-center justify-between gap-2 mb-4">
        <Button
          variant="ghost"
          size="md"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => {
            onNewChat();
            onCloseMobile?.();
          }}
          className="w-full justify-center font-display font-semibold uppercase tracking-wide text-xs"
        >
          NEW CHAT
        </Button>
        {onCloseMobile && (
          <Button
            variant="circle"
            size="sm"
            onClick={onCloseMobile}
            aria-label="Close chats sidebar"
            className="lg:hidden shrink-0"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      <div className="px-1.5 mb-2 flex items-center justify-between">
        <span className="text-xs font-medium tracking-wider uppercase text-ink-muted">
          RECENT
        </span>
      </div>

      <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5 min-h-0">
        {chats.map((chat) => {
          const isActive = chat.id === activeChatId;
          const dotClass = statusDotClass[chat.status];
          const isMenuOpen = menuChatId === chat.id;

          return (
            <div key={chat.id} className="relative">
              <div
                role="button"
                tabIndex={0}
                onClick={() => {
                  onSelectChat(chat.id);
                  setMenuChatId(null);
                  onCloseMobile?.();
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectChat(chat.id);
                    setMenuChatId(null);
                    onCloseMobile?.();
                  }
                }}
                className={[
                  "group flex items-center gap-3 rounded-inner px-2.5 py-2 transition-colors cursor-pointer",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                  isActive
                    ? "bg-mint text-ink"
                    : "hover:bg-cream-subtle text-ink",
                ].join(" ")}
              >
                <div className="relative h-10 w-10 rounded-input overflow-hidden border border-ink-border/40 bg-cream-subtle shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={chat.thumbnailUrl}
                    alt={chat.title}
                    className="h-full w-full object-cover"
                  />
                  {dotClass && (
                    <span
                      className={`absolute bottom-1 right-1 h-2 w-2 rounded-pill ring-2 ring-cream ${dotClass}`}
                      title={`Status: ${chat.status}`}
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-ink truncate">
                    {chat.title}
                  </div>
                  <div className="text-[11px] text-ink-muted truncate">
                    {chat.updatedAt}
                  </div>
                </div>

                <button
                  type="button"
                  aria-label={`Options for ${chat.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setConfirmDeleteId(null);
                    setMenuChatId(isMenuOpen ? null : chat.id);
                  }}
                  className="p-1 rounded-sm text-ink-muted hover:text-ink hover:bg-cream/60 transition-colors cursor-pointer"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              </div>

              {isMenuOpen && (
                <div className="absolute right-2 top-11 z-20 rounded-input border border-ink-border bg-cream shadow-card p-1.5 min-w-36">
                  {confirmDeleteId === chat.id ? (
                    <div className="space-y-1.5 p-1">
                      <p className="text-[11px] font-medium text-ink">
                        Delete this chat and its images?
                      </p>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMenuChatId(null);
                            setConfirmDeleteId(null);
                            onDeleteChat(chat.id);
                          }}
                          className="flex-1 px-2 py-1 text-[11px] font-semibold rounded-sm bg-danger text-white hover:opacity-90 cursor-pointer"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(null);
                            setMenuChatId(null);
                          }}
                          className="flex-1 px-2 py-1 text-[11px] font-medium rounded-sm border border-ink-border text-ink hover:bg-cream-subtle cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteId(chat.id);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-danger hover:bg-cream-subtle rounded-sm cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete chat
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="pt-3 mt-3 border-t border-ink-border/20 space-y-2.5">
        <div className="rounded-inner border border-ink-border/30 bg-cream-subtle/60 px-2.5 py-2 space-y-2">
          {hasMounted ? (
            <>
              <OrganizationSwitcher
                hidePersonal={false}
                afterCreateOrganizationUrl="/"
                afterSelectOrganizationUrl="/"
                afterLeaveOrganizationUrl="/"
                afterSelectPersonalUrl="/"
                appearance={{
                  elements: {
                    rootBox: "w-full",
                    organizationSwitcherTrigger:
                      "w-full justify-between px-0 py-0.5 text-ink hover:bg-transparent focus:shadow-none",
                    organizationPreviewMainIdentifier:
                      "text-xs font-semibold text-ink truncate",
                    organizationPreviewSecondaryIdentifier:
                      "text-[11px] text-ink-muted truncate",
                    organizationSwitcherTriggerIcon: "text-ink-muted h-3.5 w-3.5",
                    organizationPreviewAvatarBox:
                      "h-6 w-6 rounded-sm border border-ink-border/60",
                  },
                }}
              />
              <div className="border-t border-ink-border/15 pt-2 flex items-center">
                <UserButton
                  showName
                  appearance={{
                    elements: {
                      rootBox: "w-full",
                      userButtonTrigger:
                        "w-full justify-between focus:shadow-none",
                      userButtonBox:
                        "flex-row-reverse justify-between w-full gap-2.5",
                      userButtonOuterIdentifier:
                        "text-xs font-semibold text-ink truncate",
                      avatarBox: "h-7 w-7 border border-ink-border",
                    },
                  }}
                >
                  <UserButton.MenuItems>
                    <UserButton.Link
                      label="My Profile"
                      labelIcon={<User className="h-3.5 w-3.5" />}
                      href="/profile"
                    />
                  </UserButton.MenuItems>
                </UserButton>
              </div>
            </>
          ) : (
            <div
              aria-hidden="true"
              className="h-12 w-full rounded-inner bg-cream-subtle/60"
            />
          )}
        </div>
        <div className="flex items-center justify-center">
          <Barcode orientation="horizontal" className="h-5" />
        </div>
      </div>
    </CornerFrame>
  );
}

/**
 * Left studio sidebar with New Chat CTA, recent chat list, and decorative barcode.
 */
export function ChatSidebar({
  mobileOpen = false,
  onCloseMobile,
  ...props
}: ChatSidebarProps) {
  return (
    <>
      {/* Desktop rail */}
      <aside className="hidden lg:block w-[220px] xl:w-[260px] shrink-0 h-full">
        <SidebarContent {...props} />
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Recent chats"
        >
          <div
            className="fixed inset-0 bg-ink/30 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 w-[85vw] max-w-[300px] h-full p-3 bg-cream-subtle">
            <SidebarContent {...props} onCloseMobile={onCloseMobile} />
          </div>
        </div>
      )}
    </>
  );
}
