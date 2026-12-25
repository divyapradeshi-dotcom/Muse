import { io } from "next/cache";
import { StudioShell } from "@/components/studio/studio-shell";
import { getBrandKitForScope } from "@/lib/data/brand-kit";
import {
  getBillingSummaryForWorkspace,
  listChatsForUser,
} from "@/lib/data/chats";
import { getWorkspaceEntitlements } from "@/lib/entitlements";

export default async function HomePage() {
  await io();
  const { scope, entitlements } = await getWorkspaceEntitlements();
  const [initialChats, initialBilling, initialBrandKit] = await Promise.all([
    listChatsForUser(scope, entitlements),
    getBillingSummaryForWorkspace(entitlements),
    getBrandKitForScope(scope),
  ]);

  return (
    <StudioShell
      key={`${scope.orgId ?? "personal"}:${entitlements.planKey}`}
      initialChats={initialChats}
      initialCredits={initialBilling.remaining}
      initialBilling={initialBilling}
      initialBrandKit={initialBrandKit}
    />
  );
}
