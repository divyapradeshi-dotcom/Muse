"use client";

import React, { Component, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  OrganizationSwitcher,
  PricingTable,
  Show,
  useClerk,
  useOrganization,
} from "@clerk/nextjs";
import { CheckoutButton } from "@clerk/nextjs/experimental";
import { ArrowRight, Sparkles, X } from "lucide-react";
import { Button, CornerFrame, Pill, type ButtonSize, type ButtonVariant } from "@/components/ui";

export interface UpgradeButtonProps {
  target: "pro" | "team";
  label?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  showArrow?: boolean;
  onComplete?: () => void;
}

const PRO_PLAN_ID = process.env.NEXT_PUBLIC_CLERK_PRO_PLAN_ID?.trim() || "";
const TEAM_PLAN_ID = process.env.NEXT_PUBLIC_CLERK_TEAM_PLAN_ID?.trim() || "";

class BillingErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : "Clerk Billing is not enabled for this instance yet.";
    return { hasError: true, message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-inner border border-ink-border bg-cream-subtle p-5 space-y-2 text-sm text-ink">
          <p className="font-semibold">Clerk Billing is not enabled yet.</p>
          <p className="text-xs text-ink-muted leading-relaxed">
            Enable Billing in your{" "}
            <a
              href="https://dashboard.clerk.com/last-active?path=billing/settings"
              target="_blank"
              rel="noreferrer"
              className="underline text-ink font-medium"
            >
              Clerk Dashboard → Billing → Settings
            </a>{" "}
            and add your <code className="font-mono">pro</code> and{" "}
            <code className="font-mono">org:team</code> plans under{" "}
            <code className="font-mono">Billing → Plans</code>.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Opens Clerk's in-app checkout for Personal Pro or Team (Organization) plans.
 * Uses <CheckoutButton /> directly when a plan ID is configured, or falls back
 * to a modal containing Clerk's <PricingTable /> for that workspace type.
 */
export function UpgradeButton({
  target,
  label = "Upgrade",
  variant = "action",
  size = "sm",
  className = "",
  showArrow = false,
  onComplete,
}: UpgradeButtonProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const clerk = useClerk();
  const router = useRouter();
  const { organization } = useOrganization();

  const planId = target === "team" ? TEAM_PLAN_ID : PRO_PLAN_ID;
  const canUseDirectCheckout =
    Boolean(planId) && (target === "pro" || Boolean(organization));

  const handleSubscriptionComplete = async () => {
    setModalOpen(false);
    try {
      await clerk.session?.reload();
    } catch {
      // Ignore reload errors; router.refresh() still re-evaluates server state.
    }
    router.refresh();
    onComplete?.();
  };

  if (canUseDirectCheckout) {
    return (
      <Show when="signed-in">
        <CheckoutButton
          planId={planId}
          planPeriod="month"
          for={target === "team" ? "organization" : "user"}
          onSubscriptionComplete={() => {
            void handleSubscriptionComplete();
          }}
        >
          <Button
            type="button"
            variant={variant}
            size={size}
            className={className}
            rightIcon={
              showArrow ? <ArrowRight className="h-4 w-4" /> : undefined
            }
          >
            {label}
          </Button>
        </CheckoutButton>
      </Show>
    );
  }

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        onClick={() => setModalOpen(true)}
        className={className}
        rightIcon={showArrow ? <ArrowRight className="h-4 w-4" /> : undefined}
      >
        {label}
      </Button>

      {modalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={
              target === "team" ? "Upgrade Team Plan" : "Upgrade to Pro"
            }
          >
            <div
              className="fixed inset-0 bg-ink/40 backdrop-blur-[2px]"
              onClick={() => setModalOpen(false)}
            />
            <CornerFrame className="relative z-10 w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-card border border-ink-border bg-cream shadow-card p-5 sm:p-7">
              <div className="flex items-start justify-between gap-4 mb-5">
                <div>
                  <Pill
                    variant="mint"
                    icon={<Sparkles className="h-3.5 w-3.5 text-teal" />}
                    className="uppercase tracking-wider font-semibold mb-2"
                  >
                    {target === "team" ? "Team Billing" : "Pro Billing"}
                  </Pill>
                  <h2 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-tight text-ink">
                    {target === "team"
                      ? "Upgrade your team workspace"
                      : "Upgrade to AdMuse Pro"}
                  </h2>
                  <p className="text-xs sm:text-sm text-ink-muted mt-1">
                    {target === "team"
                      ? "Team plans unlock 600 shared generations/month, 4 variations, HD downloads, and up to 5 seats."
                      : "Pro unlocks 200 generations/month, 4 variations, HD downloads, and full chat history."}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="circle"
                  size="sm"
                  aria-label="Close upgrade dialog"
                  onClick={() => setModalOpen(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              {target === "team" && !organization ? (
                <div className="rounded-inner border border-ink-border bg-cream-subtle p-5 space-y-4">
                  <p className="text-sm text-ink">
                    Select or create a team first, then choose the Team plan for
                    that organization.
                  </p>
                  <OrganizationSwitcher
                    hidePersonal
                    afterCreateOrganizationUrl="/"
                    afterSelectOrganizationUrl="/"
                  />
                </div>
              ) : (
                <BillingErrorBoundary>
                  <PricingTable
                    for={target === "team" ? "organization" : "user"}
                    newSubscriptionRedirectUrl="/"
                  />
                </BillingErrorBoundary>
              )}
            </CornerFrame>
          </div>,
          document.body,
        )}
    </>
  );
}
