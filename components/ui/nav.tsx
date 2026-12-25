"use client";

import React from "react";
import Link from "next/link";
import { Show, UserButton } from "@clerk/nextjs";
import { Bell, User, Zap } from "lucide-react";
import { UpgradeButton } from "@/components/billing/upgrade-button";
import { useHasMounted } from "@/components/use-has-mounted";
import type { BillingSummary } from "@/lib/entitlements";
import { BrandLogo } from "./brand-logo";
import { Button } from "./button";
import { Pill } from "./pill";

export interface TopNavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  href?: string;
}

export interface TopNavProps {
  items: TopNavItem[];
  activeId: string;
  onSelect?: (id: string) => void;
  credits?: number;
  billing?: BillingSummary;
  onBillingUpdated?: () => void;
  avatarSrc?: string;
  avatarAlt?: string;
  className?: string;
}

/**
 * Floating pill top navigation bar with logo, active route pills, plan + credits badge, upgrade CTA, bell, and Clerk UserButton.
 */
export function TopNav({
  items,
  activeId,
  onSelect,
  credits,
  billing,
  onBillingUpdated,
  className = "",
}: TopNavProps) {
  const hasMounted = useHasMounted();

  return (
    <header
      className={[
        "rounded-card md:rounded-pill border border-ink-border bg-cream shadow-nav px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-3",
        className,
      ].join(" ")}
    >
      <Link href="/" className="shrink-0">
        <BrandLogo size="sm" />
      </Link>

      <nav className="flex items-center gap-1.5 sm:gap-2" aria-label="Main">
        {items.map((item) => {
          const isActive = item.id === activeId;
          const classes = [
            "inline-flex items-center gap-1.5 sm:gap-2 rounded-pill px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-medium tracking-wide uppercase transition-colors cursor-pointer",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
            isActive
              ? "bg-ink text-cream"
              : "text-ink hover:bg-cream-subtle",
          ].join(" ");

          if (item.href) {
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={classes}
              >
                <span className="shrink-0 inline-flex" aria-hidden="true">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </Link>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect?.(item.id)}
              aria-current={isActive ? "page" : undefined}
              className={classes}
            >
              <span className="shrink-0 inline-flex" aria-hidden="true">
                {item.icon}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-3 ml-auto sm:ml-0">
        {billing ? (
          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            <Pill
              variant={
                billing.planKey === "pro" || billing.planKey === "team"
                  ? "mint"
                  : "subtle"
              }
              className="font-semibold tracking-wider uppercase"
            >
              {billing.planLabel}
            </Pill>
            <Pill
              variant={billing.remaining > 0 ? "mint" : "outline"}
              icon={<Zap className="h-3.5 w-3.5 text-teal fill-teal" />}
              className="font-semibold tracking-wider"
            >
              {billing.canGenerate
                ? `${billing.remaining} / ${billing.limit} LEFT`
                : "0 LEFT"}
            </Pill>
            {billing.canUpgrade && billing.upgradeTarget && (
              <UpgradeButton
                target={billing.upgradeTarget}
                label="Upgrade"
                size="sm"
                variant="action"
                onComplete={onBillingUpdated}
              />
            )}
          </div>
        ) : (
          typeof credits === "number" && (
            <Pill
              variant="mint"
              icon={<Zap className="h-3.5 w-3.5 text-teal fill-teal" />}
              className="font-semibold tracking-wider"
            >
              {credits} CREDITS
            </Pill>
          )
        )}

        <Button
          variant="circle"
          size="sm"
          aria-label="Notifications"
          className="hidden sm:inline-flex"
        >
          <Bell className="h-4 w-4" />
        </Button>

        {hasMounted ? (
          <>
            <Show when="signed-in">
              <UserButton
                appearance={{
                  elements: {
                    avatarBox: "h-8 w-8 border border-ink-border",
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
            </Show>

            <Show when="signed-out">
              <Link
                href="/sign-in"
                className="inline-flex items-center rounded-pill bg-ink text-cream px-3.5 py-1.5 text-xs font-medium hover:bg-ink/90 transition-colors"
              >
                Sign in
              </Link>
            </Show>
          </>
        ) : (
          <div
            aria-hidden="true"
            className="h-8 w-8 rounded-pill bg-cream-subtle"
          />
        )}
      </div>
    </header>
  );
}

export interface SideNavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

export interface SideNavProps {
  items: SideNavItem[];
  activeId: string;
  onSelect?: (id: string) => void;
  className?: string;
}

/**
 * Vertical pill navigation list with yellow active state and outlined default items.
 */
export function SideNav({
  items,
  activeId,
  onSelect,
  className = "",
}: SideNavProps) {
  return (
    <nav
      className={`flex flex-row flex-wrap lg:flex-col gap-2 lg:gap-2.5 ${className}`}
      aria-label="Account navigation"
    >
      {items.map((item) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect?.(item.id)}
            aria-current={isActive ? "page" : undefined}
            className={[
              "flex-1 min-w-[120px] lg:flex-none lg:w-full flex items-center justify-center lg:justify-start gap-2 lg:gap-3 rounded-pill px-3.5 lg:px-4 py-2 text-xs sm:text-sm font-medium transition-all cursor-pointer text-left",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
              isActive
                ? "bg-yellow text-ink shadow-glow-yellow"
                : "bg-cream border border-ink-border text-ink hover:border-ink-border-strong hover:bg-cream-subtle",
            ].join(" ")}
          >
            <span className="shrink-0 inline-flex" aria-hidden="true">
              {item.icon}
            </span>
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
