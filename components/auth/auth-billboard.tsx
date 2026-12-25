import Link from "next/link";
import { Bell, Box, Tag } from "lucide-react";
import { AmbientGlow, BrandLogo, CornerFrame, Pill } from "@/components/ui";

export interface AuthBillboardProps {
  badge: string;
  title: React.ReactNode;
  subtitle: string;
  imageSrc: string;
  imageAlt: string;
  calloutText: string;
  imageSide?: "left" | "right";
  children: React.ReactNode;
}

export const clerkAuthOptions = {
  socialButtonsPlacement: "bottom" as const,
  socialButtonsVariant: "blockButton" as const,
};

export const clerkAuthElements = {
  rootBox: "w-full",
  cardBox: "w-full shadow-none bg-transparent border-0",
  card: "w-full shadow-none bg-transparent p-0 border-0 gap-2",
  header: "hidden",
  main: "gap-2",
  form: "gap-2",
  formFieldRow: "gap-2",
  formFieldLabel: "text-xs font-medium text-ink pl-3 mb-0.5",
  formFieldInput:
    "rounded-pill border border-ink-border bg-cream/80 px-4 py-2 text-sm text-ink placeholder:text-ink-muted max-h-none h-10 shadow-none focus:border-ink-border-strong focus:ring-0",
  formFieldInputShowPasswordButton: "text-ink-muted hover:text-ink mr-1",
  formFieldAction: "text-xs text-ink underline underline-offset-2 hover:text-ink-muted",
  formButtonPrimary:
    "rounded-pill bg-ink text-cream hover:bg-ink/90 h-10 text-sm font-medium shadow-none normal-case mt-0.5",
  dividerRow: "my-0",
  dividerLine: "bg-ink-border/35",
  dividerText: "text-[11px] uppercase tracking-wider text-ink-muted bg-transparent px-2",
  socialButtonsBlockButton:
    "rounded-pill border border-ink-border bg-cream/80 hover:bg-cream-subtle text-ink h-10 text-sm font-medium shadow-none",
  socialButtonsBlockButtonText: "text-sm font-medium text-ink",
  footer: "bg-transparent pt-1 [&>div:last-child]:opacity-60",
  footerAction: "items-center justify-center gap-2 bg-transparent",
  footerActionText: "text-sm text-ink-muted",
  footerActionLink:
    "rounded-pill bg-mint px-3.5 py-1 text-xs font-semibold text-ink hover:bg-mint/80 no-underline",
};

function RightBrackets({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`relative ${className}`}>
      <span
        className="pointer-events-none absolute top-0 right-0 h-5 w-5 border-t-2 border-r-2 border-ink rounded-sm"
        aria-hidden="true"
      />
      <span
        className="pointer-events-none absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-ink rounded-sm"
        aria-hidden="true"
      />
      {children}
    </div>
  );
}

/**
 * Split-screen billboard layout for /sign-in and /sign-up matching AdMuse's brand tokens.
 */
export function AuthBillboard({
  badge,
  title,
  subtitle,
  imageSrc,
  imageAlt,
  calloutText,
  imageSide = "right",
  children,
}: AuthBillboardProps) {
  const formContent = (
    <div className="relative overflow-hidden lg:overflow-y-auto flex flex-col h-full px-2 sm:px-5 py-1 lg:py-2">
      <AmbientGlow className="opacity-35" />
      {/* Subtle geometric blueprint arcs behind the auth header */}
      <div
        className="pointer-events-none absolute -top-10 -left-8 h-72 w-72 rounded-full border border-ink/[0.06]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute top-6 right-10 h-56 w-px rotate-45 bg-ink/[0.06]"
        aria-hidden="true"
      />

      <div className="relative z-10 flex flex-col items-start max-w-md w-full mx-auto my-auto">
        <Pill
          variant="mint"
          className="uppercase tracking-wider font-semibold text-[11px] px-3.5 py-1"
        >
          {badge}
        </Pill>

        <h1 className="font-display text-3xl sm:text-[2.1rem] xl:text-[2.5rem] font-bold leading-[1.02] tracking-tight text-ink mt-2">
          {title}
        </h1>

        <p className="text-sm text-ink-muted mt-1.5 mb-3 leading-relaxed">
          {subtitle}
        </p>

        <div className="w-full">{children}</div>
      </div>
    </div>
  );

  const imageContent = (
    <div className="relative rounded-card overflow-hidden aspect-[4/5] lg:aspect-auto lg:h-full lg:min-h-0 w-full max-w-md mx-auto lg:max-w-none shadow-card bg-cream-subtle">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={imageSrc}
        alt={imageAlt}
        className="h-full w-full object-cover"
      />

      <div className="absolute top-5 right-5 sm:top-7 sm:right-7 rounded-inner bg-cream/80 backdrop-blur-md border border-white/60 px-4 py-3.5 max-w-[185px] shadow-card">
        <p className="text-[13px] font-medium leading-snug text-ink">
          {calloutText}
        </p>
        <div className="mt-2.5 h-[2px] w-9 rounded-pill bg-teal" />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:h-dvh lg:overflow-hidden bg-cream flex flex-col px-4 sm:px-6 lg:px-8 py-2.5 sm:py-3.5">
      <header className="w-full max-w-5xl mx-auto shrink-0 rounded-pill border border-ink-border bg-cream shadow-nav px-4 sm:px-7 py-2 flex items-center justify-between gap-3">
        <Link href="/" className="shrink-0">
          <BrandLogo size="sm" />
        </Link>

        <nav className="flex items-center gap-4 sm:gap-9" aria-label="Main">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium tracking-wider uppercase text-ink hover:text-ink-muted transition-colors"
          >
            <Box className="h-4 w-4" aria-hidden="true" />
            <span>STUDIO</span>
          </Link>
          <Link
            href="/pricing"
            className="inline-flex items-center gap-1.5 text-xs font-medium tracking-wider uppercase text-ink hover:text-ink-muted transition-colors"
          >
            <Tag className="h-4 w-4" aria-hidden="true" />
            <span>PRICING</span>
          </Link>
        </nav>

        <button
          type="button"
          aria-label="Notifications"
          className="shrink-0 p-1.5 rounded-pill text-ink hover:bg-cream-subtle transition-colors cursor-pointer"
        >
          <Bell className="h-4 w-4" />
        </button>
      </header>

      <main className="flex-1 min-h-0 flex items-center justify-center py-2.5 lg:py-3">
        <div className="w-full max-w-5xl lg:h-full lg:max-h-[660px] grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-7 items-stretch">
          {imageSide === "left" ? (
            <>
              <CornerFrame size="lg" className="p-3 sm:p-4 lg:min-h-0 order-2 lg:order-1">
                {imageContent}
              </CornerFrame>
              <RightBrackets className="p-3 sm:p-4 lg:min-h-0 order-1 lg:order-2">
                {formContent}
              </RightBrackets>
            </>
          ) : (
            <>
              <CornerFrame size="lg" className="p-3 sm:p-4 lg:min-h-0 order-1">
                {formContent}
              </CornerFrame>
              <RightBrackets className="p-3 sm:p-4 lg:min-h-0 order-2">
                {imageContent}
              </RightBrackets>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
