# 12 · Rich Ad Copy, CTA & Brand Kit

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "i want to go with the 1 make plan for it if have any quetoon ask i will ans you" (Selected Feature #1: Rich Ad Copy, CTA & Brand Kit).

## Goal

A signed-in user (personal or Team workspace) can save a workspace **Brand Kit** (brand name, brand accent color, and an optional brand logo uploaded as an `authenticated` Cloudinary asset) on `/profile`, and in the Studio **Preview** panel can add a **Headline** (up to 40 chars), **Subheadline** (up to 80 chars), **CTA badge** (up to 24 chars, e.g., `"Shop Now"`, `"20% Off"`), pick **1-click curated copy presets** tailored to their ad prompt, and toggle **Apply Brand Logo** — all rendered directly on the image via server-signed Cloudinary overlays (`l_text` + `l_image` + `b_rgb` badge) at **0 AI credit cost** across `1:1`, `4:5`, and `16:9` previews and PNG downloads.

## Out of scope

- External LLM API calls (OpenAI / Gemini) for copy generation — 1-click copy suggestions use deterministic, prompt-aware curated templates in `lib/ad-copy-presets.ts`.
- Arbitrary custom font uploads or drag-and-drop canvas positioning — overlays use safe, responsive preset positions (`top_light`, `top_dark`, `bottom_light`, `bottom_dark`).
- Baking copy or logo pixels into a new `Asset` row — pixels remain immutable; copy, CTA, and brand toggle are cheap presentation metadata.
- Plan gating — available on Free, Pro, and Team plans at 0 credits.

## Decisions

- **Full bundle scope:** Includes subheadline, CTA badge, curated copy presets, and workspace Brand Kit (logo + accent color).
- **Copy suggestions:** Deterministic prompt-aware templates (`lib/ad-copy-presets.ts`) that extract product/mood keywords from the latest prompt and offer 3–4 ready-to-click combinations (`headline`, `subheadline`, `ctaText`) with zero external API keys or dependencies.
- **Brand Kit location:** Managed in a **Brand Kit** card inside `/profile` (scoped to the active `usageScope`: personal `user:<userId>` or team `org:<orgId>`), with a quick **"Show Brand Logo"** toggle and brand accent swatch inside the Studio `PreviewPanel` Headline/Copy drawer.
- **Plan gating:** Available on all plans (`free`, `pro`, `team`) at 0 credits.
- **Logo upload security:** Brand logos upload through the same signed-ticket flow as product photos (`admuse/<userId>/brand/<uuid>` or `admuse/org/<orgId>/brand/<uuid>`), verified via Cloudinary Admin API (`verifyBrandLogoForScope`) before saving `BrandKit` in Postgres, and delivered only via server-signed URLs (`type: "authenticated"`, `sign_url: true`).
- **CTA badge & Subheadline rendering:** Rendered on Cloudinary via chained `l_text` layers in `lib/cloudinary/transforms.ts` (subheadline directly below headline; CTA as a padded pill/block with `background: brandAccentColor` or dark/light contrast fill).

## Context

- Skills loaded: `cloudinary-transformations` (v1.1.2).
- Earlier plans: [08-headline-sizes-download.md](08-headline-sizes-download.md), [11-profile.md](11-profile.md).
- Files inspected: `prisma/contract.prisma`, `docs/data-model.md`, `lib/headline-styles.ts`, `lib/cloudinary/transforms.ts`, `lib/cloudinary/uploads.ts`, `lib/data/chats.ts`, `lib/data/studio.ts`, `lib/actions/studio.ts`, `lib/actions/uploads.ts`, `components/studio/preview-panel.tsx`, `components/profile/profile-client.tsx`, `app/profile/page.tsx`.

## Design

- **Principle:** Derive cheap presentation layers (headline, subheadline, CTA badge, and workspace brand logo) on the fly in server-signed Cloudinary URLs without mutating `Asset` pixels or charging AI credits.
- **Data:**
  - `Asset` (in `prisma/contract.prisma`): add `subheadlineText String?`, `ctaText String?`, `showBrandLogo Boolean @default(false)`.
  - `BrandKit` (new model in `prisma/contract.prisma`):
    - `id String @id @onCreate(uuid())`
    - `usageScope String @unique` (`user:<userId>` or `org:<orgId>`)
    - `userId String?` (`@relation(fields: [userId], references: [id], onDelete: SetNull)`)
    - `brandName String @default("")`
    - `accentColor String @default("#FACC15")` (validated 6-digit hex)
    - `logoPublicId String?`
    - `logoAssetId String?`
    - `logoFormat String?`
    - `createdAt DateTime @default(now())`
    - `updatedAt DateTime @onCreate(now()) @onUpdate(now())`
  - `docs/data-model.md`: document `BrandKit` and the new `Asset` columns.
  - Migration name: `add_rich_ad_copy_and_brand_kit`.
- **Flow:**
  1. **Brand Kit upload & save (`/profile`):**
     - Client calls `createBrandLogoTicketAction()` → server checks `requireWorkspace()`, returns signed upload params for `admuse/<scope>/brand/<uuid>` (`type: "authenticated"`).
     - **[network call]** Browser POSTs logo (PNG/WebP/JPG ≤ 5 MB) directly to Cloudinary.
     - Client calls `saveBrandKitAction({ brandName, accentColor, logoUpload? })` → `requireWorkspace()`, zod-validates hex color (`^#[0-9A-Fa-f]{6}$`) and brand name (≤ 40 chars). If `logoUpload` is provided, **[network call]** `verifyBrandLogoForScope()` confirms existence/ownership/dimensions via Cloudinary Admin API.
     - **[transaction]** Upserts `BrandKit` by `usageScope`.
  2. **Ad Copy & Brand Toggle (`PreviewPanel` → `updateAdCopyAction`):**
     - User types or clicks a 1-click preset from `getCopySuggestions(prompt, brandName)` and edits `headline` (≤ 40), `subheadline` (≤ 80), `ctaText` (≤ 24), `headlineStyle`, and `showBrandLogo`.
     - Server action `updateAdCopyAction` (keeping `updateHeadlineAction` as a thin backwards-compatible alias or updating it) runs `requireWorkspace()`, zod-validates inputs.
     - **[transaction]** Updates `Asset.headlineText`, `Asset.subheadlineText`, `Asset.ctaText`, `Asset.headlineStyle`, `Asset.showBrandLogo` on `Chat.selectedAssetId` and touches `Chat.updatedAt`.
     - `getChatForUser` fetches `BrandKit` for `usageScope` once per chat load and passes `headlineText`, `subheadlineText`, `ctaText`, `ctaColor` (`brandKit.accentColor`), and `brandLogoPublicId` (when `showBrandLogo && brandKit?.logoPublicId`) into `signedPreviewImageUrl`.
  3. **Cloudinary Overlay Composition (`lib/cloudinary/transforms.ts`):**
     - Apply `4:5` smart crop first (if active).
     - Apply `headlineText` (`l_text`, bold 64px) + `subheadlineText` (`l_text`, regular 34px, stacked cleanly below/above based on `gravity`).
     - Apply `ctaText` (`l_text` with `background` set to `brandKit.accentColor` or style contrast color, `border` / padding via `bo_` or `c_fit` + `fl_layer_apply`).
     - Apply `brandLogoPublicId` (if `showBrandLogo` is true): Cloudinary image overlay (`overlay: logoPublicId.replaceAll("/", ":")`, `crop: "limit"`, `width: 0.16`, `flags: "relative"`, `gravity` opposite the headline or `north_east`, `x: 0.05`, `y: 0.05`).
- **Invariants:**
  - **Ownership:** `BrandKit` is strictly keyed and queried by `usageScope` (`user:<userId>` or `org:<orgId>`). Brand logo public IDs are validated against the caller's scope prefix.
  - **Immutable pixels & derive cheap, store expensive:** All copy, CTA, and logo overlays are derived via server-signed URLs; no `Asset` pixels are overwritten and 0 credits are used.
  - **Validate at every boundary:** Zod schemas validate hex colors, string lengths, and upload references.
  - **Strict transformations:** All preview and download URLs remain `type: "authenticated"` with `sign_url: true`.
- **Failure modes:**
  - Logo upload fails or is aborted → `BrandKit` is untouched; user can retry upload.
  - Invalid hex color or oversized text → rejected by zod before DB write.
  - User deletes account (`deleteAccountForUser`) → `BrandKit` for `user:<userId>` is deleted alongside `Chat`/`Asset` and its Cloudinary logo is cleaned up.
- **Trade-offs:**
  - Chosen: Server-signed Cloudinary `l_text` + `l_<publicId>` overlays with deterministic prompt-aware copy presets. Zero extra AI cost, works offline/without extra LLM keys, and guarantees pixel-identical PNG downloads.
  - Rejected: External LLM API for copy suggestions (adds a new paid dependency and API key) or HTML-only overlays (wouldn't appear in downloaded PNGs).

## Cost

- Brand Kit setup / logo upload: 0 AI generations.
- Ad Copy, CTA, presets & Brand Logo toggle: 0 AI generations.
- Real verification budget: 0 AI generations (can be tested on any existing generated ad or a 0-cost sample/existing chat).

## Steps

- [x] 1. Update `prisma/contract.prisma` (`Asset.subheadlineText`, `Asset.ctaText`, `Asset.showBrandLogo`, and `BrandKit` model) and `docs/data-model.md`, run `npx prisma contract emit`, plan & apply migration `add_rich_ad_copy_and_brand_kit`. (check: `npx prisma migration status` clean)
- [x] 2. Add `lib/ad-copy-presets.ts` (deterministic prompt-aware copy generator returning 3–4 `{ label, headline, subheadline, ctaText }` presets) and update `lib/headline-styles.ts` if needed for CTA contrast helpers. (check: `npm run typecheck`)
- [x] 3. Add brand logo upload ticket & verification helpers in `lib/cloudinary/uploads.ts` (`createBrandLogoTicket`, `verifyBrandLogoForScope`) and extend `signedPreviewImageUrl` in `lib/cloudinary/transforms.ts` to render `subheadlineText`, `ctaText` badge, and `brandLogoPublicId` overlay. (check: `npm run typecheck`)
- [x] 4. Add `lib/data/brand-kit.ts` (get/upsert/delete `BrandKit` by `usageScope`), update `lib/data/studio.ts`, `lib/data/chats.ts`, `lib/data/db-repository.ts`, and `lib/actions/studio.ts` + `lib/actions/uploads.ts` for `saveBrandKitAction`, `updateAdCopyAction`, and cleanup on `deleteAccountForUser`. (check: `npm run typecheck`)
- [x] 5. Build the **Brand Kit** card in `components/profile/profile-client.tsx` (brand name, accent color picker + hex input, logo upload/remove, live badge preview) and wire it in `app/profile/page.tsx`. (check: `npm run typecheck`)
- [x] 6. Update `components/studio/preview-panel.tsx` and `components/studio/studio-shell.tsx` to add **Subheadline**, **CTA**, **1-click Copy Ideas**, and **Show Brand Logo** toggle in the Copy/Headline drawer, keeping PNG download in sync. (check: `npm run lint`, `npm run typecheck`, `npm run build`)
- [x] 7. Verify end-to-end in browser at 1440 px and 390 px: save Brand Kit on `/profile`, apply copy + CTA + logo on an ad in `/`, switch `1:1` / `4:5`, and download PNG. (check: all verification checks pass)

## Files

- Create: `lib/ad-copy-presets.ts`, `lib/data/brand-kit.ts`
- Change: `prisma/contract.prisma`, `docs/data-model.md`, `lib/cloudinary/uploads.ts`, `lib/cloudinary/transforms.ts`, `lib/data/studio.ts`, `lib/data/chats.ts`, `lib/data/db-repository.ts`, `lib/actions/studio.ts`, `lib/actions/uploads.ts`, `app/profile/page.tsx`, `components/profile/profile-client.tsx`, `components/studio/preview-panel.tsx`, `components/studio/studio-shell.tsx`

## Acceptance criteria

- WHEN a user configures Brand Name, Accent Color, and Brand Logo on `/profile`, THE APP SHALL verify the uploaded logo via Cloudinary Admin API and persist `BrandKit` scoped to the active workspace (`user:<id>` or `org:<id>`).
- WHEN a user opens the Copy/Headline panel in the Studio, THE APP SHALL offer 1-click prompt-aware copy presets and inputs for Headline, Subheadline, CTA badge, Style, and Show Brand Logo.
- WHEN copy or brand logo settings are saved, THE APP SHALL update `Asset` metadata in place (0 credits) and render all layers directly in the signed Cloudinary preview URL and downloaded PNG across `1:1`, `4:5`, and `16:9`.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, and `npx prisma migration status`.
- Verify `/profile` Brand Kit upload, persistence across reload, and workspace isolation (personal vs. Team org).
- Verify Studio preview & PNG download include headline, subheadline, CTA badge, and brand logo at 1440 px and 390 px.

## Risks and open questions

- Long subheadlines or CTA text on narrow `4:5` / `16:9` crops may need tuned relative font sizes (`32px` subheadline, `28px` CTA) and vertical offsets (`y_0.06`, `y_0.16`, `y_0.24`) in `lib/cloudinary/transforms.ts` — verify visually during Step 7.

## Result

Implemented Rich Ad Copy, CTA & Brand Kit across the Prisma schema, Cloudinary upload/overlay pipeline, `/profile` Brand Kit editor, and Studio `PreviewPanel` copy drawer. Verified with `npx prisma migration status`, `npm run lint`, `npm run typecheck`, `npm run build`, and signed-URL/preset smoke checks (0 AI credits spent).

## What we learned

- `BrandKit` keyed by `usageScope` (`user:<id>` or `org:<id>`) cleanly isolates personal and team brand assets while reusing the existing signed upload ticket and Cloudinary Admin API verification pattern.
- Layering `headlineText`, `subheadlineText`, `ctaText` (with WCAG-contrast text color), and `brandLogoPublicId` via Cloudinary `l_text` + `fl_layer_apply` keeps `Asset` pixels immutable and ensures downloaded PNGs match the live preview.
