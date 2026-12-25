import { auth } from "@clerk/nextjs/server";
import type { WorkspaceScope } from "@/lib/auth";
import { PLANS } from "@/lib/plans";

export type WorkspacePlanKey = "free" | "pro" | "team" | "team_unpaid";

export interface WorkspaceEntitlements {
  workspaceType: "personal" | "team";
  orgId: string | null;
  orgRole: string | null;
  isOrgAdmin: boolean;
  planKey: WorkspacePlanKey;
  planLabel: string;
  monthlyLimit: number;
  maxVariations: number;
  hdDownload: boolean;
  fullHistory: boolean;
  canGenerate: boolean;
  canUpgrade: boolean;
  upgradeTarget: "pro" | "team" | null;
  usageScope: string;
}

export interface BillingSummary {
  planKey: WorkspacePlanKey;
  planLabel: string;
  workspaceType: "personal" | "team";
  used: number;
  limit: number;
  remaining: number;
  maxVariations: number;
  hdDownload: boolean;
  fullHistory: boolean;
  canGenerate: boolean;
  canUpgrade: boolean;
  upgradeTarget: "pro" | "team" | null;
  isOrgAdmin: boolean;
}

export const FREE_HISTORY_CHAT_LIMIT = 3;
export const FREE_DOWNLOAD_MAX_WIDTH = 1024;

export function usageScopeFor(scope: WorkspaceScope): string {
  return scope.orgId !== null ? `org:${scope.orgId}` : `user:${scope.userId}`;
}

export interface EntitlementClaimsInput {
  userId: string;
  orgId: string | null;
  orgRole: string | null;
  has: (params: { plan: string } | { feature: string }) => boolean;
}

/**
 * Pure mapper from Clerk session claims + lib/plans.ts to typed workspace entitlements.
 * Always checks orgId first so team workspaces never fall back to personal plans.
 */
export function resolveWorkspaceEntitlements(
  input: EntitlementClaimsInput
): WorkspaceEntitlements {
  const scope: WorkspaceScope = {
    userId: input.userId,
    orgId: input.orgId,
  };
  const usageScope = usageScopeFor(scope);
  const isOrgAdmin = input.orgRole === "org:admin";

  if (input.orgId !== null) {
    const isTeamPaid =
      input.has({ plan: "team" }) || input.has({ plan: "org:team" });
    if (isTeamPaid) {
      return {
        workspaceType: "team",
        orgId: input.orgId,
        orgRole: input.orgRole,
        isOrgAdmin,
        planKey: "team",
        planLabel: "TEAM",
        monthlyLimit: PLANS.team.generationsPerMonth,
        maxVariations: input.has({ feature: "four_variations" })
          ? PLANS.team.maxVariations
          : PLANS.team.maxVariations,
        hdDownload:
          input.has({ feature: "hd_download" }) || PLANS.team.hdDownload,
        fullHistory:
          input.has({ feature: "full_history" }) || PLANS.team.fullHistory,
        canGenerate: true,
        canUpgrade: false,
        upgradeTarget: null,
        usageScope,
      };
    }

    return {
      workspaceType: "team",
      orgId: input.orgId,
      orgRole: input.orgRole,
      isOrgAdmin,
      planKey: "team_unpaid",
      planLabel: "TEAM · UNPAID",
      monthlyLimit: 0,
      maxVariations: 0,
      hdDownload: false,
      fullHistory: false,
      canGenerate: false,
      canUpgrade: isOrgAdmin,
      upgradeTarget: isOrgAdmin ? "team" : null,
      usageScope,
    };
  }

  const isPro = input.has({ plan: "pro" });
  if (isPro) {
    return {
      workspaceType: "personal",
      orgId: null,
      orgRole: null,
      isOrgAdmin: false,
      planKey: "pro",
      planLabel: "PRO",
      monthlyLimit: PLANS.pro.generationsPerMonth,
      maxVariations: input.has({ feature: "four_variations" })
        ? PLANS.pro.maxVariations
        : PLANS.pro.maxVariations,
      hdDownload: input.has({ feature: "hd_download" }) || PLANS.pro.hdDownload,
      fullHistory:
        input.has({ feature: "full_history" }) || PLANS.pro.fullHistory,
      canGenerate: true,
      canUpgrade: false,
      upgradeTarget: null,
      usageScope,
    };
  }

  return {
    workspaceType: "personal",
    orgId: null,
    orgRole: null,
    isOrgAdmin: false,
    planKey: "free",
    planLabel: "FREE",
    monthlyLimit: PLANS.free.generationsPerMonth,
    maxVariations: PLANS.free.maxVariations,
    hdDownload: false,
    fullHistory: false,
    canGenerate: true,
    canUpgrade: true,
    upgradeTarget: "pro",
    usageScope,
  };
}

/**
 * Authoritative server-side entitlements check.
 * Reads live Clerk session claims on every request.
 */
export async function getWorkspaceEntitlements(): Promise<{
  scope: WorkspaceScope;
  entitlements: WorkspaceEntitlements;
}> {
  const { userId, orgId, orgRole, has } = await auth.protect();
  const scope: WorkspaceScope = { userId, orgId: orgId ?? null };
  const entitlements = resolveWorkspaceEntitlements({
    userId,
    orgId: scope.orgId,
    orgRole: orgRole ?? null,
    has,
  });
  return { scope, entitlements };
}
