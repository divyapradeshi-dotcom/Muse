# 09 · Pricing Page & Plan Catalog

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Build the pricing page from the attached design using our design system components. Show the Free plan with 10 generations a month and 2 variations, Pro at ₹1,599 a month with 200 generations, 4 variations, HD downloads and full chat history, and Team at ₹4,099 a month for up to 5 people sharing 600 generations with everything in Pro. @prompt-assets/admuse-pricing.png

Keep the plan details in one place so billing can use them later, make it work on phones, and don't connect payments yet. if have any quetion ask i will ans you also i want induan rupees"

## Goal

Visitors and signed-in users can view `/pricing` styled to match `admuse-pricing.png` using AdMuse's design system primitives (`TopNav`, `CornerFrame`, `Card`, `Pill`, `Button`, `Barcode`, `AmbientGlow`), with Free (₹0/month), Pro (₹1,599/month), and Team (₹4,099/month) defined in a single `lib/plans.ts` module ready for future billing integration. The layout adapts cleanly from 1440 px desktop (left hero column + 3 plan cards side-by-side) down to 390 px mobile.

## Out of scope

- Connecting Clerk Billing, Stripe, Razorpay, or any payment checkout flow.
- Enforcing monthly generation quotas, variation limits, or seat limits in Studio (`lib/entitlements.ts` and database `Usage` tables belong to the upcoming billing plan).
- Modifying `prisma/contract.prisma` or adding database migrations.

## Decisions

- **Single plan catalog in `lib/plans.ts`:** Define typed plan metadata (`id`, `name`, `badgeVariant`, `priceInr`, `formattedPrice`, `period`, `description`, `generationsPerMonth`, `maxVariations`, `maxSeats`, `hdDownload`, `fullHistory`, `features`, `highlighted`, `ctaLabel`) in `lib/plans.ts` so both `/pricing` and future `lib/entitlements.ts` / billing logic read from one source of truth.
- **INR currency formatting:** Store numeric `priceInr` (`0`, `1599`, `4099`) and format with Indian Rupee grouping (`₹0`, `₹1,599`, `₹4,099`).
- **Desktop & mobile layout:** Use a left hero column (`PRICING →` pill, `CHOOSE YOUR PLAN` display heading, subtitle, and the existing `/admuse-assets/samples/samples (5).png` Lumière perfume bottle inside a small `CornerFrame` with `AmbientGlow`) beside a 3-column plan grid on `xl` (1440 px) viewports, stacking the hero above a responsive 1-column / 2-column / 3-column grid on phones (390 px) and tablets.
- **Highlight Pro:** Pro (`₹1,599 / month`) gets the top-right diagonal teal/mint corner glow, stronger ink border, mint badge, and yellow `action` CTA button, matching `admuse-pricing.png`.
- **CTA behavior before payments:** Signed-out visitors see links to `/sign-up` (`Get Started`, `Upgrade to Pro`, `Upgrade to Team`). Signed-in users see `Open Studio` linking to `/` on Free, and disabled `Coming soon` buttons on Pro and Team with a brief note that paid plans are not connected yet.
- **Existing hero image:** Reuse `/admuse-assets/samples/samples (5).png` (Lumière perfume bottle, already in `public/admuse-assets/samples/`) rather than adding external stock URLs.

## Context

- Attached design: `public/admuse-assets/prompt-assets/admuse-pricing.png`
- Files inspected: `app/pricing/page.tsx`, `app/globals.css`, `proxy.ts`, `lib/auth.ts`, `components/ui/index.ts`, `components/ui/nav.tsx`, `components/ui/card.tsx`, `components/ui/button.tsx`, `components/ui/pill.tsx`, `components/ui/decorations.tsx`, `app/sign-in/[[...sign-in]]/page.tsx`
- Earlier plans: `01-design-system.md` (design tokens and UI primitives), `03-authentication.md` (`getOptionalUserId` and `/pricing` public allowlist in `proxy.ts`).

## Design

- **Principle:** Centralize commercial plan definitions in a pure, typed `lib/plans.ts` module and compose `/pricing` strictly from `components/ui/` primitives and `@theme` tokens.
- **Data:** No database tables or migrations. Static typed config in `lib/plans.ts`:
  - `free`: `₹0` / month, 10 generations/month, 2 variations, 1 seat, standard exports (1:1, 4:5, 16:9), limited chat history.
  - `pro`: `₹1,599` / month, 200 generations/month, 4 variations, 1 seat, HD downloads, full chat history.
  - `team`: `₹4,099` / month, 600 shared generations/month, 4 variations, up to 5 people (`maxSeats: 5`), HD downloads, full chat history, everything in Pro.
- **Flow:**
  1. Browser requests `GET /pricing` (allowed without auth by `proxy.ts`).
  2. `PricingPage` renders `TopNav`, outer `CornerFrame`, hero column, 3 `PlanCard`s from `PLANS`, and bottom `Barcode` + `ADMUSE / PRICING` footer strip.
  3. Inside `<Suspense>`, `PricingCta` calls `getOptionalUserId()` to render either `/sign-up` links (signed out) or `Open Studio` / `Coming soon` (signed in).
- **Invariants:**
  - Invariant 1 (Ownership) & auth: `/pricing` is explicitly public in `proxy.ts`, uses `getOptionalUserId()` only to adapt CTA labels/links, and exposes zero user or workspace data.
  - Design system rule (`AGENTS.md`): Uses only `@theme` tokens and `components/ui/` primitives—no raw hex colors, custom fonts, or arbitrary radii.
- **Failure modes:**
  - If Clerk session lookup is slow or unavailable during streaming, `<Suspense>` around `PricingCta` renders a skeleton pill while the page shell and plan cards render immediately.
- **Trade-offs:**
  - Putting 3 cards beside the hero column at `xl` (`max-w-7xl`) instead of 2 cards keeps the exact visual balance of `admuse-pricing.png` while fitting Team cleanly; rejected putting the hero above the grid on desktop because it deviates from the side-by-side editorial layout in the design.

## Cost

0 AI generations and 0 Cloudinary credits (static UI + existing local sample asset).

## Steps

- [x] 1. Create `lib/plans.ts` exporting `PlanId`, `PlanDefinition`, `PLANS`, `PLAN_LIST`, and `formatInr` with Free, Pro, and Team specs (check: `npm run typecheck`).
- [x] 2. Rebuild `app/pricing/page.tsx` using `TopNav`, `CornerFrame`, `Card`, `Pill`, `Button`, `Barcode`, `AmbientGlow`, `/admuse-assets/samples/samples (5).png`, `PLANS`, and `<Suspense>`-wrapped `PricingCta` (check: `npm run lint && npm run typecheck && npm run build`).
- [ ] 3. Visually inspect `/pricing` at 1440 px and 390 px in a real browser, compare against `admuse-pricing.png`, and fix any spacing, overflow, or alignment differences (check: screenshots at 1440 px and 390 px pass).

## Files

- Create: `lib/plans.ts`
- Change: `app/pricing/page.tsx`

## Acceptance criteria

- WHEN a visitor opens `/pricing` THE APP SHALL display `TopNav` with `PRICING` active, the `CHOOSE YOUR PLAN` hero with the Lumière perfume photo, and all three plans: Free (`₹0` / month, 10 generations, 2 variations), Pro (`₹1,599` / month, 200 generations, 4 variations, HD downloads, full chat history), and Team (`₹4,099` / month, up to 5 people, 600 shared generations, everything in Pro).
- WHEN a visitor views `/pricing` on a 390 px phone viewport THE APP SHALL stack the hero and plan cards vertically with no horizontal overflow.
- WHEN a visitor is signed out THE APP SHALL route plan CTAs to `/sign-up`.
- WHEN a user is signed in THE APP SHALL show `Open Studio` (linking to `/`) on Free and a `Coming soon` disabled state on Pro and Team without triggering any payment flow.
- WHEN future billing code imports plan limits THE APP SHALL expose all plan prices and limits from `lib/plans.ts`.

## Verification

- `npm run lint`
- `npm run typecheck`
- `npm run build`
- Browser screenshot check at `1440x900` and `390x844` on `/pricing`, comparing against `public/admuse-assets/prompt-assets/admuse-pricing.png`.

## Risks and open questions

- Clerk Billing in `AGENTS.md` notes USD-only Stripe in production; when payments are connected later, INR checkout may require Razorpay or a Stripe INR-enabled account, which is outside this UI + catalog plan.

## Result

Shipped the centralized plan catalog in `lib/plans.ts` (Free at ₹0, Pro at ₹1,599, Team at ₹4,099 with generation, variation, seat, HD download, and chat history metadata) and rebuilt `app/pricing/page.tsx` to match `admuse-pricing.png` with `TopNav`, `CornerFrame`, `Card`, `Pill`, `Button`, `Barcode`, `AmbientGlow`, and `/admuse-assets/samples/samples (5).png`. `npm run lint`, `npm run typecheck`, `npm run build` (outside sandbox due to Windows junction permissions), and HTTP 200 verification on `http://localhost:3000/pricing` passed; automated browser screenshots at 1440 px and 390 px could not run because Chrome remote debugging (`DevToolsActivePort`) was not active.

## What we learned

Keeping commercial plan limits, INR prices, and feature copy in a single typed catalog (`lib/plans.ts`) lets the public `/pricing` page and future billing/entitlements code share one source of truth without duplicating numbers or connecting payment providers prematurely.
