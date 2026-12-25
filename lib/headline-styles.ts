export type HeadlineStyle =
  | "top_light"
  | "top_dark"
  | "bottom_light"
  | "bottom_dark";

export const DEFAULT_HEADLINE_STYLE: HeadlineStyle = "top_light";

export const HEADLINE_STYLE_OPTIONS: {
  value: HeadlineStyle;
  label: string;
  gravity: "north" | "south";
  color: string;
}[] = [
  { value: "top_light", label: "Top Light", gravity: "north", color: "#FFFFFF" },
  { value: "top_dark", label: "Top Dark", gravity: "north", color: "#18181B" },
  {
    value: "bottom_light",
    label: "Bottom Light",
    gravity: "south",
    color: "#FFFFFF",
  },
  {
    value: "bottom_dark",
    label: "Bottom Dark",
    gravity: "south",
    color: "#18181B",
  },
];

export function normalizeHeadlineStyle(
  style: string | null | undefined
): HeadlineStyle {
  if (
    style === "top_light" ||
    style === "top_dark" ||
    style === "bottom_light" ||
    style === "bottom_dark"
  ) {
    return style;
  }
  return DEFAULT_HEADLINE_STYLE;
}

export const DEFAULT_BRAND_ACCENT_COLOR = "#FACC15";
export const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

export function normalizeHexColor(
  color: string | null | undefined
): string {
  if (color && HEX_COLOR_PATTERN.test(color.trim())) {
    return color.trim().toUpperCase();
  }
  return DEFAULT_BRAND_ACCENT_COLOR;
}

/**
 * Picks dark ink (#18181B) or crisp white (#FFFFFF) for text rendered on top
 * of a hex background color using WCAG relative luminance.
 */
export function getContrastTextColor(hexColor: string): "#18181B" | "#FFFFFF" {
  const normalized = normalizeHexColor(hexColor).slice(1);
  const r = parseInt(normalized.slice(0, 2), 16) / 255;
  const g = parseInt(normalized.slice(2, 4), 16) / 255;
  const b = parseInt(normalized.slice(4, 6), 16) / 255;

  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

  const luminance =
    0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

  return luminance > 0.42 ? "#18181B" : "#FFFFFF";
}
