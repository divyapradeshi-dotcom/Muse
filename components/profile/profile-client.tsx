"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useClerk } from "@clerk/nextjs";
import {
  ArrowRight,
  Calendar,
  CreditCard,
  Layers,
  Link2,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Pencil,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  User,
  Zap,
} from "lucide-react";
import { UpgradeButton } from "@/components/billing/upgrade-button";
import { BrandKitCard } from "@/components/profile/brand-kit-card";
import {
  AmbientGlow,
  Barcode,
  Button,
  CornerFrame,
  Input,
  Pill,
  SideNav,
  TopNav,
} from "@/components/ui";
import { deleteAccountAction, deleteChatAction } from "@/lib/actions/studio";
import type { BrandKitSummary } from "@/lib/data/brand-kit";
import type { StudioChat } from "@/lib/data/studio";
import type { BillingSummary } from "@/lib/entitlements";

export interface ProfileUserDetails {
  id: string;
  fullName: string;
  email: string;
  imageUrl: string;
  memberSince: string;
  passwordEnabled: boolean;
  connectedAccounts: { id: string; provider: string; label: string }[];
}

export interface ProfileClientProps {
  user: ProfileUserDetails;
  billing: BillingSummary;
  resetDateLabel: string;
  workspaceName: string | null;
  initialChats: StudioChat[];
  initialBrandKit: BrandKitSummary;
}

const PROFILE_NAV_ITEMS = [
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

const SIDE_NAV_ITEMS = [
  {
    id: "profile",
    label: "Profile",
    icon: <User className="h-4 w-4" />,
  },
  {
    id: "billing",
    label: "Plan & Billing",
    icon: <CreditCard className="h-4 w-4" />,
  },
  {
    id: "settings",
    label: "Account Settings",
    icon: <SlidersHorizontal className="h-4 w-4" />,
  },
];

export function ProfileClient({
  user,
  billing,
  resetDateLabel,
  workspaceName,
  initialChats,
  initialBrandKit,
}: ProfileClientProps) {
  const clerk = useClerk();
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<"profile" | "billing" | "settings">(
    "profile"
  );
  const [chats, setChats] = useState<StudioChat[]>(initialChats);
  const [confirmChatId, setConfirmChatId] = useState<string | null>(null);
  const [deletingChatId, setDeletingChatId] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(
    null
  );

  const handleOpenClerkProfile = () => {
    clerk.openUserProfile();
  };

  const handleOpenClerkBilling = () => {
    if (billing.workspaceType === "team") {
      clerk.openOrganizationProfile();
    } else {
      clerk.openUserProfile();
    }
  };

  const handleSignOut = async () => {
    await clerk.signOut({ redirectUrl: "/sign-in" });
  };

  const handleDeleteChat = async (chatId: string) => {
    setDeletingChatId(chatId);
    setChatError(null);
    try {
      await deleteChatAction(chatId);
      setChats((prev) => prev.filter((c) => c.id !== chatId));
      setConfirmChatId(null);
      router.refresh();
    } catch (error) {
      setChatError(
        error instanceof Error ? error.message : "Could not delete chat."
      );
    } finally {
      setDeletingChatId(null);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteConfirmText !== "DELETE" || deletingAccount) return;
    setDeletingAccount(true);
    setDeleteAccountError(null);
    try {
      await deleteAccountAction({ confirmation: "DELETE" });
      await clerk.signOut({ redirectUrl: "/sign-in" });
    } catch (error) {
      setDeleteAccountError(
        error instanceof Error
          ? error.message
          : "Could not delete your account. Please try again."
      );
      setDeletingAccount(false);
    }
  };

  const showPlanUsage = activeTab === "profile" || activeTab === "billing";
  const showAccountAndDanger =
    activeTab === "profile" || activeTab === "settings";

  return (
    <div className="min-h-screen bg-cream px-4 sm:px-6 lg:px-10 py-4 sm:py-6 flex flex-col max-w-[1440px] mx-auto">
      <TopNav
        items={PROFILE_NAV_ITEMS}
        activeId="profile"
        billing={billing}
        onBillingUpdated={() => router.refresh()}
      />

      <div className="mt-6 lg:mt-8 grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6 lg:gap-10 items-start">
        {/* Left Rail */}
        <aside className="flex flex-col gap-5">
          <CornerFrame className="rounded-card p-1.5 bg-cream max-w-[220px] sm:max-w-[260px] mx-auto lg:max-w-none w-full">
            <div className="relative aspect-[4/5] w-full rounded-inner overflow-hidden border border-ink-border bg-cream-subtle">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={user.imageUrl || "/admuse-assets/samples/samples (2).png"}
                alt={`${user.fullName} creative profile`}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-ink/80 via-ink/35 to-transparent" />
              <div className="absolute inset-x-4 bottom-3.5 flex items-end justify-between gap-2">
                <div className="font-display text-xs font-semibold uppercase tracking-wider leading-tight text-cream">
                  <div>ADMUSE</div>
                  <div>CREATIVE</div>
                  <div>PROFILE</div>
                </div>
                <svg
                  width={26}
                  height={17}
                  viewBox="0 0 40 26"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <circle cx="5.5" cy="9" r="4.5" className="fill-cream" />
                  <path
                    d="M11 20C11 11.5 16.5 4 21.5 4C23.5 4 24.5 5.5 23.5 8.5L19.5 20C18.5 22.5 16 24 13.5 24C11.8 24 11 22.2 11 20Z"
                    className="fill-cream"
                  />
                  <path
                    d="M23.5 20C23.5 11.5 29 4 34 4C36 4 37 5.5 36 8.5L32 20C31 22.5 28.5 24 26 24C24.3 24 23.5 22.2 23.5 20Z"
                    className="fill-cream/85"
                  />
                </svg>
              </div>
            </div>
          </CornerFrame>

          <SideNav
            items={SIDE_NAV_ITEMS}
            activeId={activeTab}
            onSelect={(id) =>
              setActiveTab(id as "profile" | "billing" | "settings")
            }
          />

          <div className="pt-2">
            <Button
              variant="secondary"
              size="md"
              leftIcon={<LogOut className="h-4 w-4" />}
              onClick={handleSignOut}
              className="w-full justify-start px-4"
            >
              Sign Out
            </Button>
          </div>

          <div className="hidden lg:flex items-center justify-start pt-2">
            <Barcode orientation="horizontal" className="h-5" />
          </div>
        </aside>

        {/* Main Content */}
        <main className="relative min-w-0">
          <AmbientGlow className="-top-6 right-12 hidden sm:block" />

          <CornerFrame className="rounded-card p-1 sm:p-2">
            <div className="relative space-y-5">
              {/* Header */}
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl sm:text-h1 font-bold tracking-tight text-ink">
                    My Profile
                  </h1>
                  <p className="mt-1 text-sm text-ink-muted">
                    Manage your account and subscription
                    {workspaceName ? ` · ${workspaceName}` : ""}
                  </p>
                </div>
                <div className="hidden sm:block pt-1">
                  <Barcode orientation="vertical" className="h-20" />
                </div>
              </div>

              {/* Identity Card */}
              <div className="rounded-card border border-ink-border bg-cream/90 px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-card">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="relative shrink-0">
                    <div className="h-16 w-16 rounded-inner overflow-hidden border border-ink-border bg-cream-subtle">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={
                          user.imageUrl ||
                          "/admuse-assets/samples/samples (2).png"
                        }
                        alt={user.fullName}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenClerkProfile}
                      aria-label="Edit profile photo in Clerk"
                      className="absolute -bottom-1.5 -right-1.5 h-7 w-7 rounded-pill border border-ink-border bg-cream flex items-center justify-center text-ink hover:bg-cream-subtle transition-colors cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="min-w-0 space-y-0.5">
                    <h2 className="font-display text-xl sm:text-h2 font-bold text-ink truncate">
                      {user.fullName}
                    </h2>
                    <p className="text-sm text-ink-muted truncate">
                      {user.email}
                    </p>
                    <p className="flex items-center gap-1.5 text-xs text-ink-muted pt-0.5">
                      <Calendar className="h-3.5 w-3.5 shrink-0" />
                      <span>Member since {user.memberSince}</span>
                    </p>
                  </div>
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Pencil className="h-3.5 w-3.5" />}
                  onClick={handleOpenClerkProfile}
                  className="self-start sm:self-center shrink-0"
                >
                  Edit Profile
                </Button>
              </div>

              {/* Plan & Usage */}
              {showPlanUsage && (
                <>
                  {/* Plan Card */}
                  <div className="rounded-card border border-ink-border bg-cream px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-card">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-8">
                      <div>
                        <Pill
                          variant={
                            billing.planKey === "pro" ||
                            billing.planKey === "team"
                              ? "mint"
                              : "subtle"
                          }
                          icon={<Zap className="h-3.5 w-3.5 text-teal fill-teal" />}
                          className="font-semibold tracking-wider uppercase"
                        >
                          {billing.planLabel}
                        </Pill>
                        <p className="mt-1.5 text-xs text-ink-muted">
                          {billing.workspaceType === "team"
                            ? "Your team plan"
                            : "Your current plan"}
                        </p>
                      </div>

                      <div className="hidden sm:block h-10 w-px bg-ink-border/30" />

                      <div className="flex items-center gap-3">
                        <Calendar className="h-5 w-5 text-ink shrink-0" />
                        <div>
                          <p className="text-xs text-ink-muted">
                            Monthly usage resets
                          </p>
                          <p className="font-display text-sm font-bold text-ink">
                            {resetDateLabel}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {billing.canUpgrade && billing.upgradeTarget ? (
                        <UpgradeButton
                          target={billing.upgradeTarget}
                          label="Manage Plan"
                          variant="action"
                          size="md"
                          showArrow
                          onComplete={() => router.refresh()}
                        />
                      ) : (
                        <Button
                          variant="action"
                          size="md"
                          rightIcon={<ArrowRight className="h-4 w-4" />}
                          onClick={handleOpenClerkBilling}
                        >
                          Manage Plan
                        </Button>
                      )}
                      <Link
                        href="/pricing"
                        className="text-xs font-medium text-ink-muted hover:text-ink underline underline-offset-4 px-2 py-1"
                      >
                        View plans
                      </Link>
                    </div>
                  </div>

                  {/* Usage Card */}
                  <div className="rounded-card border border-ink-border bg-cream px-4 sm:px-5 py-4 grid grid-cols-1 sm:grid-cols-3 gap-4 items-center shadow-card">
                    <div>
                      <h3 className="font-display text-h3 font-bold text-ink">
                        Usage
                      </h3>
                      <p className="text-xs text-ink-muted mt-0.5">
                        Your monthly generation usage
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <Layers className="h-5 w-5 text-ink shrink-0" />
                      <div>
                        <p className="font-display text-2xl font-bold text-ink leading-none">
                          {billing.used}
                        </p>
                        <p className="text-xs text-ink-muted mt-1">
                          Generations used
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <Zap className="h-5 w-5 text-teal shrink-0" />
                      <div>
                        <p className="font-display text-2xl font-bold text-ink leading-none">
                          {billing.canGenerate ? billing.remaining : 0}
                          <span className="text-sm font-normal text-ink-muted">
                            {" "}
                            / {billing.limit}
                          </span>
                        </p>
                        <p className="text-xs text-ink-muted mt-1">
                          Remaining generations
                        </p>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Account Section */}
              {showAccountAndDanger && (
                <>
                  <BrandKitCard
                    initialBrandKit={initialBrandKit}
                    workspaceLabel={
                      workspaceName
                        ? `${workspaceName} team`
                        : "your Personal workspace"
                    }
                    onSaved={() => router.refresh()}
                  />

                  <section aria-labelledby="account-heading" className="pt-2">
                    <h2
                      id="account-heading"
                      className="font-display text-xl sm:text-h2 font-bold text-ink mb-3"
                    >
                      Account
                    </h2>
                    <div className="rounded-card border border-ink-border bg-cream divide-y divide-ink-border/20 shadow-card">
                      <div className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-3 text-sm font-medium text-ink sm:w-52 shrink-0">
                          <Mail className="h-4 w-4 text-ink-muted shrink-0" />
                          <span>Email</span>
                        </div>
                        <div className="text-sm text-ink truncate flex-1">
                          {user.email}
                        </div>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={handleOpenClerkProfile}
                          className="self-start sm:self-center"
                        >
                          Manage
                        </Button>
                      </div>

                      <div className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-3 text-sm font-medium text-ink sm:w-52 shrink-0">
                          <Lock className="h-4 w-4 text-ink-muted shrink-0" />
                          <span>Password</span>
                        </div>
                        <div className="text-sm text-ink tracking-widest flex-1">
                          {user.passwordEnabled ? "••••••••" : "Not set"}
                        </div>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={handleOpenClerkProfile}
                          className="self-start sm:self-center"
                        >
                          Change
                        </Button>
                      </div>

                      <div className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-3 text-sm font-medium text-ink sm:w-52 shrink-0">
                          <Link2 className="h-4 w-4 text-ink-muted shrink-0" />
                          <span>Connected accounts</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 flex-1">
                          {user.connectedAccounts.length > 0 ? (
                            user.connectedAccounts.map((acc) => (
                              <Pill key={acc.id} variant="outline">
                                {acc.label}
                              </Pill>
                            ))
                          ) : (
                            <span className="text-xs text-ink-muted">
                              No connected accounts
                            </span>
                          )}
                        </div>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={handleOpenClerkProfile}
                          className="self-start sm:self-center"
                        >
                          Manage
                        </Button>
                      </div>
                    </div>
                  </section>

                  {/* Workspace Chats (quick delete) */}
                  <section aria-labelledby="chats-heading" className="pt-2">
                    <div className="flex items-center justify-between mb-3">
                      <h2
                        id="chats-heading"
                        className="font-display text-xl sm:text-h2 font-bold text-ink"
                      >
                        {billing.workspaceType === "team"
                          ? "Team Chats"
                          : "Personal Chats"}
                      </h2>
                      <Link
                        href="/"
                        className="text-xs font-medium text-ink-muted hover:text-ink underline underline-offset-4"
                      >
                        Open Studio
                      </Link>
                    </div>
                    {chatError && (
                      <p className="mb-2 text-xs text-danger">{chatError}</p>
                    )}
                    <div className="rounded-card border border-ink-border bg-cream divide-y divide-ink-border/20 shadow-card">
                      {chats.length === 0 ? (
                        <div className="px-5 py-6 text-sm text-ink-muted text-center">
                          No chats in this workspace yet.
                        </div>
                      ) : (
                        chats.slice(0, 6).map((chat) => (
                          <div
                            key={chat.id}
                            className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <MessageSquare className="h-4 w-4 text-ink-muted shrink-0" />
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-ink truncate">
                                  {chat.title}
                                </p>
                                <p className="text-xs text-ink-muted">
                                  Updated {chat.updatedAt}
                                </p>
                              </div>
                            </div>

                            {confirmChatId === chat.id ? (
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  disabled={deletingChatId === chat.id}
                                  onClick={() => handleDeleteChat(chat.id)}
                                  className="px-3 py-1 rounded-pill bg-danger text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                                >
                                  {deletingChatId === chat.id
                                    ? "Deleting..."
                                    : "Confirm"}
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingChatId === chat.id}
                                  onClick={() => setConfirmChatId(null)}
                                  className="px-3 py-1 rounded-pill border border-ink-border text-xs font-medium text-ink hover:bg-cream-subtle cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <Button
                                variant="secondary"
                                size="sm"
                                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                                onClick={() => setConfirmChatId(chat.id)}
                                className="text-danger border-danger/40 hover:bg-danger/5 shrink-0"
                              >
                                Delete
                              </Button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </section>

                  {/* Danger Zone: Delete Account */}
                  <section aria-labelledby="danger-heading" className="pt-2">
                    <div className="rounded-card border border-danger/45 bg-cream p-4 sm:p-5 space-y-3 shadow-card">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h2
                            id="danger-heading"
                            className="font-display text-h3 font-bold text-danger"
                          >
                            Delete Account
                          </h2>
                          <p className="mt-1 text-xs text-ink-muted max-w-2xl leading-relaxed">
                            Permanently removes your Personal images, personal
                            chats, and Clerk account. Chats you wrote in a team
                            stay with the team. You cannot delete your account
                            if you are the only admin of a team.
                          </p>
                        </div>

                        {!deleteOpen && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteOpen(true);
                              setDeleteAccountError(null);
                            }}
                            className="self-start sm:self-center shrink-0 inline-flex items-center gap-2 rounded-pill border border-danger px-4 h-9 text-xs font-semibold text-danger hover:bg-danger hover:text-white transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete Account
                          </button>
                        )}
                      </div>

                      {deleteOpen && (
                        <form
                          onSubmit={handleDeleteAccount}
                          className="pt-3 border-t border-danger/20 space-y-3"
                        >
                          <p className="text-xs font-medium text-ink">
                            Type <code className="font-mono font-bold">DELETE</code>{" "}
                            to confirm permanent account deletion:
                          </p>
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                            <div className="sm:w-56">
                              <Input
                                value={deleteConfirmText}
                                onChange={(e) =>
                                  setDeleteConfirmText(e.target.value)
                                }
                                placeholder="Type DELETE"
                                aria-label="Type DELETE to confirm"
                                disabled={deletingAccount}
                              />
                            </div>
                            <button
                              type="submit"
                              disabled={
                                deleteConfirmText !== "DELETE" || deletingAccount
                              }
                              className="inline-flex items-center justify-center gap-2 rounded-pill bg-danger text-white px-5 h-10 text-xs font-semibold hover:opacity-90 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                            >
                              {deletingAccount
                                ? "Deleting account..."
                                : "Permanently Delete Account"}
                            </button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="md"
                              disabled={deletingAccount}
                              onClick={() => {
                                setDeleteOpen(false);
                                setDeleteConfirmText("");
                                setDeleteAccountError(null);
                              }}
                            >
                              Cancel
                            </Button>
                          </div>
                          {deleteAccountError && (
                            <p
                              role="alert"
                              className="text-xs font-medium text-danger"
                            >
                              {deleteAccountError}
                            </p>
                          )}
                        </form>
                      )}
                    </div>
                  </section>
                </>
              )}
            </div>
          </CornerFrame>
        </main>
      </div>
    </div>
  );
}
