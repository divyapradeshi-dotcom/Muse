"use client";

import React from "react";
import { Loader2 } from "lucide-react";

export type ButtonVariant =
  | "primary"
  | "action"
  | "secondary"
  | "ghost"
  | "icon"
  | "circle";

export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-ink text-cream border border-ink hover:bg-ink/90 active:bg-ink/95",
  action:
    "bg-yellow text-ink border border-yellow shadow-glow-yellow hover:brightness-95 active:brightness-90",
  secondary:
    "bg-cream text-ink border border-ink-border-strong hover:bg-cream-subtle active:bg-cream-subtle/80",
  ghost:
    "bg-mint text-ink border border-transparent hover:bg-mint/80 active:bg-mint/70",
  icon:
    "bg-cream text-ink border border-ink-border hover:border-ink-border-strong hover:bg-cream-subtle active:bg-cream-subtle/80 rounded-input",
  circle:
    "bg-cream text-ink border border-ink-border hover:border-ink-border-strong hover:bg-cream-subtle active:bg-cream-subtle/80 rounded-pill",
};

const sizeClasses: Record<ButtonVariant, Record<ButtonSize, string>> = {
  primary: {
    sm: "h-8 px-4 text-xs gap-1.5 rounded-pill",
    md: "h-10 px-5 text-sm gap-2 rounded-pill",
    lg: "h-12 px-6 text-body gap-2.5 rounded-pill",
  },
  action: {
    sm: "h-8 px-4 text-xs gap-1.5 rounded-pill",
    md: "h-10 px-5 text-sm gap-2 rounded-pill",
    lg: "h-12 px-6 text-body gap-2.5 rounded-pill",
  },
  secondary: {
    sm: "h-8 px-4 text-xs gap-1.5 rounded-pill",
    md: "h-10 px-5 text-sm gap-2 rounded-pill",
    lg: "h-12 px-6 text-body gap-2.5 rounded-pill",
  },
  ghost: {
    sm: "h-8 px-4 text-xs gap-1.5 rounded-pill",
    md: "h-10 px-5 text-sm gap-2 rounded-pill",
    lg: "h-12 px-6 text-body gap-2.5 rounded-pill",
  },
  icon: {
    sm: "h-8 w-8 p-0",
    md: "h-10 w-10 p-0",
    lg: "h-11 w-11 p-0",
  },
  circle: {
    sm: "h-8 w-8 p-0",
    md: "h-9 w-9 p-0",
    lg: "h-11 w-11 p-0",
  },
};

/**
 * Reusable AdMuse button with primary, action, secondary, ghost, icon, and circle variants.
 */
export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  leftIcon,
  rightIcon,
  className = "",
  children,
  type = "button",
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={[
        "inline-flex items-center justify-center font-medium tracking-wide whitespace-nowrap transition-all duration-150 cursor-pointer select-none",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
        "active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none",
        variantClasses[variant],
        sizeClasses[variant][size],
        className,
      ].join(" ")}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
      ) : (
        leftIcon && <span className="shrink-0 inline-flex">{leftIcon}</span>
      )}
      {children}
      {!loading && rightIcon && (
        <span className="shrink-0 inline-flex">{rightIcon}</span>
      )}
    </button>
  );
}
