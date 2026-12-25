# 03 · Clerk Authentication, Auth Billboard Pages & Sidebar Account Menu

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** `@[public/admuse-assets/prompt-assets/admuse-signin.png] @[public/admuse-assets/prompt-assets/admuse-signup.png] Add a sign up with a clerk using clerk's build board page from the design with a clerk form component style with over token with email and password and continue with a Google sign up visitor to sign in every page except pricing. Check the user again inside every server action and add a calm menu at the bottom of the sidebar. If you have any question, ask me. Do not take decision on your own.`

## Goal

Signed-out visitors are redirected to `/sign-in` on every route except `/pricing` (plus `/sign-in` and `/sign-up`). `/sign-in` and `/sign-up` render AdMuse's split-screen billboard layout from the designs with Clerk's prebuilt `<SignIn />` and `<SignUp />` components styled using `@theme` design tokens, supporting Email + Password and Continue with Google. Signed-in users see Clerk's `<UserButton showName />` account menu at the bottom of `ChatSidebar` (above the decorative barcode) and `<UserButton />` in `TopNav`, while every protected page and Server Action enforces `requireUserId()` from `lib/auth.ts` as the authoritative server-side check.

## Out of scope

- Postgres/Prisma database persistence and `User` row insertion (covered in the database plan; `requireUserId()` returns the verified Clerk `userId`).
- Clerk Billing plan/feature gating and credits ledger (covered in the billing plan; `/pricing` is a minimal public placeholder page for now).
- Custom headless Clerk `useSignIn()` / `useSignUp()` forms (we use Clerk's prebuilt `<SignIn />` and `<SignUp />` components styled with `appearance` + design tokens).

## Decisions

- Decision: Keep `/design-system` behind sign-in and add a minimal public `/pricing` placeholder page, because the user confirmed every route except `/pricing` (and auth routes `/sign-in`, `/sign-up`) should require sign-in.
- Decision: Place Clerk `<UserButton showName />` at the bottom of `ChatSidebar` (above the barcode) and also wire `TopNav`'s avatar to `<UserButton />`, because the user chose to keep both accessible without losing the sidebar barcode motif.
- Decision: Check and configure Email + Password, Name, and Google OAuth on the Clerk development instance if CLI/MCP is linked, otherwise document exact Clerk Dashboard steps, because the user requested checking/configuring these if possible.
- Decision: Use `proxy.ts` as an optimistic allow-list gate (`/sign-in`, `/sign-up`, `/pricing`) using a plain pathname helper (avoiding deprecated `createRouteMatcher` in `@clerk/nextjs` 7) AND enforce `await requireUserId()` in `lib/auth.ts` at the top of every protected page and Server Action, because `AGENTS.md` and `clerk-nextjs-patterns` require defense-in-depth at every entry point.
- Decision: Put `appearance.variables` on `ClerkProvider` in `app/layout.tsx` pointing to CSS tokens (`var(--color-ink)`, `var(--color-cream)`, etc.), and put `elements` classes only on `<SignIn />`, `<SignUp />`, and `<UserButton />` individually (with `max-h-none` on inputs), because `elements` on `ClerkProvider` leak into the `<UserProfile />` modal.
- Decision: Add `loading.tsx` next to protected pages that call `await requireUserId()` (such as `app/page.tsx` and `app/design-system/page.tsx`) and keep `<Suspense>` around `<SignIn />` and `<SignUp />`, because `next.config.ts` enables `cacheComponents: true`.

## Context

- Design references:
  - `public/admuse-assets/prompt-assets/admuse-signin.png`
  - `public/admuse-assets/prompt-assets/admuse-signup.png`
- Existing files inspected:
  - `app/globals.css`, `app/layout.tsx`, `app/page.tsx`, `app/design-system/page.tsx`
  - `proxy.ts`, `next.config.ts`, `package.json` (`@clerk/nextjs` `^7.15.3`, `next` `16.5.1`)
  - `app/sign-in/[[...sign-in]]/page.tsx`, `app/sign-up/[[...sign-up]]/page.tsx`
  - `components/studio/chat-sidebar.tsx`, `components/studio/studio-shell.tsx`, `components/ui/nav.tsx`, `components/ui/decorations.tsx`
- Skills loaded: `clerk-setup`, `clerk-nextjs-patterns` (`references/middleware-strategies.md`, `references/server-actions.md`).
- Earlier plans: [01-design-system.md](01-design-system.md), [02-studio.md](02-studio.md).

## Design

- **Principle:** Defense in depth — `proxy.ts` provides an optimistic redirect for signed-out visitors, while `requireUserId()` in `lib/auth.ts` is the authoritative server-side gate on every protected page and Server Action.
- **Data:** No database tables yet. `requireUserId()` returns the verified Clerk `userId: string` via `await auth()` / `await auth.protect()`.
- **Flow:**
  1. Request arrives at `proxy.ts` (`clerkMiddleware`) -> public routes (`/sign-in(.*)`, `/sign-up(.*)`, `/pricing(.*)`) pass through; any other route calls `await auth.protect()` [network/session check] to redirect signed-out visitors to `/sign-in`.
  2. Protected page (`app/page.tsx`, `app/design-system/page.tsx`) calls `await requireUserId()` at the top before rendering any data, wrapped by `loading.tsx` for `cacheComponents: true`.
  3. Server Actions (e.g. `lib/actions/studio.ts` auth-verified action boundary) call `const userId = await requireUserId()` as their first line before any input validation or work.
  4. Signed-out visitor on `/sign-in` or `/sign-up` sees the floating top nav (`AdMuse`, `STUDIO`, `PRICING`, bell — no credits/avatar) and the `CornerFrame` split-screen billboard with `<SignIn />` or `<SignUp />`.
- **Invariants:**
  - **Ownership / Auth boundary (Invariant 1):** Every protected page and Server Action starts with `await requireUserId()`.
  - **Design tokens:** All auth page colors, radii, shadows, and typography use `@theme` tokens from `app/globals.css` and `components/ui/` primitives (`BrandLogo`, `CornerFrame`, `Pill`, `Button`).
  - **Clerk theming isolation:** `ClerkProvider` only sets `variables` and routing URLs; `elements` classes live on individual `<SignIn />`, `<SignUp />`, and `<UserButton />` components with `max-h-none` on inputs.
- **Failure modes:**
  - Unauthenticated direct call to a Server Action (bypassing `proxy.ts`): `requireUserId()` calls `auth.protect()` / throws `Unauthorized` before any logic runs.
  - Cache Components prerender failure: `loading.tsx` on protected pages and `<Suspense>` around `<SignIn />` / `<SignUp />` prevent `next build` uncached-data errors.
  - Missing Google OAuth or email/password in Clerk dev instance: documented clearly in `You need to.` if not configurable via CLI/MCP.
- **Trade-offs:** Chosen: Clerk's prebuilt `<SignIn />` and `<SignUp />` styled via `appearance` inside the custom billboard shell; Rejected: building custom headless auth forms with `useSignIn()`/`useSignUp()`, which would duplicate Clerk's verification, MFA, OAuth callbacks, and error handling.

### UI & Token Mapping (from `admuse-signin.png` & `admuse-signup.png`)

- **Top bar (auth pages & `/pricing`):** Floating pill (`rounded-pill border border-ink-border bg-cream shadow-nav`) with `BrandLogo` (`size="sm"`), `STUDIO` (`/`) and `PRICING` (`/pricing`) links, and `Button` (`variant="circle" size="sm"`) with `Bell` icon. No credits pill or user avatar when signed out.
- **Billboard container:** Centered `CornerFrame` (`max-w-5xl w-full p-5 sm:p-8`) on `bg-cream` with subtle `AmbientGlow`.
- **Grid:** 2-column grid on `lg:` (`grid-cols-1 lg:grid-cols-2 gap-8 items-center`).
  - `/sign-in`: Form column left, image card right (`samples (5).png` — Lumière perfume).
  - `/sign-up`: Image card left (`samples (6).png` — mint/gold headphones), form column right (mirrored).
- **Form column header:** Mint `Pill` (`SIGN IN` / `SIGN UP`), `font-display` heading (`Continue with AdMuse` / `Create your AdMuse account`), muted subtitle (`text-ink-muted`).
- **Clerk `<SignIn />` / `<SignUp />` `elements`:**
  - Card/root: `bg-transparent shadow-none border-0 w-full max-w-md` (header hidden or matched cleanly so our `Pill` + `h1` + subtitle don't duplicate Clerk's header).
  - Inputs: `rounded-pill border border-ink-border bg-cream px-4 py-3 text-sm text-ink max-h-none focus:border-ink-border-strong`.
  - Primary button: `rounded-pill bg-ink text-cream hover:bg-ink/90 py-3 font-medium`.
  - Social button (`Continue with Google`): `rounded-pill border border-ink-border bg-cream text-ink hover:bg-cream-subtle py-2.5`.
- **Image card:** `rounded-card overflow-hidden relative aspect-[4/5] shadow-card` with floating frosted callout (`bg-cream/85 backdrop-blur-sm rounded-inner p-4 max-w-[200px]` + short `bg-teal h-0.5 w-8` accent).
- **Mobile (390 px):** Single-column stack; form column appears first (`order-1`) and image card stacks below or compacts cleanly without horizontal overflow.
- **Sidebar account menu (`ChatSidebar`):** Above the bottom `<Barcode />`, render `<UserButton showName />` inside a clean `rounded-inner border border-ink-border/40 bg-cream-subtle/60 px-2.5 py-2` container (using `<Suspense>` if needed). In `TopNav`, replace the static `AM` avatar button with `<UserButton />` (falling back to sign-in link when signed out).

## Cost

0 Cloudinary generations. 0 paid API calls.

## Steps

- [ ] 1. Create `lib/auth.ts` with `requireUserId()` using `await auth.protect()` (and `getOptionalUserId()` if needed for `/pricing`), plus `lib/actions/studio.ts` with `requireUserId()` on every Server Action. (check: `npm run typecheck`)
- [ ] 2. Update `proxy.ts` with an explicit public-route allow-list (`/sign-in`, `/sign-up`, `/pricing`) and `await auth.protect()` for all other routes, without `createRouteMatcher`. (check: `npm run typecheck`)
- [ ] 3. Update `app/layout.tsx` (`ClerkProvider` with CSS token `variables` and auth route props), add `requireUserId()` + `app/loading.tsx` to `app/page.tsx`, and add `requireUserId()` + `app/design-system/loading.tsx` to `app/design-system/page.tsx`. (check: `npm run typecheck`)
- [ ] 4. Create shared auth billboard shell (`components/auth/auth-billboard.tsx`) and update `app/sign-in/[[...sign-in]]/page.tsx` and `app/sign-up/[[...sign-up]]/page.tsx` to match `admuse-signin.png` and `admuse-signup.png` with tokenized `<SignIn />` and `<SignUp />`. (check: `npm run lint && npm run typecheck`)
- [ ] 5. Create minimal public `app/pricing/page.tsx` with the floating `TopNav`/auth header and placeholder pricing card, and wire `TopNav` navigation between `/` (`STUDIO`) and `/pricing` (`PRICING`). (check: `npm run typecheck`)
- [ ] 6. Add Clerk `<UserButton showName />` at the bottom of `components/studio/chat-sidebar.tsx` (above the barcode) and wire `<UserButton />` into `components/ui/nav.tsx` (`TopNav`). (check: `npm run lint && npm run typecheck && npm run build`)
- [ ] 7. Verify Clerk setup (`npx -y clerk@latest doctor`), inspect/configure Email+Password, Name, and Google OAuth on the Clerk dev instance if linked, and test redirects, auth pages, and studio at 1440 px and 390 px. (check: `npm run build`, Playwright/browser screenshots, `curl` redirect checks)

## Files

- Create: `lib/auth.ts`
- Create: `lib/actions/studio.ts`
- Create: `app/loading.tsx`
- Create: `app/design-system/loading.tsx`
- Create: `app/pricing/page.tsx`
- Create: `components/auth/auth-billboard.tsx`
- Change: `proxy.ts`
- Change: `app/layout.tsx`
- Change: `app/page.tsx`
- Change: `app/design-system/page.tsx`
- Change: `app/sign-in/[[...sign-in]]/page.tsx`
- Change: `app/sign-up/[[...sign-up]]/page.tsx`
- Change: `components/studio/chat-sidebar.tsx`
- Change: `components/studio/studio-shell.tsx`
- Change: `components/ui/nav.tsx`

## Acceptance criteria

- WHEN a signed-out visitor visits `/` or `/design-system` THE APP SHALL redirect them to `/sign-in`.
- WHEN a signed-out visitor visits `/pricing`, `/sign-in`, or `/sign-up` THE APP SHALL render the page without redirecting.
- WHEN a visitor views `/sign-in` or `/sign-up` at 1440 px or 390 px THE APP SHALL render the split-screen `CornerFrame` billboard matching the design with Clerk's `<SignIn />` / `<SignUp />` styled with AdMuse tokens, Email + Password, and Continue with Google.
- WHEN a Server Action in `lib/actions/studio.ts` is called without a valid Clerk session THE APP SHALL reject the request via `requireUserId()` before running any action logic.
- WHEN a signed-in user opens `/` THE APP SHALL display Clerk's `<UserButton showName />` at the bottom of `ChatSidebar` (above the barcode) and `<UserButton />` in `TopNav`.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`
- `npx -y clerk@latest doctor`
- Unauthenticated HTTP check: `GET /` redirects to `/sign-in`, `GET /pricing` returns 200, and unauthenticated Server Action call fails auth check.
- Screenshots at 1440 px and 390 px of `/sign-in`, `/sign-up`, `/pricing`, and `/` (when signed in with test user), compared against `admuse-signin.png` and `admuse-signup.png`.

## Risks and open questions

- Clerk development keys and instance OAuth settings (Google OAuth + Name field on sign-up) depend on whether the local Clerk app is already linked/configured; we will check with `clerk doctor` / `whoami` during build and report any Dashboard toggle needed.

## Result

Shipped Clerk authentication across AdMuse:
- `proxy.ts` allows `/sign-in`, `/sign-up`, and `/pricing` and calls `await auth.protect()` for all other routes without `createRouteMatcher`.
- `lib/auth.ts` exports `requireUserId()` and `getOptionalUserId()`, enforced at the top of `app/page.tsx`, `app/design-system/page.tsx`, and every Server Action in `lib/actions/studio.ts` (with `app/loading.tsx` and `app/design-system/loading.tsx` for `cacheComponents: true`).
- `components/auth/auth-billboard.tsx`, `app/sign-in/[[...sign-in]]/page.tsx`, and `app/sign-up/[[...sign-up]]/page.tsx` render the split-screen `CornerFrame` billboard from `admuse-signin.png` and `admuse-signup.png` with Clerk's `<SignIn />` and `<SignUp />` styled via `@theme` tokens.
- `app/pricing/page.tsx` provides a public pricing page, `components/ui/nav.tsx` wires `<UserButton />` and `STUDIO`/`PRICING` links, and `components/studio/chat-sidebar.tsx` renders `<UserButton showName />` above the bottom barcode.

One-pass prompt: "Add Clerk auth with `proxy.ts` protecting every route except `/pricing`, `/sign-in`, and `/sign-up`, `requireUserId()` in `lib/auth.ts` on protected pages and Server Actions, split-screen `CornerFrame` billboard `/sign-in` and `/sign-up` pages styling Clerk `<SignIn />` and `<SignUp />` with `@theme` tokens, a public `/pricing` page, and `<UserButton showName />` at the bottom of `ChatSidebar` plus `<UserButton />` in `TopNav`."

## What we learned

With `cacheComponents: true` in Next.js 16, protected pages that call `await auth.protect()` need a sibling `loading.tsx` boundary, and `@clerk/nextjs` v7 (`@clerk/ui` Core 3) uses `colorForeground` / `colorMutedForeground` / `colorInput` / `colorInputForeground` in `ClerkProvider` `appearance.variables` instead of the older `colorText` / `colorInputBackground` keys.
