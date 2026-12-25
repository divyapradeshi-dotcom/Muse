import React from "react";

export interface CornerFrameProps {
  children?: React.ReactNode;
  className?: string;
  size?: "sm" | "lg";
}

/**
 * Four-corner L-bracket frame used in the Hero banner and Other Elements tile.
 */
export function CornerFrame({
  children,
  className = "",
  size = "lg",
}: CornerFrameProps) {
  const bracketSize = size === "sm" ? "h-3 w-3" : "h-5 w-5";
  const radius = size === "sm" ? "rounded-xs" : "rounded-sm";

  return (
    <div className={`relative ${className}`}>
      <span
        className={`pointer-events-none absolute top-0 left-0 ${bracketSize} border-t-2 border-l-2 border-ink ${radius}`}
        aria-hidden="true"
      />
      <span
        className={`pointer-events-none absolute top-0 right-0 ${bracketSize} border-t-2 border-r-2 border-ink ${radius}`}
        aria-hidden="true"
      />
      <span
        className={`pointer-events-none absolute bottom-0 left-0 ${bracketSize} border-b-2 border-l-2 border-ink ${radius}`}
        aria-hidden="true"
      />
      <span
        className={`pointer-events-none absolute bottom-0 right-0 ${bracketSize} border-b-2 border-r-2 border-ink ${radius}`}
        aria-hidden="true"
      />
      {children}
    </div>
  );
}

export interface BarcodeProps {
  orientation?: "horizontal" | "vertical";
  className?: string;
}

const BAR_WIDTHS = [2, 1, 3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 2, 3, 1, 2, 1, 3, 2, 1];

/**
 * Decorative barcode motif used in the Hero and Other Elements sections.
 */
export function Barcode({
  orientation = "horizontal",
  className = "",
}: BarcodeProps) {
  return (
    <div
      className={[
        "flex items-stretch gap-[2px] opacity-40 select-none",
        orientation === "vertical" ? "flex-col w-4" : "flex-row h-9",
        className,
      ].join(" ")}
      aria-hidden="true"
    >
      {BAR_WIDTHS.map((w, idx) => (
        <span
          key={idx}
          className="bg-ink/70 shrink-0"
          style={
            orientation === "vertical"
              ? { height: `${w * 1.5}px`, width: "100%" }
              : { width: `${w * 1.5}px`, height: "100%" }
          }
        />
      ))}
    </div>
  );
}

/**
 * Subtle diagonal teal/mint glow streaks for hero backgrounds.
 */
export function AmbientGlow({ className = "" }: { className?: string }) {
  return (
    <div
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
      aria-hidden="true"
    >
      <div className="absolute -left-6 top-10 h-44 w-16 rotate-35 rounded-pill bg-teal/35 blur-xl" />
      <div className="absolute left-1/3 -top-8 h-52 w-20 rotate-35 rounded-pill bg-mint/70 blur-2xl" />
      <div className="absolute left-[38%] top-8 h-48 w-12 rotate-35 rounded-pill bg-teal/30 blur-xl" />
    </div>
  );
}

export interface ImageTileProps {
  src: string;
  alt: string;
  className?: string;
}

/**
 * Rounded-inner image container for product shots, ad previews, and style thumbnails.
 */
export function ImageTile({ src, alt, className = "" }: ImageTileProps) {
  return (
    <div
      className={[
        "rounded-inner overflow-hidden border border-ink-border/40 bg-cream-subtle aspect-square",
        className,
      ].join(" ")}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="h-full w-full object-cover" />
    </div>
  );
}
