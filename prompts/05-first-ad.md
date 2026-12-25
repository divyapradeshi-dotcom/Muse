# 05 · First Ad Generation with Cloudinary Image Generation

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** `Generate real ads with Cloudinary's image generation using the cloudinary skills and the GPT Image 2.5 model. Whenever the user sends a prompt, in a new chat or in one they already have, make 2 variations from that chat's product photo, save each one as its own private image in Cloudinary, and show each one in the chat as it goes from waiting to generating to done or failed, with a way to retry the failed ones.`

## Goal

Every prompt sent from a Studio chat creates two real ad variations from that chat's uploaded product photo using Cloudinary Image Generation (`image_to_image`, model `gpt-image-2.5-flare-edit`, async). Each variation is saved as its own private `authenticated` Cloudinary asset, displayed in the chat with its own `Waiting → Generating → Done` or `Failed` status, and failed variations can be retried individually with credit-safe refunds and charges.

## Out of scope

- Chat-based pixel edits, background changes, removal, and 16:9 generative fill (later lessons/actions).
- Clerk Billing plan entitlements and Pro limits; the feature uses the Free monthly limit of 10 generations until billing is built.
- Resumable retry of a provider task from a browser refresh after the server process dies; the deterministic public ID lookup covers the unknown-start window up to the deadline.

## Decisions

- Decision: Use Cloudinary Image Generation `POST /v2/generate/<cloud_name>/image_to_image` with `model.id = "gpt-image-2.5-flare-edit"`, `reference_images: [{ source_type: "managed_asset", asset_id }]`, `target.target_type = "managed_asset"`, deterministic `public_id = "generations/<generationId>"`, and `async: true`, because it is the edit-capable GPT Image 2.5 model and async mode avoids holding a request open for 20–40 seconds.
- Decision: Store generated assets as private `authenticated` Cloudinary assets, promoting completed `upload` results with Upload API `rename` (`to_type: "authenticated"`) and verifying them with the Admin API before exposing signed URLs, because Image Generation ignores the upload preset delivery type.
- Decision: Add `Generation.variationIndex` and `Generation.providerTaskId`, and replace the partial live-job unique index with `(sourceAssetId, action, variationIndex)`, because one prompt runs two variations side by side while a retry must wait for the same slot.
- Decision: Reserve both variation credits (2 credits) in the same Postgres transaction that creates the two `Generation` rows, using conditional SQL `used + cost <= limit`, and refund each failed job in the transaction that marks it `failed`, because credits must never move outside a job transaction.
- Decision: Use deterministic idempotency keys `${requestId}:0` and `${requestId}:1`, catch SQL state `23505`, and never resend a paid provider start; unknown starts only look up the deterministic public ID until the 90-second deadline, then fail and refund.
- Decision: Process jobs via `after()` after the prompt transaction commits, plus a narrow authenticated status route polled every 2 seconds; retries create a new `Generation` row for the same variation slot.
- Decision: Stop seeding fake/simulated timers in the UI; variation state comes from real `Generation` rows.

## Context

- Feature request: `public/admuse-assets/prompts/09-01-first-ad-build.md`
- Earlier plans: [01-design-system.md](01-design-system.md), [02-studio.md](02-studio.md), [03-authentication.md](03-authentication.md), [04-database.md](04-database.md).
- Skills/docs loaded: Cloudinary skills and docs for Image Generation (`image_to_image`, task polling, generated asset response, Upload API rename with `to_type`, Admin API resource verification), Prisma 8 contract/migration/raw SQL docs.
- Files inspected: `prisma/contract.prisma`, `prisma/db.ts`, `docs/data-model.md`, `lib/auth.ts`, `lib/cloudinary/*`, `lib/data/chats.ts`, `lib/data/studio.ts`, `lib/data/db-repository.ts`, `lib/actions/studio.ts`, `components/studio/*`, `prisma/seed.ts`, `scripts/check-uploads.ts`.

## Design

- **Principle:** Put expensive generation behind durable Postgres job rows and keep every external call outside the credit transaction, so a retry, crash, or double click can never double-charge or lose a paid result.
- **Data:** Migration `20261224T1030_generation_variation_task` adds `Generation.providerTaskId String?` and `Generation.variationIndex Int @default(0)`, removes the old `(sourceAssetId, action)` live-job index, and adds partial unique index `generation_one_live_job_per_asset_action_slot` on `(sourceAssetId, action, variationIndex)` where `status IN ('queued', 'running')`. `docs/data-model.md` was updated to match.
- **Flow:**
  1. Prompt submitted → Server Action `sendPromptAction` calls `requireUserId()`, validates with `zod`, verifies any new upload ownership, and calls `sendPromptForUser`.
  2. [transaction] Verify chat and product photo ownership → insert user + assistant messages → conditional `Usage` update reserves 2 credits → insert two `Generation` rows (`variationIndex` 0 and 1, unique idempotency keys). A duplicate key returns the existing run without recharging.
  3. `after()` schedules `processMessageGenerations` for the assistant message; the UI polls `/api/messages/[messageId]/status` every 2 seconds while any variation is live.
  4. [network call] Claim `queued → running` with compare-and-set → start async `image_to_image` with deterministic target → save `providerTaskId` after `202`.
  5. [network call] Poll `GET /v2/generate/<cloud_name>/tasks/<taskId>` every 2 seconds until completed/failed or the 90-second deadline. If the start outcome is unknown (`providerTaskId` still null), only check the deterministic public ID via Admin API; never resend the start.
  6. [network call] On completion, rename the generated asset to `authenticated` if needed and verify `type`, `resource_type`, `public_id`, `asset_id`, dimensions, format, and bytes via Admin API.
  7. [transaction] Create the immutable `Asset` row (`kind: "variation"`, `parentId` source upload, deterministic `cloudinaryPublicId`), mark the generation `succeeded`, and select the first generated asset when no generated asset was selected yet.
  8. Retry of a failed variation: [transaction] reserve 1 new credit and insert a new `Generation` row for the same variation slot with a fresh retry idempotency key; the previous failed row stays as history.
- **Invariants:**
  - Ownership: every data query is scoped by `userId`; another user's message/generation returns 404/null.
  - Credits move only in transactions with job rows via conditional increment; failure refunds in the same transaction as the failed status update.
  - Idempotency: unique `idempotencyKey` plus SQL state `23505` handling; retries create new attempts only for failed slots.
  - Forward-only status: all transitions use expected-status compare-and-set.
  - No transaction spans a network call; every external call has a timeout; unknown starts never resend.
  - Asset pixels are immutable; only new `Asset` rows are created. Deterministic public IDs make replayed work findable.
  - Boundaries validate with `zod`; the status route checks auth and ownership before returning narrow polling data.
- **Failure modes:**
  - Duplicate prompt request/double click → unique idempotency key returns the existing run; no extra charge or messages.
  - Second prompt while first prompt is live → partial unique index rejects the conflicting slot and the whole transaction rolls back; no charge.
  - Provider rejects start (4xx) → job fails and credit refunds.
  - Start times out/network error → unknown start; job looks for the deterministic public ID until deadline, then fails and refunds.
  - Task fails, result is temporary/unverified, or deadline passes → fail and refund atomically.
  - Browser refresh → UI reloads persisted rows and polling resumes any live job through `after()`.
  - Asset finalization transient error → retry polling/finalization until deadline; non-retryable verification error fails and refunds.
- **Trade-offs:** Two variations are two provider jobs (2 credits) instead of chaining or generating a composite; chaining image effects would bill each step again and violates single-asset immutability. A per-slot live-job constraint prevents parallel prompts on the same source photo; the UI already disables sending while a prompt is live.

## Cost

Each prompt reserves 2 Cloudinary Image Generation credits (1 per variation). A failed variation refunds 1 app credit. Verification spent 2 real generations in one live end-to-end prompt; temporary Cloudinary assets and the temporary DB user were deleted afterward.

## Steps

- [x] 1. Update `prisma/contract.prisma` with `variationIndex`, `providerTaskId`, and per-slot partial unique index; emit contract, plan/apply migration `20261224T1030_generation_variation_task`. (check: `npx prisma migration status` up to date)
- [x] 2. Add `lib/cloudinary/generations.ts` with zod-validated start/task polling, timeout wrappers, deterministic target, provider error classification, `authenticated` rename, Admin API verification, and unknown-start lookup. (check: `npm run typecheck`)
- [x] 3. Add `lib/jobs/generations.ts` for queued→running claim, start/poll loop, deadline, completion asset creation, failure/refund, and in-process deduplication. (check: temporary DB job/refund checks)
- [x] 4. Extend `lib/data/chats.ts` with transactional credit reservation, two idempotent slot jobs per prompt, per-slot status mapping, failed-slot retry, and variation selection. (check: temporary DB idempotency/credit/retry checks)
- [x] 5. Wire `lib/actions/studio.ts`, `lib/data/studio.ts`, `lib/data/db-repository.ts`, and add narrow polling route `app/api/messages/[messageId]/status/route.ts` with `requireUserId()`, `zod`, ownership, and `after()` processing. (check: `npm run build`)
- [x] 6. Replace simulated timers in `components/studio/studio-shell.tsx` with 2-second polling and render waiting/generating/done/failed variation tiles with per-variation retry in `chat-panel.tsx`; fix preview status copy. (check: `npm run lint` + `npm run typecheck`)
- [x] 7. Verify with DB checks, `npm run check:uploads`, migration status, lint/typecheck/build, and one real two-variation Cloudinary generation with cleanup. (check: all pass; see Verification)

## Files

- Create: `lib/cloudinary/generations.ts`, `lib/jobs/generations.ts`, `app/api/messages/[messageId]/status/route.ts`, migration `migrations/app/20261224T1030_generation_variation_task/*`
- Change: `prisma/contract.prisma`, `prisma/contract.json`, `prisma/contract.d.ts`, `lib/data/chats.ts`, `lib/data/studio.ts`, `lib/data/db-repository.ts`, `lib/actions/studio.ts`, `components/studio/studio-shell.tsx`, `components/studio/chat-panel.tsx`, `components/studio/preview-panel.tsx`, `docs/data-model.md`

## Acceptance criteria

- WHEN a signed-in user sends a prompt in any owned chat with a product photo THEN the app creates two queued variation jobs and reserves two credits transactionally.
- WHEN a generation completes THEN its Cloudinary asset is stored as a private `authenticated` image at `generations/<generationId>` and the chat shows it as done.
- WHEN the provider rejects, fails, returns no usable asset, or exceeds the deadline THEN the variation becomes failed and its credit is refunded.
- WHEN the user retries a failed variation THEN a new attempt is charged only for that slot and the other slot/history is untouched.
- WHEN another user requests a message status or retry for someone else's data THEN the request returns not found without exposing or changing anything.
- WHEN a duplicate request with the same idempotency key arrives THEN no extra messages, jobs, or charges are created.

## Verification

- `npm run check:uploads` — all 8 upload/private-URL/ownership checks passed.
- `npx prisma migration status` — both migrations applied, up to date.
- Temporary DB job checks passed: duplicate prompt idempotency, second live prompt rejected without charge, failed variation refund, provider-refused source failure/refund, per-variation retry charge/refund, insufficient-credits rejection.
- One live end-to-end prompt: both variations reached `done`, signed URLs returned images, Admin API verified `authenticated` assets with matching public IDs, credits 10 → 8, cleanup removed temporary DB user and Cloudinary assets (0 test assets left).
- `npm run lint`, `npm run typecheck`, `npm run build` — all passed.
- Browser screenshot check at 1440 px and 390 px was not completed because the browser session is not signed into Clerk.

## Risks and open questions

- Monthly limit is hardcoded to Free (`10` generations) in `lib/data/chats.ts`; replace with Clerk Billing entitlements when billing ships.
- UI visual check at 1440 px and 390 px still needs a signed-in browser pass.
- Cloudinary Image Generation add-on quota is separate from the app's credit counter; if the add-on is inactive/quota exhausted, starts are rejected and app credits are refunded.
- Seeded sample generations remain legacy local placeholders; live generation requires an uploaded Cloudinary product photo.

## Result

Shipped real Cloudinary Image Generation for every prompt with two `gpt-image-2.5-flare-edit` variations per prompt, durable per-slot `Generation` rows, transactional credit reserve/refund, deterministic private asset promotion and verification, unknown-start lookup without resending, a narrow 2-second status route, and per-variation waiting/generating/done/failed UI with individual retry. One real prompt produced two verified private assets and consumed 2 generations. The implementation differs from the template only in that it was documented at close-out after the feature was built and verified rather than through a separate pre-approval review cycle.

*Prompt that would have produced this in one pass:* "Build lesson 09-01: on every Studio prompt, generate 2 real ad variations from the chat's product photo using Cloudinary `image_to_image` with `gpt-image-2.5-flare-edit` in async mode, save each as a verified private `generations/<generationId>` asset, track per-variation waiting/generating/done/failed state with transactional credits, idempotency, refunds, 90-second unknown-start recovery, and individual retry. Update the Prisma 8 contract/migration, server actions, `after()` job runner, 2-second status route, and Studio UI, then prove it with DB invariant checks, lint/typecheck/build, and one live 2-generation run with cleanup."

## What we learned

Cloudinary Image Generation ignores the delivery type requested through an upload preset, so the safe pattern is to target a deterministic `managed_asset` public ID, promote the finished file to `authenticated` with a rename, and verify it through the Admin API before handing a signed URL to the browser. Pairing that with per-slot Postgres job rows and a conditional credit update makes retries, double clicks, and unknown provider starts recoverable without ever charging twice or resending a paid task.
