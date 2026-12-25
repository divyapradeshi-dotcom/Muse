"use client";

import React from "react";
import { Check } from "lucide-react";

export interface CheckboxProps {
  id?: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Rounded-square teal checkbox with accessible focus ring and disabled state.
 */
export function Checkbox({
  id,
  label,
  checked,
  onChange,
  disabled = false,
  className = "",
}: CheckboxProps) {
  return (
    <label
      htmlFor={id}
      className={[
        "inline-flex items-center gap-2.5 select-none",
        disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer",
        className,
      ].join(" ")}
    >
      <span className="relative inline-flex items-center justify-center">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span
          className={[
            "h-5 w-5 rounded-sm border flex items-center justify-center transition-colors",
            "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink",
            checked
              ? "bg-teal border-teal text-white"
              : "bg-cream border-ink-border text-transparent hover:border-ink-border-strong",
          ].join(" ")}
          aria-hidden="true"
        >
          <Check className="h-3.5 w-3.5 stroke-[3]" />
        </span>
      </span>
      <span className="text-sm text-ink">{label}</span>
    </label>
  );
}
