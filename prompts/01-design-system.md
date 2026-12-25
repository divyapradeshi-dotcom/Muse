# 01 · Design system tokens, primitives, and dev showcase

Status: done

**Request:** `@[public/admuse-assets/prompt-assets/admuse-design-system.png] Build a design system exactly as shown in our tiles image. Turn every color, font size, radius, and glow into theme token and every element into the reusable component with its state. Then add the page that shows them all in development only so we can compare it with the image to desktop and phone. If you have any question, ask me. Do not take decision as your own.`

## Goal

Establish AdMuse's visual language in `app/globals.css` (`@theme`) and `components/ui/`, turning every color, font size, radius, spacing step, and glow from `admuse-design-system.png` into reusable Tailwind v4 theme tokens and stateful React primitives, and expose a development-only `/design-system` page (returning 404 in production) for visual comparison at 1440 px desktop and 390 px phone viewports.

## Out of scope

- Authentication, Clerk integration, or user session checks (added in the authentication plan).
- Database schema, Prisma models, or API routes.
- Real Cloudinary image generation or uploads.
- Building the full Studio, Pricing, or Profile pages beyond the reusable UI primitives and the `/design-system` showcase.

## Decisions

- Decision: Install `lucide-react` for all UI icons because `AGENTS.md` requires icons from a chosen library and the user selected `lucide-react`.
- Decision: Use existing images from `public/admuse-assets/samples/` where appropriate and free stock/SVG placeholders for the rest (hero portrait/avatar and 3 Image Styles thumbnails) because the user chose this option; any external stock host (if used) will be allowed in `next.config.ts`.
- Decision: Host the development-only showcase at `/design-system` and call `notFound()` when `process.env.NODE_ENV !== "development"` because the user selected `/design-system` returning 404 in production.
- Decision: Replace `Geist` and `Geist_Mono` in `app/layout.tsx` with `Space Grotesk` (display) and `Inter` (body) via `next/font/google` because the design specifies them and the user approved switching root fonts.

## Context

- `AGENTS.md`: Brand rules (cream backgrounds, ink type, yellow only for main action), UI rules (`components/ui/` primitives, `app/globals.css` `@theme` tokens, no raw colors/fonts/radii elsewhere), verification at 1440 px and 390 px.
- `public/admuse-assets/prompt-assets/admuse-design-system.png`: Reference design system tile sheet.
- `app/globals.css`, `app/layout.tsx`, `next.config.ts`, `package.json`: Current Next.js 16.5.1 + Tailwind CSS v4.3.3 setup with `cacheComponents: true`.

## Design

- **Principle:** Single source of truth for visual tokens in CSS `@theme` and composable, state-aware UI primitives in `components/ui/`, with zero hardcoded colors, fonts, or radii in feature/page code.
- **Data:** None (static design tokens and client-side interactive states only).
- **Flow:** Request to `/design-system` -> server page checks `process.env.NODE_ENV !== "development"` and calls `notFound()` in non-dev -> renders the dev-only showcase composed exclusively of `components/ui/` primitives.
- **Invariants:**
  - Tokens live only in `app/globals.css` (`@theme`); components reference token utilities (`bg-cream`, `text-ink`, `bg-mint`, `text-teal`, `bg-yellow`, `font-display`, `rounded-card`, `shadow-glow-teal`, etc.).
  - Every interactive component supports explicit visual states (default, hover, focus-visible, active/selected, disabled, loading where applicable).
- **Failure modes:**
  - Production exposure: guarded at the top of `app/design-system/page.tsx` with `if (process.env.NODE_ENV !== "development") notFound();`.
  - Turbopack stale CSS cache: clear `.next/dev` if `globals.css` `@theme` edits do not hot-reload.
- **Trade-offs:**
  - Chose Tailwind v4 `@theme` CSS custom properties over a JS theme object so server and client components share tokens with zero runtime overhead. Strongest rejected option: CSS-in-JS or JS token map, which would duplicate Tailwind utilities and add client bundle weight.

## Cost

0 generations, 0 Cloudinary credits.

## Steps

- [x] 1. Install `lucide-react` and update `app/layout.tsx` to load `Space_Grotesk` and `Inter` via `next/font/google` with cream background and ink text defaults (check: `npm run typecheck`).
- [x] 2. Define all AdMuse theme tokens in `app/globals.css` using Tailwind v4 `@theme` (colors: `cream` `#FAF6ED`, `ink` `#0B0F1A`, `mint` `#CDEFE4`, `teal` `#6ECFC0`, `yellow` `#FFD45C`, plus semantic muted/border/surface tokens; font families: `display`, `sans`; font sizes: `hero`, `h1`, `h2`, `h3`, `body`, `sm`, `xs`; radii: `card`, `inner`, `input`, `sm`, `pill`; shadows/glows: `glow-teal`, `glow-mint`, `glow-yellow`, `card`, `nav`; 8pt spacing scale) (check: `npm run build`).
- [x] 3. Build reusable UI primitives in `components/ui/` with full interactive states (hover, focus-visible, active, disabled):
  - `brand-logo.tsx`: AdMuse wave mark + wordmark.
  - `button.tsx`: `primary` (ink), `action` (yellow + glow), `secondary` (outlined), `ghost` (mint), and `icon` square button variants, supporting icons, loading/disabled states.
  - `pill.tsx`: `mint` (`PRO`, `AI ENHANCED`, `1:1`), `subtle` (`FREE`, `4:5`, `16:9`), `outline` (`NEW`, `GENERATED`), and `credits` variants with optional icon/dot and interactive/selected state.
  - `input.tsx`: Text/email and password inputs (with show/hide toggle), leading icon, error/focus/disabled states.
  - `checkbox.tsx`: Rounded-square teal-checked checkbox with label and focus/disabled states.
  - `card.tsx`: Section container card (`Card`) and action/feature card (`ActionCard` with mint icon badge, title, subtitle, circular arrow button).
  - `nav.tsx`: Top pill `TopNav` (logo, nav links with active ink pill, credits pill, notification bell button, avatar dropdown) and vertical `SideNav` (yellow active pill, outlined default pills).
  - `decorations.tsx`: `CornerFrame` (4-corner bracket frame), `Barcode` (vertical/horizontal decorative barcode), `ImageTile` (rounded-inner image container), and `AmbientGlow` (teal/mint background streaks).
  (check: `npm run lint` and `npm run typecheck`).
- [x] 4. Build the development-only `/design-system` page (`app/design-system/page.tsx`) matching `admuse-design-system.png` section-by-section (Top Nav, Hero Banner with corner brackets & teal glow, Color Palette, Typography, Buttons, Pills / Tags, Form Elements, Cards / Containers, Image Styles, Navigation, Other Elements, Spacing 8pt System), responsive for 1440 px desktop and 390 px phone, gated by `NODE_ENV === "development"` (check: `npm run build` and `npm run typecheck`).
- [x] 5. Verify `npm run lint`, `npm run typecheck`, `npm run build`, and dev 200 / prod 404 checks. (Visual browser screenshots at 1440 px and 390 px blocked because Chrome remote debugging was not active.)

## Files

- Create: `prompts/01-design-system.md`, `prompts/README.md`, `components/ui/brand-logo.tsx`, `components/ui/button.tsx`, `components/ui/pill.tsx`, `components/ui/input.tsx`, `components/ui/checkbox.tsx`, `components/ui/card.tsx`, `components/ui/nav.tsx`, `components/ui/decorations.tsx`, `components/ui/index.ts`, `app/design-system/page.tsx`, `app/design-system/showcase-client.tsx` (for interactive state demos like password toggle, checkbox, active nav/pills)
- Change: `package.json`, `app/layout.tsx`, `app/globals.css`, `next.config.ts` (if external stock image host is used)

## Acceptance criteria

- WHEN `NODE_ENV` is `"development"` and a user visits `/design-system` THE APP SHALL render the complete design system showcase matching `admuse-design-system.png` at both 1440 px and 390 px.
- WHEN `NODE_ENV` is `"production"` and a user visits `/design-system` THE APP SHALL return a 404 Not Found response.
- WHEN inspecting `components/ui/` and `app/design-system/` THE CODE SHALL use only `@theme` tokens from `app/globals.css` with no raw hex colors, font names, or arbitrary radii.
- WHEN interacting with buttons, pills, inputs, checkboxes, and navigation items THE COMPONENTS SHALL display distinct hover, focus-visible, active/selected, and disabled states.

## Verification

- `npm run lint`, `npm run typecheck`, and `npm run build` pass with zero errors.
- Screenshot `/design-system` at 1440 px desktop and 390 px phone and compare side-by-side with `public/admuse-assets/prompt-assets/admuse-design-system.png`.
- Confirm `curl -I http://localhost:3000/design-system` returns 200 in `npm run dev` and 404 in `npm run start` after `npm run build`.

## Risks and open questions

- None; all decisions (icon library, sample/placeholder images, route `/design-system`, and fonts `Space Grotesk` + `Inter`) were confirmed by the user.

## Result

Shipped Tailwind v4 `@theme` design tokens in `app/globals.css`, `Space Grotesk` + `Inter` root fonts in `app/layout.tsx`, reusable stateful UI primitives in `components/ui/`, and the development-only `/design-system` showcase page (`app/design-system/page.tsx` + `showcase-client.tsx`). `npm run lint`, `npm run typecheck`, `npm run build`, dev 200, and production 404 checks all passed. Visual screenshot comparison in Chrome DevTools was blocked because Chrome remote debugging (`DevToolsActivePort`) was not active.

## What we learned

Defining all colors, typography, radii, glows, and 8pt spacing once in CSS `@theme` keeps every primitive in `components/ui/` free of hardcoded values while supporting full interactive states. On Windows with Node 24/26, `turbopackPluginRuntimeStrategy: "forceWorkerThreads"` in `next.config.ts` avoids loopback TCP port conflicts during `next build`.
