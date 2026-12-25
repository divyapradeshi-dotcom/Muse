import { auth } from "@clerk/nextjs/server";

export interface WorkspaceScope {
  userId: string;
  orgId: string | null;
}

/**
 * Authoritative server-side auth check.
 * Call on the first line of every protected page, layout, route handler, and Server Action.
 * Redirects to /sign-in on pages, returns 401/throws on Server Actions, or 404 on Route Handlers.
 */
export async function requireUserId(): Promise<string> {
  const { userId } = await auth.protect();
  return userId;
}

/**
 * Authoritative server-side auth + active workspace check.
 * Returns the signed-in userId and active Clerk orgId (or null for Personal).
 */
export async function requireWorkspace(): Promise<WorkspaceScope> {
  const { userId, orgId } = await auth.protect();
  return { userId, orgId: orgId ?? null };
}

/**
 * Non-redirecting session check for public pages (such as /pricing) that adapt UI when signed in.
 */
export async function getOptionalUserId(): Promise<string | null> {
  const { userId } = await auth();
  return userId ?? null;
}
