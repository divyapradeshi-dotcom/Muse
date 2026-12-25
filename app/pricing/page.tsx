import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import { ArrowRight, Box, Check, Tag, User } from "lucide-react";
import { UpgradeButton } from "@/components/billing/upgrade-button";
import {
  AmbientGlow,
  Barcode,
  Button,
  Card,
  CornerFrame,
  Pill,
  TopNav,
} from "@/components/ui";
import { formatInr, PLAN_LIST, type PlanDefinition } from "@/lib/plans";

const PRICING_NAV_ITEMS = [
  {
    id: "studio",
    label: "STUDIO",
    href: "/",
    icon: <Box className="h-3.5 w-3.5" />,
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

const CTA_BASE =
  "inline-flex w-full items-center justify-center gap-2 rounded-pill h-11 px-5 text-sm font-medium tracking-wide transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

async function PricingCta({ plan }: { plan: PlanDefinition }) {
  const { userId, orgId, orgRole, has } = await auth();

  const variantClasses = plan.highlighted
    ? "bg-yellow text-ink border border-yellow shadow-glow-yellow hover:brightness-95"
    : "bg-cream text-ink border border-ink-border-strong hover:bg-cream-subtle";

  if (!userId) {
    return (
      <div className="mt-6">
        <Link href="/sign-up" className={`${CTA_BASE} ${variantClasses}`}>
          <span>{plan.ctaLabel}</span>
          {plan.highlighted && <ArrowRight className="h-4 w-4 shrink-0" />}
        </Link>
      </div>
    );
  }

  if (plan.id === "free") {
    return (
      <div className="mt-6">
        <Link href="/" className={`${CTA_BASE} ${variantClasses}`}>
          <span>Open Studio</span>
        </Link>
      </div>
    );
  }

  if (plan.id === "pro") {
    const isPersonalPro = !orgId && has({ plan: "pro" });
    if (isPersonalPro) {
      return (
        <div className="mt-6">
          <Button variant="secondary" size="md" disabled className="w-full h-11">
            Current plan
          </Button>
        </div>
      );
    }
    return (
      <div className="mt-6">
        <UpgradeButton
          target="pro"
          label={plan.ctaLabel}
          variant={plan.highlighted ? "action" : "secondary"}
          size="md"
          showArrow={plan.highlighted}
          className="w-full h-11"
        />
      </div>
    );
  }

  const isTeamPaid =
    Boolean(orgId) && (has({ plan: "team" }) || has({ plan: "org:team" }));
  if (isTeamPaid) {
    return (
      <div className="mt-6">
        <Button variant="secondary" size="md" disabled className="w-full h-11">
          Current team plan
        </Button>
      </div>
    );
  }

  if (orgId && orgRole !== "org:admin") {
    return (
      <div className="mt-6">
        <Button variant="secondary" size="md" disabled className="w-full h-11">
          Admin required
        </Button>
        <p className="mt-2 text-center text-xs text-ink-muted">
          Ask a team admin to upgrade
        </p>
      </div>
    );
  }

  return (
    <div className="mt-6">
      <UpgradeButton
        target="team"
        label={plan.ctaLabel}
        variant="secondary"
        size="md"
        className="w-full h-11"
      />
    </div>
  );
}

function PlanCard({ plan }: { plan: PlanDefinition }) {
  return (
    <Card
      className={[
        "relative overflow-hidden flex flex-col justify-between bg-cream p-6",
        plan.highlighted ? "border-ink-border-strong" : "",
      ].join(" ")}
    >
      {plan.highlighted && (
        <div
          className="pointer-events-none absolute -top-10 -right-10 h-44 w-44"
          aria-hidden="true"
        >
          <div className="absolute right-4 top-2 h-36 w-14 rotate-35 rounded-pill bg-teal/40 blur-xl" />
          <div className="absolute right-10 top-0 h-40 w-16 rotate-35 rounded-pill bg-mint/80 blur-2xl" />
        </div>
      )}

      <div className="relative z-10">
        <Pill
          variant={plan.badgeVariant}
          className="uppercase tracking-wider font-semibold px-3.5 py-1"
        >
          {plan.badgeLabel}
        </Pill>

        <div className="mt-5 flex items-baseline gap-1.5">
          <span className="font-display text-4xl sm:text-[2.65rem] font-bold tracking-tight text-ink">
            {formatInr(plan.priceInr)}
          </span>
          <span className="text-sm text-ink-muted">/ {plan.period}</span>
        </div>

        <p className="mt-2.5 text-sm text-ink-muted leading-snug">
          {plan.description}
        </p>

        <div className="my-5 border-t border-ink-border/35" />

        <ul className="space-y-2.5 text-sm text-ink">
          {plan.features.map((feature) => (
            <li key={feature} className="flex items-start gap-2.5">
              <Check
                className="h-4 w-4 text-ink shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{feature}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="relative z-10">
        <Suspense
          fallback={
            <div className="mt-6 h-11 rounded-pill bg-cream-subtle animate-pulse" />
          }
        >
          <PricingCta plan={plan} />
        </Suspense>
      </div>
    </Card>
  );
}

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-cream px-4 sm:px-6 lg:px-8 py-4 sm:py-6 flex flex-col gap-6 sm:gap-8 max-w-7xl mx-auto w-full">
      <TopNav items={PRICING_NAV_ITEMS} activeId="pricing" />

      <main className="flex-1 flex flex-col justify-center">
        <CornerFrame className="w-full p-4 sm:p-8 lg:p-10">
          <div className="grid grid-cols-1 xl:grid-cols-[280px_1fr] gap-8 lg:gap-10 items-center">
            {/* Hero column */}
            <div className="flex flex-col items-start">
              <Pill
                variant="mint"
                className="uppercase tracking-wider font-semibold px-3.5 py-1"
              >
                <span>PRICING</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Pill>

              <h1 className="font-display text-4xl sm:text-h1 font-bold uppercase leading-[0.98] tracking-tight text-ink mt-4">
                Choose
                <br />
                your plan
              </h1>

              <p className="text-sm text-ink-muted mt-3 max-w-xs leading-relaxed">
                Generate, edit, and create high-impact product ads with AI.
              </p>

              <div className="relative mt-6 w-full max-w-[260px] mx-auto xl:mx-0">
                <AmbientGlow className="opacity-60" />
                <CornerFrame size="sm" className="p-2">
                  <div className="rounded-inner overflow-hidden border border-ink-border/30 bg-cream-subtle aspect-[4/4.3]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/admuse-assets/samples/samples (5).png"
                      alt="Lumière eau de parfum product ad"
                      className="h-full w-full object-cover"
                    />
                  </div>
                </CornerFrame>
              </div>
            </div>

            {/* Plan cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
              {PLAN_LIST.map((plan) => (
                <PlanCard key={plan.id} plan={plan} />
              ))}
            </div>
          </div>
        </CornerFrame>

        {/* Bottom editorial strip */}
        <footer className="mt-4 flex items-center justify-between gap-4 px-1">
          <Barcode className="h-6" />
          <div className="flex items-center gap-3 text-xs tracking-widest uppercase text-ink-muted">
            <span>ADMUSE / PRICING</span>
            <span className="flex items-center gap-1" aria-hidden="true">
              <span className="h-2 w-2 rounded-[2px] bg-ink/40" />
              <span className="h-2 w-2 rounded-[2px] bg-ink/40" />
              <span className="h-2 w-2 rounded-[2px] bg-ink/40" />
            </span>
          </div>
        </footer>
      </main>
    </div>
  );
}
