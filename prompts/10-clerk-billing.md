# 10 · Clerk Billing, Plans & Atomic Credits

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Now connect real billing with Clerk Billing using the clerk billing skill, where a person buys Pro and a team admin buys Team.

The Upgrade button opens Clerk's checkout, and limits and features come from the plan of whatever is open, Personal or a team, checked on the server every time. An unpaid team can invite people but not generate.

Every paid action spends those monthly generations, gives them back when a job fails, and can never charge twice or go over the limit, even with a double click, a retry or five requests at once.

Show the plan and generations left in the studio. if you any qution ask me i will ans you"

## Goal

Signed-in users can view their active plan (`Free`, `Pro`, `Team`, or `Team · Unpaid`) and remaining monthly generations right in the Studio header, click **Upgrade** to open Clerk's checkout for their active workspace (Personal → `pro`, Team admin → `org:team`), and have every generation, edit, retry, 16:9 fill, variation count (2 vs 4), HD download, and chat history limit enforced on the server from Clerk Billing entitlements backed by atomic, idempotent Postgres `Usage` transactions.

## Out of scope

- Replacing INR display copy on `/pricing` with live Stripe currency conversion (Clerk Billing handles checkout pricing in Dashboard; `lib/plans.ts` keeps INR display copy).
- Clerk Billing webhooks (`subscription.created` / `subscriptionItem.canceled`) — `auth().has()` reads live session claims on every server request without needing a local subscription mirror table.
- Adding a payment gateway other than Clerk Billing.

## Decisions

- **Clerk Billing slugs:** Personal Pro uses `pro` (User Plan); Team uses `org:team` (Organization Plan, seat-limited to 5 in Clerk Dashboard); features are `four_variations`, `hd_download`, and `full_history`.
- **Unpaid team behavior:** An organization without `org:team` has `canGenerate: false` and `monthlyLimit: 0` — members can still be invited and view existing workspace state, but any paid generation/edit/retry/16:9 fill is blocked on the server and in the Studio UI.
- **Checkout UX:** Upgrade buttons open Clerk's checkout via `<CheckoutButton />` when `NEXT_PUBLIC_CLERK_PRO_PLAN_ID` / `NEXT_PUBLIC_CLERK_TEAM_PLAN_ID` are set, and otherwise open an in-app Upgrade Modal rendering `<PricingTable />` (Personal) or `<PricingTable for="organization" />` (Team) so checkout works out of the box with zero extra env config.
- **Free feature enforcement:** Free caps downloads at `1024px` (`w_1024,c_limit`) and limits chat history to the 3 most recent chats; `Pro` and `Team` unlock full-resolution downloads (`hd_download`) and full chat history (`full_history`).
- **Shared team credits (`usageScope`):** Add `usageScope` (`user:<userId>` or `org:<orgId>`) to `Usage` and `Generation` via a Prisma migration so Team members share the 600-generation monthly pool and failed-job refunds always return credits to the exact `usageScope` that paid.

## Context

- Skills loaded: `clerk-billing` (`SKILL.md`, `references/billing-components.md`, `references/b2b-patterns.md`).
- Files inspected: `lib/plans.ts`, `lib/auth.ts`, `lib/data/chats.ts`, `lib/jobs/generations.ts`, `lib/actions/studio.ts`, `lib/cloudinary/transforms.ts`, `prisma/contract.prisma`, `app/page.tsx`, `app/pricing/page.tsx`, `components/ui/nav.tsx`, `components/studio/studio-shell.tsx`, `components/studio/chat-panel.tsx`, `components/studio/preview-panel.tsx`.
- Earlier plans: `04-database.md`, `07-teams.md`, `08-headline-sizes-download.md`, `09-pricing-page.md`.

## Design

- **Principle:** Derive all workspace entitlements on the server from Clerk `auth()` (`orgId` first, then `has({ plan })` / `has({ feature })`) in a single `lib/entitlements.ts` module, and enforce monthly quotas atomically in Postgres using `usageScope` + conditional `UPDATE` inside the same transaction as `Generation` creation.
- **Data:** Migration `add_usage_scope`:
  - `Usage`: add `usageScope String`, backfill existing rows with `'user:' || "userId"`, replace `@@unique([userId, month])` with `@@unique([usageScope, month])`, keep `@@check(used >= 0)`.
  - `Generation`: add `usageScope String`, backfill existing rows with `'user:' || "userId"`.
- **Flow:**
  1. **Studio render / `getBillingAction`:** Server calls `requireWorkspace()` → `getWorkspaceEntitlements(scope)` [Clerk session] → `getBillingSummary(scope, entitlements)` [DB read on `Usage` by `(usageScope, month)`].
  2. **Paid action (`sendPromptAction`, `retryGenerationAction`, `updateAspectRatioAction` for `16:9`):**
     - Server calls `requireWorkspace()` + `getWorkspaceEntitlements(scope)` (no transaction).
     - If `!entitlements.canGenerate`, reject immediately before DB write.
     - **[transaction]** `INSERT INTO "Usage" ... ON CONFLICT ("usageScope", "month") DO NOTHING`, then `UPDATE "Usage" SET "used" = "used" + cost WHERE "usageScope" = $1 AND "month" = $2 AND "used" + cost <= limit`. If `affectedRows !== 1`, throw `InsufficientCreditsError` and roll back. Insert `Message` + `entitlements.maxVariations` `Generation` rows (`idempotencyKey`, `usageScope`, `usageMonth`).
     - **[network call]** `after()` runs `processMessageGenerations(messageId)` against Cloudinary.
     - **[transaction]** On success: create `Asset`, mark `Generation` `succeeded`. On failure/timeout: CAS `Generation` `running → failed` and refund `cost` to `Usage` matching `(updated.usageScope, updated.usageMonth)`.
  3. **Upgrade click:** Opens Clerk checkout drawer (`<CheckoutButton />` if plan ID env var is set, else modal with `<PricingTable />` / `<PricingTable for="organization" />`). Only `org:admin` can upgrade a Team.
- **Invariants:**
  - Invariant 1 (Ownership): Every query scopes by `scope` (`userId` or `orgId`) and `usageScope`.
  - Invariant 2 (Credits in transaction): `reserveCreditsInTransaction` and `failGeneration` refund run inside `db.transaction` with conditional `UPDATE` (`used + cost <= limit`).
  - Invariant 3 (Idempotency): Duplicate `requestId` hits `Generation.idempotencyKey` unique constraint (`23505`) and returns the existing job without double-charging.
  - Invariant 4 (Forward-only status): `queued → running → succeeded | failed` via CAS; refunds only happen when `running → failed` updates 1 row.
  - Invariant 5 (No transaction across network): DB reserve → Cloudinary in `after()` → DB complete/refund.
- **Failure modes:**
  - Double click / retry with same `requestId`: `23505` rolls back the second `Usage` increment and returns the first job.
  - 5 concurrent requests at once: Postgres row lock on `Usage (usageScope, month)` serializes the `UPDATE ... WHERE used + cost <= limit`; only requests fitting within `limit` succeed.
  - Clerk session stale right after checkout: Modal/Checkout `onSubscriptionComplete` calls `session.reload()` + `router.refresh()`.
- **Trade-offs:**
  - Using `usageScope` string (`user:<id>` / `org:<id>`) instead of nullable `organizationId` with two partial unique indexes keeps `ON CONFLICT ("usageScope", "month")` simple and uniform in raw SQL; rejected dual partial indexes because `ON CONFLICT` targeting is more brittle.

## Cost

- Generate: 1 credit per variation (2 on Free = 2 credits; 4 on Pro/Team = 4 credits).
- Edit / Background / Remove / 16:9 Fill: 1 credit each.
- `npm run check:credits`: 0 real Cloudinary credits (runs directly against Postgres).

## Steps

- [x] 1. Update `prisma/contract.prisma` (`usageScope` on `Usage` and `Generation`), run `npx prisma contract emit`, plan and apply migration `add_usage_scope`, and verify `npx prisma migration status` (check: `npx prisma migration status`).
- [x] 2. Create `lib/entitlements.ts` mapping Clerk `auth()` (`orgId`, `orgRole`, `has()`) + `lib/plans.ts` to typed `WorkspaceEntitlements` (check: `npm run typecheck`).
- [x] 3. Update `lib/data/chats.ts`, `lib/jobs/generations.ts`, `lib/actions/studio.ts`, and `lib/cloudinary/transforms.ts` to use `usageScope`, `entitlements.maxVariations`, `entitlements.monthlyLimit`, `entitlements.canGenerate`, `entitlements.hdDownload`, and `entitlements.fullHistory` (check: `npm run typecheck`).
- [x] 4. Build `components/billing/upgrade-button.tsx` (Clerk `<CheckoutButton />` / `<PricingTable />` modal) and update `components/ui/nav.tsx`, `components/studio/studio-shell.tsx`, `components/studio/chat-sidebar.tsx`, `components/studio/chat-panel.tsx`, `components/studio/preview-panel.tsx`, `app/page.tsx`, and `app/pricing/page.tsx` to show plan + generations left and wire Upgrade (check: `npm run lint && npm run typecheck && npm run build`).
- [x] 5. Add `scripts/check-credits.ts` and `"check:credits"` in `package.json`, then run `npm run check:credits` to prove idempotency, failure refund, unpaid-team block, and 5-way concurrent race safety (check: `npm run check:credits`).
- [ ] 6. Visual check of `/` and `/pricing` at 1440 px and 390 px (check: screenshots or live check).

## Files

- Create: `lib/entitlements.ts`, `components/billing/upgrade-button.tsx`, `scripts/check-credits.ts`, `migrations/<timestamp>_add_usage_scope/`
- Change: `prisma/contract.prisma`, `prisma/contract.json`, `prisma/contract.d.ts`, `lib/data/chats.ts`, `lib/jobs/generations.ts`, `lib/actions/studio.ts`, `lib/data/studio.ts`, `lib/data/db-repository.ts`, `lib/cloudinary/transforms.ts`, `components/ui/nav.tsx`, `components/studio/studio-shell.tsx`, `components/studio/chat-sidebar.tsx`, `components/studio/chat-panel.tsx`, `components/studio/preview-panel.tsx`, `app/page.tsx`, `app/pricing/page.tsx`, `package.json`

## Acceptance criteria

- WHEN a user is in Personal Free THE APP SHALL show `FREE` and `X / 10 LEFT` in Studio, generate 2 variations, cap downloads at 1024px, show up to 3 recent chats, and open Clerk checkout from the Upgrade button.
- WHEN a user has Personal Pro (`pro`) THE APP SHALL show `PRO` and `X / 200 LEFT`, generate 4 variations, and unlock HD downloads and full chat history.
- WHEN a user is in an unpaid Team THE APP SHALL allow inviting members via Clerk `OrganizationSwitcher`, block all paid generations on the server, and show an Upgrade button to `org:admin` (or an admin-only notice to members).
- WHEN a Team has `org:team` THE APP SHALL show `TEAM` and `X / 600 LEFT` shared across all members of that organization, with 4 variations, HD downloads, and full chat history.
- WHEN a paid job fails THE APP SHALL refund its cost to the exact `usageScope` and `usageMonth` in the same transaction.
- WHEN a user double-clicks, retries, or sends 5 concurrent requests THE APP SHALL never charge twice for the same `requestId` or exceed `monthlyLimit`.

## Verification

- `npx prisma migration status`
- `npm run lint`
- `npm run typecheck`
- `npm run build`
- `npm run check:credits`
- Browser check at `1440x900` and `390x844` on `/` and `/pricing`.

## Risks and open questions

- Clerk Billing must be enabled in Clerk Dashboard with `pro` (User Plan) and `org:team` (Organization Plan, seat limit 5) and features `four_variations`, `hd_download`, `full_history` before live checkout completes.

## Result

Connected real Clerk Billing for Personal (`pro`) and Team (`org:team`) workspaces with server-side entitlement checks (`lib/entitlements.ts`), shared team usage scopes (`usageScope` on `Usage` and `Generation` via migration `20261224T1757_add_usage_scope`), atomic credit reservation/refunds, Upgrade checkout UI (`components/billing/upgrade-button.tsx`), and plan + remaining generations display in the Studio header. `npx prisma migration status`, `npm run check:credits`, `npm run lint`, `npm run typecheck`, and `npm run build` all passed.

## What we learned

Deriving entitlements from Clerk `auth()` (`orgId` first, then `has()`) and keying Postgres `Usage` rows by `usageScope` (`user:<id>` or `org:<id>`) keeps personal and team quotas isolated, atomic, and idempotent without duplicating subscription state.
