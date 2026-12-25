export interface AdCopyPreset {
  id: string;
  label: string;
  headline: string;
  subheadline: string;
  ctaText: string;
}

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "for",
  "with",
  "on",
  "in",
  "at",
  "to",
  "of",
  "and",
  "or",
  "ad",
  "photo",
  "product",
  "studio",
  "lighting",
  "background",
  "minimal",
  "clean",
  "luxury",
  "modern",
  "warm",
  "cool",
  "shot",
  "style",
  "commercial",
  "create",
  "make",
  "show",
  "generate",
  "this",
  "that",
  "your",
  "our",
]);

function titleCase(word: string): string {
  if (!word) return "";
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

function extractSubject(prompt: string, brandName?: string): string {
  const cleaned = prompt
    .replace(/[^a-zA-Z0-9\s-]/g, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w.toLowerCase()));

  if (cleaned.length >= 2) {
    return `${titleCase(cleaned[0])} ${titleCase(cleaned[1])}`.slice(0, 26);
  }
  if (cleaned.length === 1) {
    return titleCase(cleaned[0]).slice(0, 26);
  }
  if (brandName && brandName.trim().length > 0) {
    return brandName.trim().slice(0, 26);
  }
  return "Your Everyday Essential";
}

function clamp(text: string, max: number): string {
  return text.trim().slice(0, max);
}

/**
 * Generates deterministic, prompt-aware ad copy presets (headline, subheadline,
 * and CTA badge) with zero external LLM calls.
 */
export function getCopySuggestions(
  prompt: string,
  brandName?: string | null
): AdCopyPreset[] {
  const subject = extractSubject(prompt, brandName ?? undefined);
  const brand = brandName?.trim() || "Us";
  const lower = prompt.toLowerCase();

  const isSale =
    lower.includes("sale") ||
    lower.includes("discount") ||
    lower.includes("off") ||
    lower.includes("promo");
  const isNew =
    lower.includes("new") ||
    lower.includes("launch") ||
    lower.includes("drop") ||
    lower.includes("edition");
  const isLuxury =
    lower.includes("luxury") ||
    lower.includes("gold") ||
    lower.includes("premium") ||
    lower.includes("velvet") ||
    lower.includes("marble");

  const presets: AdCopyPreset[] = [
    {
      id: "hero",
      label: isLuxury ? "Editorial" : "Bold Hero",
      headline: clamp(
        isLuxury ? `Crafted: ${subject}` : `Meet ${subject}`,
        40
      ),
      subheadline: clamp(
        isLuxury
          ? `Signature quality by ${brand}, designed to stand out.`
          : `Built for daily performance. Loved for its clean finish.`,
        80
      ),
      ctaText: "Shop Now",
    },
    {
      id: "offer",
      label: isSale ? "Promo Drop" : "Limited Offer",
      headline: clamp(
        isSale ? `Save on ${subject}` : `20% Off ${subject}`,
        40
      ),
      subheadline: clamp(
        `Limited-time release. Free shipping on orders this week.`,
        80
      ),
      ctaText: "Claim 20% Off",
    },
    {
      id: "launch",
      label: isNew ? "New Arrival" : "Fresh Drop",
      headline: clamp(`New: ${subject}`, 40),
      subheadline: clamp(
        `The latest edition from ${brand}. Ready to ship today.`,
        80
      ),
      ctaText: "Explore Now",
    },
    {
      id: "minimal",
      label: "Minimalist",
      headline: clamp(subject, 40),
      subheadline: clamp(`Elevated essentials by ${brand}.`, 80),
      ctaText: "Learn More",
    },
  ];

  return presets;
}
