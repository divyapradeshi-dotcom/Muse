import type { PillVariant } from "@/components/ui";

export type PlanId = "free" | "pro" | "team";

export interface PlanDefinition {
  id: PlanId;
  name: string;
  badgeLabel: string;
  badgeVariant: PillVariant;
  priceInr: number;
  period: string;
  description: string;
  generationsPerMonth: number;
  maxVariations: number;
  maxSeats: number;
  hdDownload: boolean;
  fullHistory: boolean;
  features: readonly string[];
  highlighted: boolean;
  ctaLabel: string;
}

/**
 * Formats an integer amount in Indian Rupees with standard en-IN grouping (e.g. ₹1,599).
 */
export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

/**
 * Single source of truth for AdMuse commercial plans, limits, and pricing copy.
 * Imported by /pricing and future billing/entitlements modules.
 */
export const PLANS: Record<PlanId, PlanDefinition> = {
  free: {
    id: "free",
    name: "Free",
    badgeLabel: "FREE",
    badgeVariant: "subtle",
    priceInr: 0,
    period: "month",
    description: "Try AdMuse and create your first product ads.",
    generationsPerMonth: 10,
    maxVariations: 2,
    maxSeats: 1,
    hdDownload: false,
    fullHistory: false,
    features: [
      "10 generations / month",
      "Up to 2 variations per prompt",
      "Standard exports (1:1, 4:5, 16:9)",
      "Limited chat history",
    ],
    highlighted: false,
    ctaLabel: "Get Started",
  },
  pro: {
    id: "pro",
    name: "Pro",
    badgeLabel: "PRO",
    badgeVariant: "mint",
    priceInr: 1599,
    period: "month",
    description: "Unlock the full power of AdMuse for creators and brands.",
    generationsPerMonth: 200,
    maxVariations: 4,
    maxSeats: 1,
    hdDownload: true,
    fullHistory: true,
    features: [
      "200 generations / month",
      "Up to 4 variations per prompt",
      "HD downloads",
      "Full chat history",
      "1:1, 4:5 & 16:9 ad formats",
    ],
    highlighted: true,
    ctaLabel: "Upgrade to Pro",
  },
  team: {
    id: "team",
    name: "Team",
    badgeLabel: "TEAM",
    badgeVariant: "outline",
    priceInr: 4099,
    period: "month",
    description: "Collaborate with your team in shared workspaces.",
    generationsPerMonth: 600,
    maxVariations: 4,
    maxSeats: 5,
    hdDownload: true,
    fullHistory: true,
    features: [
      "Up to 5 people",
      "600 shared generations / month",
      "Everything in Pro",
      "Shared team chats & assets",
    ],
    highlighted: false,
    ctaLabel: "Upgrade to Team",
  },
};

export const PLAN_LIST: readonly PlanDefinition[] = [
  PLANS.free,
  PLANS.pro,
  PLANS.team,
];
