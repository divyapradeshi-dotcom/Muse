# 02 · Studio UI and swappable data layer

Status: done

**Request:** Build a studio from the attached design (`public/admuse-assets/prompt-assets/admuse-studio.png`) using the AdMuse design system components, including the chat sidebar with new chat, conversation with variations, prompt/headline, preview, resize, and download, and how the ad looks while waiting, generating, done, or failed. Include the empty state with a product upload and prompt box from the same component, use a small swappable data layer for now so a real database layer can replace it later without touching components, and make it work on phone (390 px).

## Goal

A user visiting `/` sees the full AdMuse Studio: a floating top bar, a recent-chats sidebar with `+ NEW CHAT`, a central conversation thread with product upload and prompt composer, and a right-hand ad preview panel supporting variations, aspect-ratio resize (`1:1`, `4:5`, `16:9`), headline editing, download, and clear visual states for `waiting`, `generating`, `done`, and `failed` — working cleanly on both desktop (1440 px) and phone (390 px), backed by a clean `StudioRepository` interface.

## Out of scope

- Real Clerk authentication, Postgres/Prisma persistence, and Cloudinary network calls (covered by later plans; this plan uses a swappable in-memory `StudioRepository`).
- `/pricing` and `/profile` pages (only the `TopNav` route items are rendered; `/pricing` can remain a placeholder link or tab).

## Decisions

- Decision: Render the Studio directly at `/` (`app/page.tsx`) because the user selected `/` as the home route.
- Decision: Use local sample images in `public/admuse-assets/samples/` (`samples (1).png` through `samples (9).png`) for seeded chats and simulated generations because they match the design and require no external image hosts.
- Decision: Include 5 seeded chats covering `done`, `generating`, `waiting`, and `failed` states plus an interactive simulated generation flow on `+ NEW CHAT` (`waiting` -> `generating` -> `done`), because this lets the user inspect every state immediately and test the full flow.
- Decision: Add a mobile view switcher (`Chats` drawer/sheet + `Chat` / `Preview` tabs) below `lg` breakpoint so the 3-column desktop studio adapts cleanly to 390 px without horizontal overflow.
- Decision: Abstract all reads and mutations behind `StudioRepository` in `lib/data/studio.ts` so UI components never import mock arrays directly and can swap to Server Actions / Prisma later without component changes.

## Context

- Design reference: `public/admuse-assets/prompt-assets/admuse-studio.png`
- Existing design system: `app/globals.css`, `components/ui/index.ts`, `components/ui/nav.tsx`, `components/ui/button.tsx`, `components/ui/pill.tsx`, `components/ui/card.tsx`, `components/ui/decorations.tsx`, `components/ui/input.tsx`, `components/ui/brand-logo.tsx`
- Existing sample assets: `public/admuse-assets/samples/samples (1).png` … `samples (9).png`
- Earlier plan: [01-design-system.md](01-design-system.md)

## Design

- **Principle:** Separate UI presentation from persistence behind a narrow `StudioRepository` interface so components remain pure and database-agnostic.
- **Data:** Client-side repository interface `StudioRepository` (`listChats`, `getChat`, `createChat`, `sendMessage`, `selectVariation`, `updateHeadline`, `updateAspectRatio`, `retryGeneration`) with a deterministic in-memory implementation (`createMockStudioRepository`) seeded with 5 chats and 9 local sample assets.
- **Flow:** User action (upload product, submit prompt, click `Generate`, `Edit`, `Resize`, `Headline`, `Download`, or `Retry`) -> Studio state hook calls `StudioRepository` -> optimistic/simulated `waiting` -> `generating` -> `done` (or `failed` on retryable demo) -> UI re-renders from repository state.
- **Invariants:**
  - Every UI color, font, radius, and shadow uses `@theme` tokens from `app/globals.css` and primitives from `components/ui/`.
  - Asset pixels remain immutable in the model; `selectedAssetId`, `headline`, and `aspectRatio` are cheap presentation updates.
  - All external/async boundaries are isolated in `lib/data/studio.ts` for easy replacement with validated Server Actions later.
- **Failure modes:**
  - `failed` generation state renders a danger-bordered preview card with error reason and a `Retry` action that transitions back through `waiting` -> `generating` -> `done`.
  - Invalid/oversized file upload (>10 MB or non-JPG/PNG/WebP) is rejected with an inline error message before entering chat state.
- **Trade-offs:** Chosen: a clean TypeScript `StudioRepository` interface with React state in a dedicated client container; Rejected: scattering hardcoded mock arrays inside JSX components, which would require rewriting components when Postgres/Prisma is added.

## Cost

0 real Cloudinary generations and 0 credits spent (all generations in this plan are simulated locally using `public/admuse-assets/samples/`).

## Steps

- [ ] 1. Create `lib/data/studio.ts` with `StudioRepository` types, mock implementation, and seeded chats covering `done`, `generating`, `waiting`, and `failed` states using `/admuse-assets/samples/`. (check: `npm run typecheck`)
- [ ] 2. Build modular studio components in `components/studio/`:
  - `chat-sidebar.tsx` (New Chat button, Recent list with thumbnails, active mint highlight, bottom `Barcode`, mobile drawer support)
  - `chat-panel.tsx` (AI Product Ad Generator pill, empty state with product upload + sample picker + starter prompts, message bubbles, variation thumbnails, prompt composer + action pills)
  - `preview-panel.tsx` (Right `CornerFrame` + vertical `Barcode`, `waiting`/`generating`/`done`/`failed` states, aspect-ratio resize `1:1`/`4:5`/`16:9`, headline overlay editor, variation strip, `Edit`/`Resize`/`Download` bar)
  - `studio-shell.tsx` (TopNav + responsive 3-column desktop / tabbed+drawer mobile layout)
  (check: `npm run typecheck` and `npm run lint`)
- [ ] 3. Wire `app/page.tsx` to render the Studio with `StudioShell` and `createMockStudioRepository()`. (check: `npm run build`)
- [ ] 4. Verify desktop (1440 px) and mobile (390 px) layouts, empty state, all 4 job states, resize, headline, and download. (check: Playwright/browser screenshots + `npm run lint && npm run typecheck && npm run build`)

## Files

- Create: `lib/data/studio.ts`
- Create: `components/studio/chat-sidebar.tsx`
- Create: `components/studio/chat-panel.tsx`
- Create: `components/studio/preview-panel.tsx`
- Create: `components/studio/studio-shell.tsx`
- Change: `app/page.tsx`

## Acceptance criteria

- WHEN a user opens `/` on desktop (1440 px) THE APP SHALL render the TopNav, left Recent Chats sidebar with `+ NEW CHAT` and horizontal barcode, center conversation panel with composer and action pills, and right preview panel with vertical barcode and `Edit`/`Resize`/`Download` controls.
- WHEN a user clicks `+ NEW CHAT` THE APP SHALL show the empty state with a product upload control and prompt box using the same design system components.
- WHEN a user uploads a product image and submits a prompt THE APP SHALL transition the ad preview through `waiting` -> `generating` -> `done` with selectable variations.
- WHEN a user views the seeded chats THE APP SHALL display `waiting`, `generating`, `done`, and `failed` (with retry) ad states clearly.
- WHEN a user clicks `Resize` or `Headline` or `Download` THE APP SHALL update the preview aspect ratio (`1:1`, `4:5`, `16:9`), render the headline overlay, or download the active image.
- WHEN a user opens `/` on phone (390 px) THE APP SHALL adapt into a clean mobile layout with a Chats drawer and Chat/Preview switcher with no horizontal overflow.

## Verification

- `npm run lint`
- `npm run typecheck`
- `npm run build`
- Visual inspection at 1440 px and 390 px comparing against `public/admuse-assets/prompt-assets/admuse-studio.png`.

## Risks and open questions

- None; authentication, Postgres persistence, and live Cloudinary calls are deferred to subsequent plans.

## Result

Shipped the AdMuse Studio at `/` (`app/page.tsx`) backed by a swappable `StudioRepository` in `lib/data/studio.ts` using local sample assets in `public/admuse-assets/samples/`. Built `ChatSidebar`, `ChatPanel` (with empty-state product upload + sample picker + starter prompts), `PreviewPanel` (supporting `waiting`, `generating`, `done`, and `failed` states, `1:1`/`4:5`/`16:9` resize, headline editor, variation strip, and download), and `StudioShell` (3-column desktop + drawer/tabbed mobile layout).

## What we learned

Isolating all state reads and mutations behind a `StudioRepository` interface keeps the UI components completely decoupled from the persistence layer, so swapping in Prisma/Postgres and Cloudinary Server Actions later will require zero changes to `components/studio/`.
