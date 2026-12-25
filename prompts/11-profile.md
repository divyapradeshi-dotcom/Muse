# 11 · Profile Page, Delete Chat & Delete Account

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Build the profile page from the attached design with the user's details from Clerk, their plan, this month's usage and when it resets, plus links to Clerk's account and subscription screens. Add delete chat and delete account.

Deleting an account removes the user's Personal images, data and Clerk account in an order where a failed step can simply be tried again, with Clerk last. Chats they wrote in a team stay with the team, and a team's only admin can't delete their account."

## Goal

Signed-in users can open `/profile` (via the `PROFILE` pill in `TopNav` or the `UserButton` menu) to view their Clerk identity details, active workspace plan (`FREE`, `PRO`, `TEAM`, or `TEAM · UNPAID`), monthly generation usage and next UTC reset date, manage their account/subscription via Clerk's profile & billing modals, delete chats with confirmation and Cloudinary image cleanup, and safely delete their account while preserving team chats and blocking sole team admins.

## Out of scope

- Building custom email/password/OAuth forms instead of linking to Clerk's hosted `<UserProfile />` / `openUserProfile()` and billing screens.
- Deleting a Clerk Organization automatically when its sole admin deletes their account (admins must transfer admin role or delete the org in Clerk first).
- Batching a background job queue for Cloudinary deletion (direct bounded Admin API calls with `not_found` tolerance are sufficient and idempotent for personal chat/account sizes).

## Decisions

- **Navigation to `/profile`:** Add a `PROFILE` pill to `TopNav` and a `Profile` menu item in Clerk's `UserButton` so `/profile` is one click away from every page.
- **Delete Chat behavior:** Require a confirmation prompt in the UI before deleting, and delete the chat's real Cloudinary assets (`deleteCloudinaryAssets`) before deleting the Postgres `Chat` row.
- **Preserving Team chats on account delete:** Make `userId` nullable (`String?`, `onDelete: SetNull`) on `Chat`, `Message`, `Asset`, `Generation`, and `Usage` via a Prisma migration (`nullable_team_user_on_delete`). Personal rows are explicitly deleted; team rows have `userId` set to `null` and display `"Former member"` in team chat history.
- **Profile design mapping (`admuse-profile.png`):**
  - Left rail: `CornerFrame` creative profile card with user avatar + `"ADMUSE CREATIVE PROFILE"` overlay, `SideNav` (`Profile`, `Plan & Billing`, `Account Settings`, `Sign Out`), and horizontal `Barcode`.
  - Right panel: `My Profile` header + vertical `Barcode`, identity card (avatar with edit badge, full name, email, `Member since <Month Year>`, `Edit Profile` button), Plan card (plan pill, `Usage resets` date on 1st of next UTC month, `Manage Plan ->` button), Usage card (`Generations used` and `Remaining generations`), Account card (Email, Password `Change`, Connected accounts), and Danger Zone (`Delete Account` with typed `DELETE` confirmation).
  - Phone (`390px`): Stack left rail and right panel vertically with full-width cards.

## Context

- Design: `public/admuse-assets/prompt-assets/admuse-profile.png`
- Files inspected: `prisma/contract.prisma`, `lib/auth.ts`, `lib/entitlements.ts`, `lib/plans.ts`, `lib/data/chats.ts`, `lib/actions/studio.ts`, `lib/cloudinary/uploads.ts`, `components/ui/nav.tsx`, `components/studio/chat-sidebar.tsx`, `components/studio/studio-shell.tsx`, `components/billing/upgrade-button.tsx`, `app/page.tsx`, `app/pricing/page.tsx`.
- Earlier plans: `03-authentication.md`, `04-database.md`, `07-teams.md`, `10-clerk-billing.md`.

## Design

- **Principle:** Keep Clerk authoritative for identity and billing, scope every deletion by workspace ownership, and order account deletion from replaceable external state to irreversible identity (`Cloudinary personal assets → Postgres personal data & team detachment → Clerk user`) so any failed step is safe to retry.
- **Data:** Migration `nullable_team_user_on_delete`:
  - `Chat.userId`, `Message.userId`, `Asset.userId`, `Generation.userId`, `Usage.userId` become `String?` with `onDelete: SetNull`.
- **Flow:**
  1. **`/profile` render:** Server calls `requireWorkspace()` + `getWorkspaceEntitlements()` + `currentUser()` + `getBillingSummaryForWorkspace(entitlements)`. Computes next UTC reset date (`Date.UTC(year, month + 1, 1)`).
  2. **Delete chat (`deleteChatAction`):**
     - `requireWorkspace()`, validate `chatId`.
     - Query chat & its `Asset`s scoped to `scope` (`organizationId = scope.orgId` or `userId = scope.userId AND organizationId IS NULL`).
     - **[network call]** Delete real Cloudinary `publicId`s (`api.delete_resources`, ignoring `not_found`).
     - **[transaction]** Delete `Chat` row (cascades `Message`, `Asset`, `Generation`).
  3. **Delete account (`deleteAccountAction`):**
     - `requireUserId()`.
     - **[network call]** Check Clerk org memberships (`users.getOrganizationMembershipList`). For each org where `role === "org:admin"`, check `organizations.getOrganizationMembershipList({ organizationId, role: ["org:admin"] })`. If `totalCount <= 1`, abort with a clear error listing the team name(s).
     - **[network call]** Find all Personal `Asset`s (`chat.organizationId IS NULL` and `userId = userId`) and delete their real Cloudinary `publicId`s (idempotent: `not_found` ignored).
     - **[transaction]** Delete Personal `Chat`s (`userId = userId AND organizationId IS NULL`), delete Personal `Usage` (`usageScope = 'user:' + userId`), set `userId = null` on remaining Team `Chat`, `Message`, `Asset`, `Generation`, `Usage` rows, and delete `User` (`id = userId`).
     - **[network call]** `clerk.users.deleteUser(userId)` last. Client signs out / redirects to `/sign-in`.
- **Invariants:**
  - Invariant 1 (Ownership): Personal deletion strictly filters `organizationId IS NULL AND userId = caller`.
  - Invariant 5 (No transaction across network): Cloudinary and Clerk calls happen outside DB transactions.
  - Invariant 9 (Validate at every boundary): `zod` validation on `deleteChatAction` and `deleteAccountAction` (`confirmation === "DELETE"`).
  - Invariant 10 (Timeouts): Cloudinary `delete_resources` wrapped in `withTimeout`.
- **Failure modes:**
  - Cloudinary fails mid-delete: DB & Clerk are untouched; user retries.
  - Postgres fails: Personal Cloudinary assets are already gone (`not_found` on retry); user retries.
  - Clerk `deleteUser` fails: Personal images & personal data are already gone, team chats are detached (`userId = null`); user is still signed in and retries (Cloudinary/Postgres steps are no-ops, Clerk deletes).
- **Trade-offs:**
  - Making `userId` nullable (`SetNull`) instead of reassigning to another admin preserves exact authorship separation ("Former member") and avoids failing when a team member leaves without an obvious target; rejected a `"deleted_user"` sentinel row to avoid fake `User` rows.

## Cost

- 0 AI generations. Cloudinary `delete_resources` and Clerk Backend API calls only.

## Steps

- [x] 1. Update `prisma/contract.prisma` (`userId String?`, `onDelete: SetNull` on `Chat`, `Message`, `Asset`, `Generation`, `Usage`), run `npx prisma contract emit`, plan & apply migration `nullable_team_user_on_delete` (check: `npx prisma migration status`).
- [x] 2. Add `deleteCloudinaryAssets(publicIds)` in `lib/cloudinary/uploads.ts` with timeout and idempotent `not_found` handling (check: `npm run typecheck`).
- [x] 3. Update `deleteChatForUser` and `loadSenderMap` (`"Former member"` for null/missing users) in `lib/data/chats.ts`, and add `deleteAccountForUser` + `deleteAccountAction` (sole-admin check, Cloudinary personal cleanup, Postgres personal delete + team detach, Clerk `deleteUser` last) (check: `npm run typecheck`).
- [x] 4. Add confirmation before `onDeleteChat` in `components/studio/chat-sidebar.tsx` and add `PROFILE` pill + `UserButton.MenuItems` link to `/profile` in `components/ui/nav.tsx` and `app/pricing/page.tsx` / `components/studio/studio-shell.tsx` (check: `npm run typecheck`).
- [x] 5. Build `/profile` (`app/profile/page.tsx` + `components/profile/profile-client.tsx`) matching `admuse-profile.png` at 1440px and 390px, with Clerk details, plan, monthly usage, UTC reset date, Clerk account/subscription links, and Delete Account confirmation flow (check: `npm run lint && npm run typecheck && npm run build`).
- [x] 6. Add/run DB verification for team chat preservation on user deletion and visual check of `/profile` at 1440px and 390px (check: `npm run build` + verification script).

## Files

- Create: `app/profile/page.tsx`, `components/profile/profile-client.tsx`, `migrations/<timestamp>_nullable_team_user_on_delete/`
- Change: `prisma/contract.prisma`, `prisma/contract.json`, `prisma/contract.d.ts`, `lib/cloudinary/uploads.ts`, `lib/data/chats.ts`, `lib/actions/studio.ts`, `components/ui/nav.tsx`, `components/studio/chat-sidebar.tsx`, `components/studio/studio-shell.tsx`, `app/pricing/page.tsx`

## Acceptance criteria

- WHEN a signed-in user visits `/profile` THE APP SHALL display their Clerk avatar, name, email, member-since date, connected accounts, active workspace plan, monthly usage, and next UTC reset date.
- WHEN the user clicks `Edit Profile`, `Change` (password), or `Manage Plan` THE APP SHALL open Clerk's profile/account or subscription/upgrade UI.
- WHEN the user deletes a chat THE APP SHALL ask for confirmation, delete its Cloudinary images, and remove the chat from Postgres.
- WHEN a user who is the sole admin of a team tries to delete their account THE APP SHALL block deletion and name the team(s) needing another admin.
- WHEN a user deletes their account THE APP SHALL delete Personal Cloudinary images, then Personal Postgres data (detaching Team chats/messages/assets/generations/usage with `userId = null`), and finally delete their Clerk account.

## Verification

- `npx prisma migration status`
- `npm run lint && npm run typecheck && npm run build`
- Scripted Postgres check proving team chats survive when a user is deleted and `userId` becomes `null`.
- Browser check of `/profile` at `1440x900` and `390x844`.

## Risks and open questions

- Clerk `openUserProfile()` tab/path deep-linking depends on the installed `@clerk/nextjs` v7 client API; verify exact signature during build.

## Result

Built `/profile` (`app/profile/page.tsx` and `components/profile/profile-client.tsx`) matching `admuse-profile.png` with Clerk identity details, active workspace plan, monthly usage and UTC reset date, Clerk profile/subscription modal triggers, chat deletion with confirmation + Cloudinary cleanup, and idempotent account deletion (`deleteAccountForUser`) that blocks sole team admins, removes Personal Cloudinary assets, deletes Personal Postgres data while detaching Team rows via `ON DELETE SET NULL` (`20261224T1837_nullable_team_user_on_delete`), and deletes the Clerk user last. `npx prisma migration status`, `npx tsx scripts/check-profile-delete.ts`, `npm run lint`, `npm run typecheck`, and `npm run build` passed.

## What we learned

Making `userId` nullable with `onDelete: SetNull` on `Chat`, `Message`, `Asset`, `Generation`, and `Usage` lets Postgres preserve team-authored chats and org usage automatically when a `User` row is deleted, while ordering account deletion as `sole-admin check -> Cloudinary personal assets -> Postgres personal delete -> Clerk deleteUser` makes every failure point safely retryable.
