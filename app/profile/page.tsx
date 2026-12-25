import { io } from "next/cache";
import { redirect } from "next/navigation";
import { auth, clerkClient, currentUser } from "@clerk/nextjs/server";
import { ProfileClient } from "@/components/profile/profile-client";
import { getBrandKitForScope } from "@/lib/data/brand-kit";
import {
  getBillingSummaryForWorkspace,
  listChatsForUser,
} from "@/lib/data/chats";
import { getWorkspaceEntitlements } from "@/lib/entitlements";

function getNextUtcResetDateLabel(): string {
  const now = new Date();
  const nextMonth = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)
  );
  return nextMonth.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatProviderLabel(provider: string): string {
  const clean = provider.replace(/^oauth_/, "");
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export default async function ProfilePage() {
  await io();
  const { scope, entitlements } = await getWorkspaceEntitlements();
  const [user, billing, chats, brandKit, authState] = await Promise.all([
    currentUser(),
    getBillingSummaryForWorkspace(entitlements),
    listChatsForUser(scope, entitlements),
    getBrandKitForScope(scope),
    auth(),
  ]);

  if (!user) {
    redirect("/sign-in");
  }

  let workspaceName: string | null = null;
  if (scope.orgId) {
    try {
      const clerk = await clerkClient();
      const org = await clerk.organizations.getOrganization({
        organizationId: scope.orgId,
      });
      workspaceName = org.name;
    } catch {
      workspaceName = authState.orgSlug ?? "Team";
    }
  }

  const fullName =
    [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
    user.username ||
    user.emailAddresses[0]?.emailAddress ||
    "AdMuse Creator";

  const primaryEmail =
    user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)
      ?.emailAddress ??
    user.emailAddresses[0]?.emailAddress ??
    "No email";

  const memberSince = new Date(user.createdAt).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

  const connectedAccounts = user.externalAccounts.map((acc) => ({
    id: acc.id,
    provider: acc.provider,
    label: formatProviderLabel(acc.provider),
  }));

  return (
    <ProfileClient
      key={`${scope.orgId ?? "personal"}:${entitlements.planKey}`}
      user={{
        id: user.id,
        fullName,
        email: primaryEmail,
        imageUrl: user.imageUrl,
        memberSince,
        passwordEnabled: user.passwordEnabled,
        connectedAccounts,
      }}
      billing={billing}
      resetDateLabel={getNextUtcResetDateLabel()}
      workspaceName={workspaceName}
      initialChats={chats}
      initialBrandKit={brandKit}
    />
  );
}
