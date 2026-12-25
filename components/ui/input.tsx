"use client";

import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  icon?: React.ReactNode;
  error?: string;
  togglePassword?: boolean;
}

/**
 * Outlined form input with leading icon, focus ring, error state, and optional password reveal toggle.
 */
export function Input({
  icon,
  error,
  togglePassword = false,
  type = "text",
  disabled = false,
  className = "",
  ...props
}: InputProps) {
  const [revealed, setRevealed] = useState(false);
  const isPassword = type === "password";
  const resolvedType = isPassword && togglePassword && revealed ? "text" : type;

  return (
    <div className="w-full space-y-1">
      <div
        className={[
          "flex items-center gap-2.5 rounded-input border bg-cream px-3.5 py-2.5 transition-all",
          error
            ? "border-danger focus-within:ring-2 focus-within:ring-danger/25"
            : "border-ink-border focus-within:border-ink focus-within:ring-2 focus-within:ring-teal/35",
          disabled ? "opacity-50 pointer-events-none bg-cream-subtle" : "",
          className,
        ].join(" ")}
      >
        {icon && (
          <span className="text-ink-muted shrink-0 inline-flex" aria-hidden="true">
            {icon}
          </span>
        )}
        <input
          type={resolvedType}
          disabled={disabled}
          className="w-full bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
          {...props}
        />
        {isPassword && togglePassword && (
          <button
            type="button"
            onClick={() => setRevealed((prev) => !prev)}
            aria-label={revealed ? "Hide password" : "Show password"}
            className="text-ink-muted hover:text-ink transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-ink rounded-sm p-0.5"
          >
            {revealed ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
