# 08 · Headline, Sizes & Download

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Add a headline, resize and download to the preview using the cloudinary skills. Draw the headline on the image with a text overlay instead of saving a new file, make 4 by 5 a smart crop, and make 16 by 9 a generative fill that runs once and is reused after that. Give downloads a readable file name. if you any quryion ask i will ans you"

## Goal

A signed-in user can add a headline with a preset style to any selected ad version—rendered directly on the image via a server-signed Cloudinary text overlay (`l_text`) without creating a new asset—switch the preview between `1:1` (native), `4:5` (free Cloudinary smart crop `c_fill,g_auto,ar_4:5`), and `16:9` (1-credit Cloudinary generative fill `b_gen_fill,c_pad,ar_16:9` that runs once per source version, saves a `fill_16_9` asset, appears in the version strip, and is reused at 0 cost on subsequent switches), and download the active preview as a PNG with a readable filename (`<chat-slug>-<version>-<ratio>.png`) via a server-signed `fl_attachment` URL.

## Out of scope

- Baking headline pixels into a new Cloudinary asset or charging credits for headlines, 4:5 crops, or downloads.
- Subheadline support or arbitrary custom fonts/hex colors beyond the preset headline styles.
- Running 4:5 smart crop or 16:9 generative fill on local sample placeholders (`/admuse-assets/...`) or raw `upload` product photos (only real Cloudinary generated/edited versions support resize/headline transforms; local samples keep simple CSS preview).
- Generating `16:9` from another `16:9` asset (if a `fill_16_9` asset is already selected, `16:9` uses it directly).
- Batch downloading all variations at once.

## Decisions

- **Headline controls:** Headline text (up to 40 chars) + preset style (`top_dark`, `top_light`, `bottom_dark`, `bottom_light`), stored in `Asset.headlineText` and `Asset.headlineStyle` (cheap presentation metadata, updated in place without creating a new `Asset`). Removing the HTML/CSS text overlay from `PreviewPanel` ensures the preview matches the exact Cloudinary-rendered image and download.
- **Cloudinary text overlay (`l_text`):** Drawn on the server-signed delivery URL using `l_text` with UTF-8/Cloudinary-safe text escaping, `co_rgb:...`, `fl_layer_apply`, `g_north` / `g_south`, and relative width/padding (`c_fit,fl_relative,w_0.86` or appropriate font sizing) so it scales cleanly across `1:1`, `4:5`, and `16:9`.
- **Aspect ratio persistence & default:** Add `Chat.aspectRatio` (default `"1:1"`, since generated ads are 1:1) in `prisma/contract.prisma` so resizing persists across reloads.
- **4:5 smart crop:** Computed on the fly in the signed Cloudinary URL (`c_fill,g_auto,ar_4:5`) before applying any headline overlay. Costs 0 credits.
- **16:9 generative fill (`fill_16_9`):**
  - When the user selects `16:9` for a selected version `V`:
    1. If `V` itself is `kind === "fill_16_9"`, display `V` directly (0 cost).
    2. Otherwise, check if `Chat` already has a `fill_16_9` `Asset` with `parentId === V.id` (or a live `queued`/`running` `fill_16_9` `Generation` for `sourceAssetId = V.id`). If found, reuse it immediately (0 cost, no new job).
    3. Otherwise, enqueue a durable `fill_16_9` job (`Generation` with `action: "fill_16_9"`, `cost: 1`, `sourceAssetId: V.id`, `variationIndex: 0`), reserve 1 credit in a transaction, and run `b_gen_fill,c_pad,ar_16:9` in `after()` using the same deterministic fetch-and-upload pattern as `materializeGenerativeEdit` (`generations/<generationId>`, `type: "authenticated"`).
  - The completed `fill_16_9` asset appears in the version strip (`V<n> · 16:9 · from V<m>`), and `Chat.aspectRatio` is set to `"16:9"`. When `aspectRatio === "16:9"` and a `fill_16_9` child exists for `selectedAssetId`, the preview displays that `fill_16_9` asset (with any headline overlay from the active asset applied on top).
- **Download format & filename:** Always deliver PNG (`f_png`) with `fl_attachment:<sanitized-slug>` in a dedicated server-signed `downloadUrl` on `StudioChat` / `StudioAsset` (or computed per active preview). Readable filename format: `<chat-slug>-<version>-<ratio>` (e.g., `sneaker-ad-v2-4x5.png`), sanitized to `[a-z0-9_-]` for `fl_attachment`.

## Context

- Skills loaded: `cloudinary-transformations`, `cloudinary-next`, `cloudinary-docs`.
- Earlier plans: [05-first-ad.md](05-first-ad.md), [06-edits-as-versions.md](06-edits-as-versions.md), [07-teams.md](07-teams.md).
- Files inspected: `prisma/contract.prisma`, `docs/data-model.md`, `lib/cloudinary/uploads.ts`, `lib/cloudinary/edits.ts`, `lib/cloudinary/generations.ts`, `lib/jobs/generations.ts`, `lib/data/chats.ts`, `lib/data/studio.ts`, `lib/data/db-repository.ts`, `lib/actions/studio.ts`, `components/studio/preview-panel.tsx`, `components/studio/studio-shell.tsx`.

## Design

- **Principle:** Derive cheap presentation transforms (4:5 smart crop, `l_text` headline overlay, `fl_attachment` PNG download) via server-signed Cloudinary URLs, and materialize expensive AI transforms (`b_gen_fill,c_pad,ar_16:9`) once per source asset as a durable 1-credit job whose output is reused on every subsequent 16:9 view.
- **Data:**
  - `Chat`: add `aspectRatio String @default("1:1")`.
  - `Asset`: add `headlineStyle String?`.
  - `docs/data-model.md`: document `Chat.aspectRatio` and `Asset.headlineStyle`.
  - Migration name: `add_chat_aspect_ratio_and_asset_headline_style`.
- **Flow:**
  1. **Headline update (`updateHeadlineAction`):**
     - `requireWorkspace()`, validate `chatId`, `headline` (0–40 chars), `headlineStyle` (`"top_dark" | "top_light" | "bottom_dark" | "bottom_light"`).
     - **[transaction]** Verify chat in `scope`, update `Asset.headlineText` and `Asset.headlineStyle` on `Chat.selectedAssetId` (and `Chat.updatedAt`).
     - Recompute signed preview URL (with active aspect ratio crop + `l_text` overlay) and signed download URL (`f_png`, `fl_attachment`) in `getChatForUser`.
  2. **Resize (`updateAspectRatioAction`):**
     - `requireWorkspace()`, validate `chatId`, `aspectRatio` (`"1:1" | "4:5" | "16:9"`).
     - If `1:1` or `4:5`: **[transaction]** update `Chat.aspectRatio` and `Chat.updatedAt`; return updated `StudioChat` with signed preview/download URLs (`c_fill,g_auto,ar_4:5` for `4:5`, native for `1:1`, plus headline overlay if set). Costs 0 credits.
     - If `16:9`: **[transaction]** verify chat in `scope` and `selectedAsset` is a real non-upload Cloudinary asset:
       - If `selectedAsset.kind === "fill_16_9"` or a `fill_16_9` child (`parentId === selectedAsset.id`) already exists: update `Chat.aspectRatio = "16:9"` and return `StudioChat` immediately (0 cost).
       - If a live `fill_16_9` generation already exists for `sourceAssetId = selectedAsset.id`: update `Chat.aspectRatio = "16:9"` and return `StudioChat` (polling continues).
       - Otherwise: reserve 1 credit in `Usage`, create assistant `Message` (`action: "fill_16_9"`), create `Generation` (`action: "fill_16_9"`, `sourceAssetId: selectedAsset.id`, `cost: 1`, `status: "queued"`, `variationIndex: 0`, `idempotencyKey`), and update `Chat.aspectRatio = "16:9"`.
     - After transaction (when a new job was created), schedule `after(() => processMessageGenerations(messageId))`.
  3. **16:9 Worker (`lib/jobs/generations.ts` + `lib/cloudinary/edits.ts`):**
     - Claim `queued → running` via compare-and-set.
     - **[network call]** Check `generations/<generationId>` via Admin API; if absent, fetch signed `b_gen_fill,c_pad,ar_16:9` URL for `sourceAsset.cloudinaryPublicId` (retrying `423`/`429`/`5xx`/timeouts up to 90s deadline), then upload bytes to `generations/<generationId>` (`type: "authenticated"`).
     - **[transaction]** Create `Asset` (`kind: "fill_16_9"`, `parentId: sourceAssetId`), mark `Generation` `succeeded`, update `Chat.updatedAt` (and keep `selectedAssetId` on the source version or select `fill_16_9` if no non-upload asset was selected). On failure/timeout, mark `failed` and refund 1 credit in the same transaction.
  4. **Download (`PreviewPanel`):**
     - `PreviewPanel` renders `<img src={activePreviewUrl} />` (already has crop + `l_text` overlay) and **DOWNLOAD** triggers download from `activeDownloadUrl` (server-signed Cloudinary URL with same crop + `l_text` overlay + `f_png` + `fl_attachment:<readable-slug>`).
- **Invariants:**
  - **Ownership:** All queries and mutations scope by `WorkspaceScope` (`userId` / `orgId`).
  - **Credits in a transaction:** `fill_16_9` reserves 1 credit atomically with `Generation` creation and refunds in the same transaction on failure.
  - **Idempotency & one live job:** `idempotencyKey` + `generation_one_live_job_per_asset_action_slot` prevent duplicate `fill_16_9` jobs for the same `sourceAssetId`.
  - **Forward-only status & no transaction across network calls:** Preserved in `processMessageGenerations`.
  - **Immutable pixels & derive cheap, store expensive:** `4:5` crop and `l_text` headline are derived via signed URLs; `16:9` generative fill is stored once as a new `Asset` with `parentId` and reused thereafter.
  - **Strict transformations:** All preview and download URLs are server-signed with `sign_url: true` and `type: "authenticated"`.
- **Failure modes:**
  - `fill_16_9` fails or times out (90s) → job marked `failed`, 1 credit refunded in DB, user sees Retry in chat/preview.
  - Double-click on `16:9` → partial unique index (`generation_one_live_job_per_asset_action_slot`) prevents second live job; second request returns the active chat state without charging.
  - Special characters in headline (commas, slashes, colons, `%`, emojis) → escaped for Cloudinary `l_text` URL component so transformation syntax cannot break.
- **Trade-offs:**
  - Chosen: Server-signed Cloudinary URLs with `l_text`, `c_fill,g_auto,ar_4:5`, and `fl_attachment` for preview + download, avoiding `CldImage` (which produces unsigned URLs blocked by strict transformations) and avoiding extra Asset rows for cheap overlays/crops.
  - Rejected: Client-side HTML canvas rendering for download, which wouldn't use Cloudinary's text overlay or match server-side `l_text` rendering.

## Cost

- Headline update: 0 generations.
- 4:5 smart crop: 0 generations.
- Download: 0 generations.
- 16:9 generative fill: 1 generation (1 app credit) per source version, once; 0 thereafter.
- Real verification budget: 1–2 generations (Generate or Edit + 16:9 fill in manual test sequence).

## Steps

- [x] 1. Update `prisma/contract.prisma` (`Chat.aspectRatio`, `Asset.headlineStyle`) and `docs/data-model.md`, run `npx prisma contract emit`, plan & apply migration `add_chat_aspect_ratio_and_asset_headline_style`. (check: `npx prisma migration status` clean)
- [x] 2. Add Cloudinary signed URL helpers in `lib/cloudinary/transforms.ts` (4:5 smart crop, `l_text` headline overlay with style presets & safe escaping, `f_png` + `fl_attachment:<slug>` download URL) and `b_gen_fill,c_pad,ar_16:9` support in `lib/cloudinary/edits.ts` & `lib/jobs/generations.ts`. (check: `npm run typecheck`)
- [x] 3. Update `lib/data/studio.ts`, `lib/data/chats.ts`, `lib/data/db-repository.ts`, and `lib/actions/studio.ts` to persist `aspectRatio` and `headlineStyle`, compute `previewUrl` / `downloadUrl`, and reuse or enqueue `fill_16_9` when `16:9` is selected. (check: `npm run typecheck`)
- [x] 4. Update `components/studio/preview-panel.tsx` and `components/studio/studio-shell.tsx` to remove the HTML headline overlay, add headline style selector, show 16:9 fill progress/reuse, and trigger readable-filename PNG downloads. (check: `npm run lint`, `npm run typecheck`, `npm run build`)
- [x] 5. Verify end-to-end in browser at 1440 px and 390 px, verify DB rows, and confirm readable download filename. (check: all verification checks pass)

## Files

- Create: `lib/cloudinary/transforms.ts`
- Change: `prisma/contract.prisma`, `docs/data-model.md`, `lib/cloudinary/edits.ts`, `lib/jobs/generations.ts`, `lib/data/studio.ts`, `lib/data/chats.ts`, `lib/data/db-repository.ts`, `lib/actions/studio.ts`, `components/studio/preview-panel.tsx`, `components/studio/studio-shell.tsx`

## Acceptance criteria

- WHEN the user enters a headline and picks a style, THE APP SHALL persist `headlineText` and `headlineStyle` on the selected asset without creating a new asset and render the text overlay directly on the Cloudinary image URL.
- WHEN the user selects `4:5`, THE APP SHALL persist `aspectRatio = "4:5"` and render a signed Cloudinary `c_fill,g_auto,ar_4:5` smart crop at 0 credit cost.
- WHEN the user selects `16:9` on a version without a `fill_16_9` child, THE APP SHALL reserve 1 credit, run `b_gen_fill,c_pad,ar_16:9` once, save the `fill_16_9` asset, and show it in the version strip; subsequent switches to `16:9` for that version SHALL reuse the saved asset at 0 credit cost.
- WHEN the user clicks **DOWNLOAD**, THE APP SHALL download a PNG file with the active aspect ratio and headline overlay and a readable filename (`<chat-slug>-<version>-<ratio>.png`).

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, and `npx prisma migration status`.
- Follow `public/admuse-assets/prompts/12-02-headline-sizes-download-test-sequence.md` in the live studio, verify 16:9 reuse (second switch to 16:9 does not charge a credit or start a job), and verify downloaded PNG filename and contents.
- Visual check at 1440 px and 390 px in Playwright.

## Risks and open questions

- Confirm `l_text` font availability in Cloudinary (standard fonts like `Montserrat` / `Arial` / `Roboto` work out of the box without custom font uploads).

## Result

Implemented server-signed Cloudinary headline overlays (`l_text` with 4 preset styles), `4:5` smart crop (`c_fill,g_auto,ar_4:5`), `16:9` generative fill (`b_gen_fill,c_pad,ar_16:9` materialized once per source version and reused thereafter), and readable PNG downloads (`f_png`, `fl_attachment:<chat-slug>-<version>-<ratio>`).

## What we learned

Deriving cheap presentation transforms (crop, text overlay, attachment filename) via server-signed Cloudinary URLs keeps pixels immutable and avoids extra storage, while materializing expensive AI fills (`b_gen_fill`) once as durable `Asset` rows lets every subsequent `16:9` switch reuse the saved result at zero cost.
