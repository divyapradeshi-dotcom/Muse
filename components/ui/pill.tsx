import React from "react";

export type PillVariant = "mint" | "subtle" | "outline" | "ink" | "yellow";

export interface PillProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: PillVariant;
  dot?: boolean;
  icon?: React.ReactNode;
  selected?: boolean;
  interactive?: boolean;
}

const pillVariants: Record<PillVariant, string> = {
  mint: "bg-mint text-ink border border-transparent",
  subtle: "bg-cream-subtle text-ink border border-transparent",
  outline: "bg-cream text-ink border border-ink-border-strong",
  ink: "bg-ink text-cream border border-ink",
  yellow: "bg-yellow text-ink border border-yellow shadow-glow-yellow",
};

/**
 * Compact pill/tag for plan badges, aspect ratios, status indicators, and credits.
 */
export function Pill({
  variant = "subtle",
  dot = false,
  icon,
  selected = false,
  interactive = false,
  className = "",
  children,
  ...props
}: PillProps) {
  const effectiveVariant = selected ? "mint" : variant;

  return (
    <span
      className={[
        "inline-flex items-center justify-center gap-1.5 rounded-pill px-3 py-1 text-xs font-medium tracking-wide whitespace-nowrap transition-colors",
        pillVariants[effectiveVariant],
        interactive
          ? "cursor-pointer hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          : "",
        className,
      ].join(" ")}
      {...props}
    >
      {dot && (
        <span
          className="h-2 w-2 rounded-pill bg-teal shrink-0"
          aria-hidden="true"
        />
      )}
      {icon && <span className="shrink-0 inline-flex">{icon}</span>}
      {children}
    </span>
  );
}
