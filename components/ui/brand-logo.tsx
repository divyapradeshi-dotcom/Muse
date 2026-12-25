import React from "react";

export interface BrandLogoProps {
  size?: "sm" | "md";
  className?: string;
}

/**
 * AdMuse geometric wave mark paired with the display wordmark.
 */
export function BrandLogo({ size = "md", className = "" }: BrandLogoProps) {
  const iconSize = size === "sm" ? 26 : 34;
  const textSize = size === "sm" ? "text-lg" : "text-h2";

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={iconSize}
        height={Math.round(iconSize * 0.65)}
        viewBox="0 0 40 26"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <circle cx="5.5" cy="9" r="4.5" className="fill-teal" />
        <path
          d="M11 20C11 11.5 16.5 4 21.5 4C23.5 4 24.5 5.5 23.5 8.5L19.5 20C18.5 22.5 16 24 13.5 24C11.8 24 11 22.2 11 20Z"
          className="fill-teal"
        />
        <path
          d="M23.5 20C23.5 11.5 29 4 34 4C36 4 37 5.5 36 8.5L32 20C31 22.5 28.5 24 26 24C24.3 24 23.5 22.2 23.5 20Z"
          className="fill-teal/80"
        />
      </svg>
      <span className={`font-display font-bold tracking-tight text-ink ${textSize}`}>
        AdMuse
      </span>
    </span>
  );
}
