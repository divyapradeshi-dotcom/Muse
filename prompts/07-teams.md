# 07 · Teams with Clerk Organizations

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Add teams with Clerk Organizations using the clerk skills. From the account menu a user can create a team, invite people, accept invitations and switch between Personal and their teams. Everything they make belongs to whichever one is open in their session, teammates see and continue the team's chats with each prompt showing who sent it, and chats from anywhere else are not found. Keep everyone's existing chats as their Personal ones."

## Goal

A signed-in user can create a team, invite teammates, accept pending invitations, and switch between their Personal workspace and any of their teams directly from the sidebar account menu using Clerk Organizations (`Membership optional`). Every chat, prompt, upload, and generated ad belongs to whichever workspace (Personal or active team) is open in the session. Teammates in the same active team see and continue the team's chats—with each user prompt showing who sent it—while chats from Personal or any other team are not found. Existing chats remain Personal.

## Out of scope

- Shared team credit pools or organization-level Clerk Billing plans (each member uses their own personal monthly `Usage` allowance).
- Custom Clerk roles or permissions beyond the defaults (`org:admin` invites and manages members; `org:member` collaborates, and any team member can continue or delete team chats).
- Dedicated `/orgs/[slug]` routes (workspace context comes from the active Clerk session `orgId` on `/`).
- Real-time WebSocket or SSE push across teammates' browsers (teammates see updates on load, action, or the existing 2-second job polling).
- Moving existing Personal chats into a team.

## Decisions

- **Membership optional:** Clerk Organizations must be enabled in **Membership optional** mode in Clerk Dashboard so Personal accounts and Teams coexist.
- **Personal credits per user:** `Usage` remains keyed by `(userId, month)`. When a user generates or retries in a team chat, `Generation.userId` records the caller and charges or refunds their personal `Usage`.
- **Collaborative team ownership:** Any member with the active `orgId` can view, continue, select versions, edit headlines, retry failed jobs, and delete chats in that team.
- **Default Clerk roles:** Use Clerk's built-in `org:admin` and `org:member` roles with `<OrganizationSwitcher />` (which includes create team, switch Personal/team, accept invitations, and manage/invite members).
- **Live sender attribution:** Follow `AGENTS.md` ("Never copy email, name or plan")—keep `User` as `(id, createdAt)` and fetch sender names/avatars on the server via `clerkClient().users.getUserList()` when loading team chats.
- **Nullable `organizationId` on `Chat`:** Add `organizationId String?` to `Chat`. Existing rows default to `NULL` and remain Personal.

## Context

- Skills loaded: `clerk-orgs` (`references/nextjs-patterns.md`, `references/invitations.md`).
- Files inspected: `prisma/contract.prisma`, `lib/auth.ts`, `proxy.ts`, `app/page.tsx`, `app/layout.tsx`, `lib/data/chats.ts`, `lib/data/studio.ts`, `lib/actions/studio.ts`, `lib/jobs/generations.ts`, `app/api/messages/[messageId]/status/route.ts`, `components/studio/chat-sidebar.tsx`, `components/studio/studio-shell.tsx`, `components/studio/chat-panel.tsx`.

## Design

- **Principle:** Scope every workspace query by `(userId, orgId)`—Personal filters `{ userId, organizationId: null }` and Teams filter `{ organizationId: orgId }`—while keeping `userId` on `Message`, `Asset`, `Generation`, and `Usage` as the individual actor and payer.
- **Data:**
  - `Chat`: add `organizationId String?` (nullable) with `@@index([organizationId, updatedAt])` and `@@index([userId, organizationId, updatedAt])`.
  - Migration name: `add_chat_organization_id`.
- **Flow:**
  1. **Auth & workspace (`lib/auth.ts`).** Add `requireWorkspace(): Promise<{ userId: string; orgId: string | null }>` calling `await auth.protect()` and returning `{ userId, orgId: orgId ?? null }`.
  2. **Workspace scoping (`lib/data/chats.ts`).** Replace `userId` chat filtering with `WorkspaceScope = { userId: string; orgId: string | null }`:
     - Personal (`orgId === null`): `Chat` queries filter `{ userId, organizationId: null }`.
     - Team (`orgId !== null`): `Chat` queries filter `{ organizationId: orgId }`.
     - Once a `Chat` is verified in `scope`, `Asset` and `Message` lookups inside that chat filter by `chatId` (not `Asset.userId`), so teammate B can select, edit, headline, or retry assets created by teammate A.
     - `mapChatsWithRelations` loads `Generation` rows for the chat's messages (not filtered by `generation.userId`). When `scope.orgId` is non-null, it batch-fetches unique `userId`s of `role === "user"` messages via `clerkClient().users.getUserList()` and attaches `sender: { userId, name, imageUrl }` to `StudioMessage`.
  3. **[transaction] Prompts & retries.** `sendPromptForWorkspace` and `retryVariationForWorkspace` / `retryFailedGenerationsForWorkspace` verify the chat belongs to `scope`, then write `Message`, `Generation`, and `Usage` under the caller's `userId`.
  4. **Background worker (`lib/jobs/generations.ts`).** `processMessageGenerations` loads `Message`, `Chat`, `sourceAsset`, and conversation prompt by `chatId` / `messageId` rather than `generation.userId`, while still recording `generation.userId` on created output `Asset` rows and refunding `generation.userId`'s `Usage` on failure.
  5. **Entry points (`app/page.tsx`, `lib/actions/studio.ts`, `app/api/messages/[messageId]/status/route.ts`).** Every studio Server Action, `GET /api/messages/[messageId]/status`, and `HomePage` calls `requireWorkspace()` first and passes `scope` to the data layer. `HomePage` passes `workspaceKey={orgId ?? "personal"}` to `<StudioShell key={workspaceKey} ... />` so switching workspaces cleanly resets client state.
  6. **UI (`components/studio/chat-sidebar.tsx`, `components/studio/chat-panel.tsx`).**
     - `ChatSidebar`: add Clerk `<OrganizationSwitcher />` (`hidePersonal={false}`, `afterSelectOrganizationUrl="/"`, `afterSelectPersonalUrl="/"`, `afterCreateOrganizationUrl="/"`, `afterLeaveOrganizationUrl="/"`) in the account menu above `<UserButton />`, styled with `app/globals.css` tokens.
     - `ChatPanel`: render the sender's name and avatar/initials above user prompt bubbles when `msg.sender` is present (in team chats).
- **Invariants:**
  - **Ownership:** Every read/write scopes by `WorkspaceScope` (`{ userId, organizationId: null }` or `{ organizationId: orgId }`); chats from Personal or any other org return `null` / 404.
  - **Credits in a transaction & forward-only status:** `Usage` reservations and refunds remain atomic with `Generation` rows under `generation.userId`.
  - **Validate at every boundary:** `requireWorkspace()` runs at the top of every page, Server Action, and route handler; zod schemas remain unchanged.
- **Failure modes:**
  - If `clerkClient().users.getUserList()` fails or a user was deleted from Clerk, fall back gracefully to `"Teammate"` without failing chat load.
  - If Organizations are not enabled in Clerk Dashboard, `<OrganizationSwitcher />` will not render orgs and `orgId` stays `null` (Personal).
- **Trade-offs:**
  - Personal credits per user vs. shared team pool: personal credits avoid premature org billing/seat setup and prevent teammates from draining each other's 10 Free credits; can be switched later by adding an org `Usage` bucket.
  - Live Clerk user lookup vs. caching sender names in Postgres: obeys `AGENTS.md` ("Never copy email, name or plan") at the cost of one `getUserList` call per team chat load.

## Cost

- 0 real AI generations required; team scoping, isolation, and sender attribution are verified directly against Postgres and Clerk UI.

## Steps

- [ ] 1. Add `organizationId String?` and indexes to `Chat` in `prisma/contract.prisma`, emit contract, plan `add_chat_organization_id` migration, and apply it (check: `npx prisma migration status` is clean).
- [ ] 2. Add `requireWorkspace()` in `lib/auth.ts` and update `StudioMessage` in `lib/data/studio.ts` with optional `sender` metadata (check: `npm run typecheck`).
- [ ] 3. Update `lib/data/chats.ts` and `lib/jobs/generations.ts` to scope chats by `WorkspaceScope` and resolve team prompt senders via Clerk (check: `npm run typecheck`).
- [ ] 4. Wire `requireWorkspace()` into `app/page.tsx`, `lib/actions/studio.ts`, and `app/api/messages/[messageId]/status/route.ts` (check: `npm run typecheck`).
- [ ] 5. Update `ChatSidebar`, `StudioShell`, and `ChatPanel` with `<OrganizationSwitcher />`, `workspaceKey`, and sender attribution on team prompts (check: `npm run lint`, `npm run typecheck`, `npm run build`).
- [ ] 6. Add and run `scripts/check-teams.ts` to verify Personal retention, cross-workspace 404/null isolation, and multi-user team chat continuation against Postgres, then verify UI at 1440 px and 390 px.

## Files

- Create: `prisma/migrations/<timestamp>_add_chat_organization_id/...`, `scripts/check-teams.ts`
- Change: `prisma/contract.prisma`, `lib/auth.ts`, `lib/data/studio.ts`, `lib/data/chats.ts`, `lib/jobs/generations.ts`, `lib/actions/studio.ts`, `app/api/messages/[messageId]/status/route.ts`, `app/page.tsx`, `components/studio/studio-shell.tsx`, `components/studio/chat-sidebar.tsx`, `components/studio/chat-panel.tsx`

## Acceptance criteria

- WHEN a user opens the account menu in the sidebar THE APP SHALL let them create a team, invite people (as admin), accept pending invitations, and switch between Personal and their teams.
- WHEN a user switches between Personal and a team THE APP SHALL show only chats belonging to the active workspace, and existing chats SHALL remain in Personal.
- WHEN a user opens or acts on a chat ID from Personal while in a team (or vice versa, or from another team) THE APP SHALL treat it as not found.
- WHEN teammates view or continue a team chat THE APP SHALL display each user prompt with the sender's name/avatar and allow any teammate to continue, select versions, edit headlines, retry, or delete the chat.

## Verification

- `npx prisma migration status` shows `add_chat_organization_id` applied.
- `npm run lint`, `npm run typecheck`, and `npm run build` pass.
- `npx tsx scripts/check-teams.ts` passes: proves Personal chats stay Personal, cross-workspace reads/writes return `null`/fail, and User B can continue User A's team chat while User A/B retain distinct prompt ownership.
- Playwright screenshots at 1440 px and 390 px confirm `<OrganizationSwitcher />` in the sidebar and sender attribution in team chats without layout overflow.

## Risks and open questions

- Clerk Organizations must be enabled in **Membership optional** mode in the Clerk Dashboard for `<OrganizationSwitcher />` and `orgId` to work.

## Result

Shipped Clerk Organizations support (`Membership optional`) with `<OrganizationSwitcher />` in the sidebar account menu, nullable `Chat.organizationId` scoping (`add_chat_organization_id`), collaborative team chat continuation/selection/headline/retry/delete, personal-per-user `Usage` billing, and live Clerk sender attribution on team user prompts.

## What we learned

Scoping `Chat` by `(userId, organizationId)` at the workspace boundary while leaving `Message`, `Asset`, `Generation`, and `Usage` keyed by `userId` lets teammates collaborate seamlessly in shared team chats without duplicating profile data or draining each other's personal credit allowance.
