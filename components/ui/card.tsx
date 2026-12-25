import React from "react";
import { ArrowRight } from "lucide-react";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  title?: string;
}

/**
 * Standard cream section container with thin ink border and subtle elevation.
 */
export function Card({
  title,
  className = "",
  children,
  ...props
}: CardProps) {
  return (
    <section
      className={[
        "rounded-card border border-ink-border bg-cream shadow-card p-5 sm:p-6",
        className,
      ].join(" ")}
      {...props}
    >
      {title && (
        <h2 className="font-display text-h3 font-bold uppercase tracking-wide text-ink mb-4">
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

export interface ActionCardProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  onClick?: () => void;
  className?: string;
}

/**
 * Feature/action card with mint icon badge, title, subtitle, and circular arrow button.
 */
export function ActionCard({
  icon,
  title,
  description,
  onClick,
  className = "",
}: ActionCardProps) {
  return (
    <div
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={[
        "rounded-inner border border-ink-border bg-cream p-4 flex items-center justify-between gap-4 transition-all",
        onClick
          ? "cursor-pointer hover:border-ink-border-strong hover:shadow-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          : "",
        className,
      ].join(" ")}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="h-12 w-12 rounded-input bg-mint flex items-center justify-center text-ink shrink-0">
          {icon}
        </div>
        <div className="min-w-0">
          <div className="font-display font-bold text-sm text-ink truncate">
            {title}
          </div>
          <div className="text-xs text-ink-muted truncate">{description}</div>
        </div>
      </div>
      <span
        className="h-8 w-8 rounded-pill border border-ink-border flex items-center justify-center text-ink shrink-0 transition-colors hover:bg-cream-subtle"
        aria-hidden="true"
      >
        <ArrowRight className="h-4 w-4" />
      </span>
    </div>
  );
}
