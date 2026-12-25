# 06 · Edits as Versions

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Make the Edit, Background and Remove pills work on the selected ad using the cloudinary skills. Every edit saves a new version linked to the one it came from, so the user can go back to any version and keep editing from there."

## Goal

A signed-in user can select any generated ad version in a chat, arm **EDIT**, **BACKGROUND**, or **REMOVE** in the composer, type a prompt, and send. Sending creates exactly one new immutable version from the currently selected version, saves its pixels as a new private `authenticated` Cloudinary asset, links it to its parent through `Asset.parentId`, charges 1 app credit, and shows it in a horizontal version strip with a version and parent label. Clicking any version selects it, and the next edit branches from whichever version is selected.

## Out of scope

- 16:9 fill, changing headline rendering into baked pixels, or changing crop/download behavior. The preview panel's existing **EDIT** button is only renamed to **HEADLINE**.
- Editing the raw uploaded product photo, seeded sample chats, or local sample assets. Only real generated versions (Cloudinary-backed `variation`, `edit`, or `fill_16_9` assets) can be edited.
- Region-based remove, multi-prompt remove, or exposing Cloudinary's `multiple` / `remove-shadow` flags. Remove sends the user's prompt as one remove prompt.
- Version deletion, renaming, undo, side-by-side comparison, or a tree visualization. The strip and parent labels replace the flat thumbnail list; the database keeps full lineage for a future tree.
- Clerk Billing plan limits or changing the Free monthly limit of 10 generations.
- A database schema change. `MessageAction`, `GenerationAction`, `AssetKind`, `Asset.parentId`, and the partial live-job index already support this feature.

## Decisions

- **Provider mix:** Edit uses Cloudinary Image Generation (`image_to_image`, model `gpt-image-2.5-flare-edit`, async) with the selected version as the managed reference asset. Background uses `e_gen_background_replace:prompt_<encoded prompt>`. Remove uses `e_gen_remove:prompt_<encoded prompt>`. This follows the user's chosen Cloudinary mix and each effect's intended job.
- **Arm, then send:** The composer row becomes **GENERATE**, **EDIT**, **BACKGROUND**, **REMOVE**, **RESIZE**, **NEW CHAT**. Clicking an edit pill arms it and focuses the prompt input; clicking again disarms it. Sending with a pill armed runs that action on the selected version. A successful send disarms the pill. The preview bar's **EDIT** is renamed **HEADLINE** so headline editing is unambiguous.
- **Version strip:** The preview panel's thumbnail grid becomes a horizontal scrollable strip containing every generated version (originals plus edits) in creation order. Each item shows its version number, action, and parent. The active version has a small caption such as `V3 · Edit · from V1`. Clicking an item selects it, and the next edit uses it as `sourceAssetId` and `parentId`.
- **Editable source:** An edit action requires `Chat.selectedAssetId` to point to an owned, real Cloudinary asset that is not `kind = upload`. The UI disables the three pills otherwise and the server rejects the request before charging. This prevents running AI on seeded local placeholders and keeps "edits on ads" distinct from generating from a product photo.
- **Prompt encoding:** Transformation prompts are UTF-8 percent-encoded as a URL component before being placed after `prompt_`, including spaces (`%20`), `%`, `,`, `;`, `:`, `/`, parentheses, and `_`. This prevents user text such as commas or semicolons from becoming transformation delimiters. `gen_background_replace` and `gen_remove` are called without a seed, `multiple`, or `remove-shadow` flag; the user's text says what to remove, including a shadow when intended.
- **Save path:** Background and Remove are rendered from a deterministic signed delivery URL built only from the parent asset's public id and one effect, fetched server-side, then uploaded as a new standalone `authenticated` asset at `generations/<generationId>`. The transformation URL is never stored in the database, returned to the browser, or chained with another effect. The saved result is a normal source for the next edit.
- **No eager `explicit`:** Cloudinary's `explicit` eager call processes and counts the transformation even when an identical derived asset already exists. Requesting the exact signed transformation URL on demand lets Cloudinary cache the derived result, and a retry of the same URL can reuse that cached result. A `423` while the derived version is generating is treated as pending and retried on the same URL.
- **Deterministic target checked first:** Every standalone result lives at `generations/<generationId>`. Before requesting a Background or Remove transformation, the worker checks that target through the Admin API. If a previous run already uploaded it but died before committing the database, the worker verifies and completes from the existing target without requesting the transformation again.
- **Cost and idempotency:** Each action reserves 1 credit in the transaction that creates one user message, one assistant message, and one `Generation` row with `variationIndex = 0` and a unique idempotency key. Retrying a failed job creates a new generation row and reserves 1 new credit only after the old row is failed and refunded. A duplicate request returns the existing run without charging.
- **Auto-selection:** When an edit action succeeds, the new version becomes `Chat.selectedAssetId` if the user is still on the source version (or on the upload/no selection). If the user deliberately switched to another version while the job ran, their selection is left alone; the new version still appears in the strip.
- **No schema migration:** `MessageAction` and `GenerationAction` already include `edit`, `background`, and `remove`; `AssetKind` already has `edit`; `Asset.parentId` records lineage; the partial unique index already allows one live job per `(sourceAssetId, action, variationIndex)`. Version labels are cheap derived presentation data.

## Context

- Feature request: `public/admuse-assets/prompts/10-01-edits-as-versions-build.md`.
- Manual test sequence: `public/admuse-assets/prompts/10-02-edits-as-versions-test-sequence.md` (Edit "darker background, blue lighting", Background "white marble and soft flowers", Remove "the shadow on the left", then click between versions).
- Earlier plans: [01-design-system.md](01-design-system.md), [02-studio.md](02-studio.md), [03-authentication.md](03-authentication.md), [04-database.md](04-database.md), [05-first-ad.md](05-first-ad.md).
- Skills loaded: `cloudinary-docs`, `cloudinary-transformations`, `cloudinary-upload`, `cloudinary-next`.
- Cloudinary docs read:
  - https://cloudinary.com/documentation/image_generation_api_reference
  - https://cloudinary.com/documentation/generative_ai_transformations
  - https://cloudinary.com/documentation/generative_background_replace
  - https://cloudinary.com/documentation/generative_remove
  - https://cloudinary.com/documentation/transformation_reference_e_effect_gen_background_replace
  - https://cloudinary.com/documentation/transformation_reference_e_effect_gen_remove
  - https://cloudinary.com/documentation/eager_and_incoming_transformations
  - https://cloudinary.com/documentation/transformation_counts
  - https://cloudinary.com/documentation/control_access_to_media
- Files inspected: `prisma/contract.prisma`, `docs/data-model.md`, `lib/cloudinary/generations.ts`, `lib/cloudinary/uploads.ts`, `lib/cloudinary/client.ts`, `lib/jobs/generations.ts`, `lib/data/chats.ts`, `lib/data/studio.ts`, `lib/data/db-repository.ts`, `lib/actions/studio.ts`, `components/studio/studio-shell.tsx`, `components/studio/chat-panel.tsx`, `components/studio/preview-panel.tsx`, `app/api/messages/[messageId]/status/route.ts`, `prompts/05-first-ad.md`.

## Design

- **Principle:** Treat every AI edit as a durable one-result job: reserve one credit and write the job first, run the provider outside the transaction against deterministic targets, then commit one new immutable version (or fail and refund). The user-facing version strip is only a projection of `Asset.parentId` plus each output's `Generation.action`.

- **Data:** No migration, no new table, no new column. Existing values used:
  - `Message.action` and `Message.inputAssetId` record the action and selected source version.
  - `Generation.action` (`edit` / `background` / `remove`), `sourceAssetId`, `cost = 1`, `variationIndex = 0`, and `status`.
  - `Asset.kind = edit`, `parentId = sourceAssetId`, `cloudinaryPublicId = generations/<generationId>`, `cloudinaryAssetId`, dimensions, format, bytes.
  - `Chat.selectedAssetId` holds the selected version and determines the next edit's source.
  - Partial unique index `generation_one_live_job_per_asset_action_slot` prevents a second live job for the same source version, action, and slot.
  - Read model additions only: version metadata (`action`, `kind`, `parentId`, `versionLabel`, `parentVersionLabel`, `isEditable`) on `StudioAsset`, and `action` on `StudioVariation`.
  - Version labels are derived in `mapChatsWithRelations`: non-upload assets in creation order are `V1..Vn`; roots are `Vn · Original`; edits use the output generation's action (`Vn · Edit`, `Vn · Background`, `Vn · Remove`) and `from V<parent>` when the parent is another version. Seeded assets without generations fall back to `Original`.

- **Flow:**
  1. **Arm and submit (UI).** User selects a version, clicks EDIT / BACKGROUND / REMOVE, types a prompt, and sends. Arming clears any staged product upload and disables the attach button; edit actions always use the selected version, never a new upload. The form passes `mode` (`generate` default, or `edit` / `background` / `remove`) to `sendPromptAction`. Empty prompts and prompts over 500 characters are rejected.
  2. **Action boundary.** `sendPromptAction` in `lib/actions/studio.ts` calls `requireUserId()`, validates input with zod (including the four modes and 1–500-character prompt), rejects an attached upload for non-generate modes, and calls `sendPromptForUser`.
  3. **[transaction] Reserve and enqueue.** Inside one transaction: verify the owned chat; for an edit action load `Chat.selectedAssetId` scoped by `userId`, require it to be a real, non-upload asset, and use it as the source; create the user `Message` (`action`, prompt, `inputAssetId`) and assistant `Message` (`action`, action-specific status copy); conditionally reserve 1 credit in `Usage` (`used + 1 <= limit`); create one `Generation` (`action`, `sourceAssetId`, `status: queued`, `cost: 1`, `variationIndex: 0`, `idempotencyKey: <requestId>:0`, `usageMonth`); update `Chat.updatedAt` without changing selection or title. Duplicate idempotency key returns the existing run without charging; any other unique conflict (a live job for the same source/action/slot) rolls back the whole transaction and charges nothing.
  4. **Schedule worker.** After the transaction, `after()` runs `processMessageGenerations` and the browser polls `/api/messages/[messageId]/status` every 2 seconds (existing narrow route, unchanged). The status route triggers the same worker while the job is queued or running.
  5. **[network call] Claim and generate.** Worker claims `queued → running` with compare-and-set and records `startedAt`, using the existing 90-second deadline.
     - **Edit:** start `image_to_image` with the selected asset's `cloudinaryAssetId`, async target `generations/<generationId>`, and an edit prompt that wraps the user's instruction with "keep the product recognizable and faithful to the reference photo". Poll `/tasks/<taskId>`; if the start outcome is unknown, only look up the deterministic target and never resend the paid start. Promote to `authenticated` and verify with the Admin API as the existing Generate path does.
     - **Background / Remove:** build `effect = gen_background_replace:prompt_<encoded>` or `gen_remove:prompt_<encoded>`. Build one signed `authenticated` URL for the source asset with that effect and no other transformation (no `f_auto`, width, format, or quality changes). Check the deterministic target public id with the Admin API first. If absent, request the signed URL with a per-request timeout of 20 seconds and retry the exact same URL on `423`, `429`, `5xx`, or network timeout every 2 seconds until the 90-second deadline. Other `4xx` responses are non-retryable failures. A `200` must be an image (`image/jpeg`, `image/png`, or `image/webp`), non-empty, and at most 25 MB.
  6. **[network call] Save the rendered result.** Upload the fetched bytes through Cloudinary's Upload API to `public_id = generations/<generationId>` with `type: authenticated`, `resource_type: image`, `overwrite: false`, and no transformation. The SDK call is wrapped in our own timeout. If the upload times out, conflicts, or its response is uncertain, look up the deterministic target through the Admin API: if it exists, verify it and proceed; otherwise retry the upload until the deadline. Verify `type`, `resource_type`, public id, asset id, positive dimensions, format, and bytes before committing. No Cloudinary transformation URL is passed to the client or persisted.
  7. **[transaction] Complete.** Create the immutable `Asset` (`kind: edit`, `parentId: sourceAssetId`, deterministic `cloudinaryPublicId`, verified metadata, `headlineText: null`), mark the generation `succeeded` with `outputAssetId` using compare-and-set on `running`, and update selection: for edit actions select the new asset when the chat is still on the source asset (or upload/null); for generate keep the existing first-variation selection behavior. Update `Chat.updatedAt`.
  8. **[transaction] Failure and retry.** Non-retryable provider/verification errors, deadline expiry, or exhausted retries mark the generation `failed` and refund its 1 credit in the same transaction. The existing per-tile Retry calls `retryVariationForUser`, which creates a new `Generation` row for the same source/action/slot with a fresh idempotency key and reserves 1 new credit only after the previous attempt is failed.
  9. **Version projection.** `getChatForUser` / `listChatsForUser` return all non-upload versions with their labels and parent labels; the preview shows the selected version and the strip; chat tiles for the job show waiting/generating/done/failed and allow selecting the result or retrying a failure.

- **UI design:**
  - **Composer (`components/studio/chat-panel.tsx`):** add `EDIT`, `BACKGROUND`, and `REMOVE` pills next to `GENERATE` using lucide icons (`Pencil`, `Palette`, `Eraser`). Armed pill uses existing tokens (`border-teal`, `bg-mint`, `ring-teal/35`) and `aria-pressed`; unarmed uses the existing secondary `Button` style. Placeholder changes per armed action: "Describe the edit…", "Describe the new background…", "What should be removed?". `GENERATE` disarms and sends the generic generate flow; sending while armed passes that mode. Pills are disabled while busy, uploading, or when the selected asset is not editable. Add a short inline hint when the selected asset is a sample or raw upload explaining that a generated ad version is required.
  - **Version strip (`components/studio/preview-panel.tsx`):** replace the 3-column variation grid with a horizontal `overflow-x-auto` strip of fixed-width thumbnail cards (about 76 px), each with a `V<n>` badge, an action sublabel (`Original`, `Edit`, `Background`, `Remove`), and a parent line (`from V<m>`). Selected card uses the existing teal ring; inactive cards use the existing border. Above the strip, show a small active-version caption, for example `V3 · Edit · from V1`. Upload-only fallback stays as the product preview and is not listed as a version. The strip is visible after there is at least one generated version, scrolls horizontally on mobile, and does not overflow at 390 px or 1440 px.
  - **Headline button:** rename the bottom preview bar's `EDIT` label (and its accessible name) to `HEADLINE`; keep its icon and behavior.
  - **Chat and preview status copy:** message bubbles show a compact action label for edit actions; waiting/generating/failed copy in the preview and tiles names the action ("Applying edit", "Replacing background", "Removing element") instead of always "Generating ad". Failed action tiles keep the existing Retry control and refund wording. All colors, type, and radii come from `app/globals.css` tokens.

- **Invariants:**
  - **Ownership:** chat, selected source asset, generation, retry, and selection queries all filter by `userId`; foreign users get not found/null.
  - **Credits in a transaction:** the 1-credit conditional increment and `Generation` row are created together; failure refund is in the same transaction as the `failed` transition.
  - **Idempotency:** unique `idempotencyKey`, SQL state `23505` handling, and duplicate requests return the existing run; retries only create new attempts for failed jobs.
  - **Forward-only status:** `queued → running → succeeded | failed` transitions use expected-status compare-and-set.
  - **No transaction across a network call:** transaction, Cloudinary work, then transaction.
  - **Immutable pixels:** every edit creates a new `Asset` with `parentId`; no source or existing version is mutated. Only `Chat.selectedAssetId` changes in place.
  - **Derive cheap, store expensive:** version labels and captions are derived; each AI effect runs once as a job and the saved result is stored. One live job per source/action/slot is enforced.
  - **Deterministic public ids:** results live at `generations/<generationId>` and are checked before re-running provider work.
  - **Validation:** zod validates action input, prompts, provider responses, Admin API asset metadata, and fetch content.
  - **Timeouts and safe retries:** every external call has a timeout; Edit never resends an unknown paid start; Background/Remove retry only the exact same cached transformation URL and idempotent uploads.

- **Failure modes:**
  - Duplicate submit/double click with the same request id → returns existing run; no second message, job, or charge.
  - Second request with a new id while the same source/action job is live → partial unique index rolls back the transaction; no charge.
  - No selected version, raw upload selected, local sample, insufficient credits, or upload attached to an edit action → rejected before any charge or job.
  - Edit provider rejects start (4xx) or task fails → generation fails and refunds.
  - Edit start times out/unknown → only deterministic target lookup until deadline; never resend.
  - Background/Remove `423` while derived version renders → retry same URL; if deadline passes, fail and refund.
  - Background/Remove `4xx` (for example transparent input on Remove, missing source) → fail and refund without retrying.
  - Fetch succeeds but upload times out/crashes before DB commit → next runner checks the deterministic target, verifies the existing authenticated asset, and completes without re-requesting the transformation.
  - Upload itself fails permanently or deadline passes → fail and refund; a stray deterministic asset is not linked to any row.
  - Server dies before `after()` runs → the browser's 2-second status poll sees the live row and schedules the worker again.
  - User switches versions while a job runs → completion still creates the new version with the original source as parent, but does not steal the user's current selection.

- **Trade-offs:**
  - **Chosen:** on-demand signed transformation URL fetched server-side, then upload bytes as a new authenticated asset. **Strongest rejected:** calling `uploader.explicit` with eager transformations, which is fewer steps but bills even when an identical derived asset exists (documented by Cloudinary), making timeout/crash retries unsafe. **Also rejected:** letting the browser load the AI transformation URL directly, because that exposes an unsigned/billable derived URL, chains effects on AI assets, and does not create an immutable standalone version; and using Image Generation for Background/Remove, because the user chose each Cloudinary effect for its intended job.
  - **Chosen:** one simple version strip in creation order. **Strongest rejected:** a branching version tree UI; it is more visual but heavier on mobile and unnecessary while the database already stores the full lineage.

## Cost

- **App credits:** Generate remains 2 credits (2 variations). Edit, Background, and Remove each reserve 1 credit per attempt; a failed attempt refunds 1 and a retry reserves a new 1 only after the failure.
- **Cloudinary:** Edit uses one Image Generation (`gpt-image-2.5-flare-edit`). Background Replace counts 230 transformations; Remove counts 50 transformations per the Cloudinary special-effect table. Re-requesting the same exact transformation URL is cached; each successful result is uploaded once as a new asset.
- **Plan verification budget:** 3 real Cloudinary AI actions — one Edit Image Generation, one Background Replace, and one Remove — on a temporary DB user with a free uploaded fixture asset as the starting version (no extra base generation). Cleanup removes the temporary rows and Cloudinary assets afterward. The user's manual test uses their existing ad and spends up to 3 actions. Any extra live retry or fourth action requires asking first.

## Steps

- [x] 1. Add `lib/cloudinary/edits.ts` with safe transformation prompt encoding, `gen_background_replace` / `gen_remove` effect builders, deterministic signed URL construction, target pre-check, `423`/transient-aware fetch with timeouts, and authenticated upload + Admin API verification at `generations/<generationId>`. (check: `npm run typecheck` and a small unit assertion of generated effect strings/URLs with spaces, commas, semicolons, slashes, parentheses, and percent signs)
- [x] 2. Extend `lib/jobs/generations.ts` to dispatch by `Generation.action`: Edit uses Image Generation with the edit prompt; Background/Remove use the new materialization path; keep the 90-second deadline, forward-only status, failure/refund, and deterministic recovery. Update completion selection for edit actions. (check: `npm run typecheck` plus temporary DB checks for provider-refused source failure/refund and status compare-and-set)
- [x] 3. Extend `lib/data/chats.ts` with action-aware `sendPromptForUser` (source validation, action messages, 1-credit reservation, single generation row, duplicate handling), action-aware status/version projection, and parent/version labels on `StudioAsset`/`StudioVariation`. Extend `lib/actions/studio.ts` zod mode/action validation and `lib/data/studio.ts` + repository/mock types. (check: `npm run typecheck`)
- [x] 4. Add `scripts/check-edits.ts` and `npm run check:edits` to prove ownership, no-charge validation errors, 1-credit reservation, duplicate idempotency, concurrent same-source/action race rollback, failed generation refund and retry, selection lineage, and branching by selecting an older version. (check: `npm run check:edits` passes with printed assertions)
- [x] 5. Update Studio UI: arm/disarm edit pills and upload clearing in `components/studio/chat-panel.tsx`, pass the selected mode through `components/studio/studio-shell.tsx`, rename preview `EDIT` to `HEADLINE` and replace the thumbnail grid with the version caption + horizontal version strip in `components/studio/preview-panel.tsx`, and make action copy status-aware. (check: `npm run lint`, `npm run typecheck`, `npm run build`)
- [x] 6. Verify the real flow with 3 Cloudinary actions on a temporary fixture, check private asset metadata, lineage, labels, credits, signed URLs, cleanup, `npm run check:uploads`, `npx prisma migration status`, and screenshot the UI at 1440 px and 390 px if signed in. (check: all pass and evidence recorded; see Verification)
- [x] 7. Close out: fill `## Result` and `## What we learned`, set status to `done`, update `prompts/README.md`, and propose one-line `AGENTS.md` updates for lasting choices. (check: plan index and AGENTS diff reviewed)

## Files

- Create: `lib/cloudinary/edits.ts`, `scripts/check-edits.ts`
- Change: `package.json` (add `check:edits`), `lib/jobs/generations.ts`, `lib/data/chats.ts`, `lib/data/studio.ts`, `lib/data/db-repository.ts` (if signatures widen), `lib/actions/studio.ts`, `components/studio/studio-shell.tsx`, `components/studio/chat-panel.tsx`, `components/studio/preview-panel.tsx`
- Possibly change: `lib/cloudinary/generations.ts` (only if shared timeout/verification helper export is needed), `docs/data-model.md` (document version labels/actions if useful; no schema change)
- Plan/index: `prompts/06-edits-as-versions.md`, `prompts/README.md`

## Acceptance criteria

- WHEN a user selects a generated version and arms EDIT, BACKGROUND, or REMOVE and sends a valid prompt THEN the app creates one queued generation of that action with the selected version as `sourceAssetId` and reserves 1 credit in the same transaction.
- WHEN the action completes THEN a new `Asset` with `kind = edit`, `parentId = sourceAssetId`, and deterministic public id `generations/<generationId>` exists as a verified private `authenticated` Cloudinary asset, and the previous versions remain unchanged.
- WHEN an edit action fails, is rejected by Cloudinary, or exceeds the 90-second deadline THEN the generation becomes failed and its 1 credit is refunded atomically; a retry reserves 1 new credit only after that failure.
- WHEN a duplicate request with the same idempotency key arrives, or two requests race for the same source/action/slot THEN at most one generation and one charge are created.
- WHEN the user selects any version in the version strip THEN the preview shows that version with its version/parent label, and the next edit uses that version as its parent.
- WHEN the selected asset is a raw upload, a local sample, absent, or the chat has a live job THEN the edit pills and/or server reject the action without charging.
- WHEN the user views Studio at 1440 px and 390 px THEN the armed pills, version caption, horizontal strip, HEADLINE button, and action status copy fit the layout without overflow and use design tokens only.
- WHEN another user tries to send, retry, select, or inspect an edit for someone else's chat or asset THEN the request returns not found/null and changes nothing.

## Verification

- `npm run check:edits` — prints passing assertions for ownership isolation, validation refusal, 1-credit reserve, duplicate idempotency, concurrent race rollback, failure refund, retry charge, selected-parent lineage, and branching from an older version.
- `npx prisma migration status` — clean/up to date; no new migration expected.
- `npm run check:uploads` — all existing upload/private-URL/ownership checks still pass, proving edit results remain private and signed.
- `npm run lint`, `npm run typecheck`, `npm run build` — all pass.
- **Live end-to-end with temp user (3 real Cloudinary actions):** create a temp user and a real uploaded fixture asset as a generated-version row; run Edit "darker background, blue lighting", Background "white marble and soft flowers", Remove "the shadow on the left" in sequence on the resulting selected versions. Confirm:
  - each row goes `queued → running → succeeded`; credits drop by exactly 3; the chain's `parentId` is `V1 → V3 → V4 → V5` (or equivalent creation order).
  - every output public id is `generations/<generationId>`, Cloudinary Admin API reports `type = authenticated`, `resource_type = image`, matching asset id/dimensions/format/bytes, and the signed URL returns an image.
  - the saved outputs are standalone assets; no transformation URL is in the database or API response, and no effect is chained in a delivery URL.
  - select an older version in a DB-backed test (or the UI), send a branch request without running its worker, and confirm the new generation's `sourceAssetId` equals that older version; then clean up.
  - delete temporary DB rows/user and Cloudinary fixture/results; confirm no test assets remain.
- **UI checks at 1440 px and 390 px:** screenshot after arming each pill, during an edit job, after version strip has multiple versions, and the HEADLINE panel; compare spacing/overflow and fix differences. If Clerk sign-in blocks browser access, record it as not completed rather than claiming it passed.
- **Manual test (user):** follow `public/admuse-assets/prompts/10-02-edits-as-versions-test-sequence.md` on one existing ad; after each step confirm the new version is selected and labelled with its parent; click between all versions and confirm each preview returns and the product still looks faithful to the original.

## Risks and open questions

- Cloudinary generative results are probabilistic; Remove "the shadow on the left" may not detect or remove the shadow cleanly, and Background Replace may alter edges. The app treats a `200` with a valid image as success; quality is checked manually.
- If a Background/Remove transformation finishes at Cloudinary but the app times out before uploading, the 1 app credit is refunded while Cloudinary may still count the transformation; retrying can reuse the cached derived URL.
- The server-side fetch/upload caps generated output at 25 MB and retries on the exact signed URL; if Cloudinary changes cache behavior or returns another pending status, the job fails and refunds at the 90-second deadline.
- Prompt percent-encoding needs one live confirmation that commas/semicolons/parentheses reach the model as intended; unit checks cover the constructed strings.
- Version labels are derived from creation order and output-generation action; if a legacy seeded asset has no `Generation` row it falls back to `Original`. A future version-tree UI may want explicit branch names.
- The preview panel may still show the latest failed job state until a retry or selection interaction, matching existing generation behavior; this plan does not redesign failure aggregation.

## Result

- Implemented `edit`, `background`, and `remove` as 1-credit durable jobs in `lib/cloudinary/edits.ts`, `lib/jobs/generations.ts`, `lib/data/chats.ts`, and `lib/actions/studio.ts`, with version labels (`V1 · Original`, `V2 · Edit · from V1`, etc.) and lineage via `Asset.parentId`.
- Updated Studio UI (`chat-panel.tsx`, `studio-shell.tsx`, `preview-panel.tsx`) with armable `EDIT`, `BACKGROUND`, and `REMOVE` pills, horizontal version strip with parent captions, status-aware copy, and renamed preview `EDIT` to `HEADLINE`.
- Verified with `npm run typecheck`, `npm run lint`, `npm run build`, `npx prisma migration status`, `npm run check:uploads`, `npm run check:edits` (26/26 assertions), and 3 live Cloudinary actions (`Edit`, `Background`, `Remove`) on a temporary fixture user with full cleanup. Browser screenshots at 1440 px and 390 px were not completed because Clerk sign-in gates the Studio route.

## What we learned

- Fetching deterministic signed transformation URLs server-side and uploading the rendered bytes to `generations/<generationId>` avoids `explicit` double-billing and keeps every version an immutable `authenticated` asset ready for subsequent edits.
- Percent-encoding every non-alphanumeric UTF-8 byte in `prompt_` prevents commas, semicolons, slashes, parentheses, and underscores from breaking Cloudinary transformation parsing.
