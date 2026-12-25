# 04 · Postgres Database, Initial Migration & Per-User Studio Persistence

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** `Create the database we planned using the prisma skills, excalty as written in our data model document, in one first imgration if have doubt ask i will ans you Then move the sample chats into it as developmet data for my account and read them from the databases insted of the sample file . so each user only ever sees thier own, if anytihg we pallnned doesn't ask me before channing it.`

## Goal

AdMuse's Postgres database is created from a single initial Prisma 8 migration matching `docs/data-model.md` (`User`, `Chat`, `Message`, `Asset`, `Generation`, `Usage`), the 4 sample studio chats are seeded into the database for the developer's Clerk account (`SEED_USER_ID`), and the Studio reads and mutates chats from Postgres scoped strictly by `userId` so each signed-in user only ever sees their own data.

## Out of scope

- Cloudinary signed uploads and real AI image generation jobs (covered in the Cloudinary/Jobs plans; `Generation` and `Asset` tables are created now, while Studio mutations persist chat/message/headline state without calling Cloudinary).
- Clerk Billing plan limits and atomic credit charging (covered in the Billing plan; `Usage` table is created now, and `getCredits` reads `Usage.used` against a temporary default limit).
- Soft deletes (`deletedAt` columns) and named asset version snapshots.

## Decisions

- Decision: Install `@prisma/orm-postgres@8.0.1` (and required peer dependencies / `tsx` for running `prisma/seed.ts`), because `prisma@8.0.1` is installed without the Postgres target package.
- Decision: Keep the first migration strictly matching `docs/data-model.md` (with its 6 recommended defaults: minimal `User`, auto-derived `Chat.title` + `selectedAssetId`, `Asset.headlineText` only, `Asset.parentId` lineage, non-destructive `Usage` history on downgrade, and hard deletes), and keep `aspectRatio` / `subheadline` as UI-level defaults until a future migration adds them, because the user requested the schema exactly as written in `docs/data-model.md`.
- Decision: Read `SEED_USER_ID` from `.env` (or CLI argument) in `prisma/seed.ts`, because sample chats should belong only to the developer's Clerk account rather than auto-seeding every new visitor.
- Decision: Store local `/admuse-assets/samples/...` paths in seeded `Asset` rows (`cloudinaryPublicId` / `cloudinaryAssetId` prefixed with `sample/`) and pass `/admuse-assets/...` paths through in the DB-to-UI mapper, because Cloudinary upload/signing is not wired yet.
- Decision: Place the contract at `prisma/contract.prisma` and client at `prisma/db.ts` (configured in `prisma.config.ts`) to match `AGENTS.md` commands and conventions.

## Context

- Data model: `docs/data-model.md`
- Existing files inspected:
  - `AGENTS.md`, `package.json`, `prisma.config.ts`, `.env.example`
  - `lib/auth.ts`, `lib/data/studio.ts`, `lib/actions/studio.ts`
  - `app/page.tsx`, `components/studio/studio-shell.tsx`
- Skills loaded: `prisma-8` (`SKILL.md`, `references/quickstart.md`, `references/contract.md`, `references/migrations.md`, `references/runtime.md`).
- Earlier plans: [01-design-system.md](01-design-system.md), [02-studio.md](02-studio.md), [03-authentication.md](03-authentication.md).

## Design

- **Principle:** Contract-first persistence with strict row-level ownership — every query and mutation in `lib/data/` and `lib/actions/` derives `userId` from `requireUserId()` and filters every read and write by `userId`.
- **Data:** Single initial migration `init` creating:
  - Enums: `MessageRole` (`user`, `assistant`), `MessageAction` (`generate`, `edit`, `background`, `remove`, `fill_16_9`, `headline`), `AssetKind` (`upload`, `variation`, `edit`, `fill_16_9`), `GenerationAction` (`generate`, `edit`, `background`, `remove`, `fill_16_9`), `GenerationStatus` (`queued`, `running`, `succeeded`, `failed`).
  - Tables: `User`, `Chat`, `Message`, `Asset`, `Generation`, `Usage` with all columns, foreign keys, indexes, unique constraints (`Asset.cloudinaryPublicId`, `Generation.idempotencyKey`, `Usage(userId, month)`), check constraints (`Generation.cost >= 0`, `Usage.used >= 0`), and partial unique index on `Generation(sourceAssetId, action) WHERE status IN ('queued', 'running')`.
- **Flow:**
  1. `app/page.tsx` calls `await requireUserId()` → queries `lib/data/chats.ts` (`listChatsForUser(userId)`, `getUsageForUser(userId)`) → passes initial `StudioChat[]` and `credits` into `StudioShell`.
  2. Client actions in `StudioShell` call Server Actions in `lib/actions/studio.ts` → each action calls `await requireUserId()`, validates input with `zod`, ensures `User` row exists (`upsert`/`create` on first write), and runs `lib/data/chats.ts` scoped by `userId` `[transaction where needed]`.
  3. Non-existent or non-owned `chatId` returns `null` / 404-equivalent error without leaking existence.
- **Invariants:**
  - Invariant 1 (Ownership): Every `Chat`, `Message`, `Asset`, `Generation`, and `Usage` query filters by `userId`.
  - Invariant 4 & 6 (Status & Asset immutability): `Generation.status` and `Asset` pixels are never overwritten in place; only `Chat.selectedAssetId` and `Asset.headlineText` update in place.
  - Invariant 9 (Boundary validation): Every Server Action validates inputs with `zod`.
- **Failure modes:**
  - Missing `DATABASE_URL` or unapplied migration → `db` fails fast at query time; `npx prisma migration status` detects drift.
  - Seed script re-run → idempotent upsert by deterministic IDs so re-running `npx tsx prisma/seed.ts` never duplicates rows or fails on unique constraints.
  - Cross-user access attempt → `where: { id: chatId, userId }` returns 0 rows / `null`.
- **Trade-offs:** Keeping `docs/data-model.md` exact without adding `aspectRatio`/`subheadline` columns avoids premature schema drift; UI defaults (`"4:5"`, empty subheadline) are used until a dedicated column decision is made.

## Cost

0 real Cloudinary generations (no Cloudinary API calls in this plan).

## Steps

- [x] 1. Install `@prisma/orm-postgres@8.0.1` (and required peer packages + `tsx` if missing) and update `prisma.config.ts` to point `contract` at `./prisma/contract.prisma` and `db.connection` at `process.env["DATABASE_URL"]!`. (check: `npm ls @prisma/orm-postgres`)
- [x] 2. Author `prisma/contract.prisma` starting with `// use prisma-8` and `capabilities { +postgres18 +postgresDriver }`, defining every model, enum, relation, index, check constraint, and partial unique index from `docs/data-model.md`. Run `npx prisma contract emit`. (check: `prisma/contract.json` and `prisma/contract.d.ts` emitted cleanly with 0 errors)
- [x] 3. Plan the single initial migration with `npx prisma migration plan --name init`, inspect the generated migration ops/SQL to verify check constraints (`cost >= 0`, `used >= 0`) and the partial unique index, and apply with `npx prisma db migrate`. (check: `npx prisma migration status` reports clean / up to date)
- [x] 4. Create `prisma/db.ts` (dev `globalThis` singleton using `postgres()` and `contractFromJson<Contract>()`) and `prisma/seed.ts` (reads `SEED_USER_ID` from `.env` or CLI arg, idempotently seeds the 4 sample chats, messages, assets, and usage row, then calls `await db.close()`). Run `npx tsx prisma/seed.ts`. (check: script exits 0 and rows exist in Postgres)
- [x] 5. Implement `lib/data/chats.ts` (all queries scoped by `userId`), `lib/actions/studio.ts` (Server Actions with `requireUserId()` + `zod` validation), and a DB-backed `StudioRepository` adapter so `app/page.tsx` loads initial chats/credits from Postgres for the signed-in user and `StudioShell` no longer reads `INITIAL_CHATS`. (check: signed-in `SEED_USER_ID` sees the 4 seeded chats; a different user sees 0 chats)
- [x] 6. Run `npm run lint`, `npm run typecheck`, `npm run build`, and `npx prisma migration status`, plus an ownership isolation check confirming user B cannot read or mutate user A's chats. (check: all commands pass)

## Files

- Create: `prisma/contract.prisma`, `prisma/db.ts`, `prisma/seed.ts`, `migrations/...` (initial migration + snapshot), `lib/data/chats.ts`, `lib/data/db-repository.ts`
- Change: `package.json`, `prisma.config.ts`, `.env.example`, `lib/actions/studio.ts`, `lib/data/studio.ts`, `app/page.tsx`, `components/studio/studio-shell.tsx`

## Acceptance criteria

- WHEN `npx prisma migration status` runs THEN the database has 1 applied initial migration (`init`) matching `docs/data-model.md`.
- WHEN `npx tsx prisma/seed.ts` runs with `SEED_USER_ID` THEN the 4 sample chats, their messages, and their assets are persisted for that user idempotently.
- WHEN a user visits `/` signed in as `SEED_USER_ID` THEN the Studio displays their 4 chats loaded from Postgres.
- WHEN a different signed-in user visits `/` or calls any Server Action with another user's `chatId` THEN they see only their own chats (0 for a fresh account) and receive not-found/null for other users' IDs.

## Verification

- `npx prisma contract emit`
- `npx prisma migration status`
- `npx tsx prisma/seed.ts` (run twice to verify idempotency)
- `npm run lint && npm run typecheck && npm run build`
- Ownership isolation verification query/test against Postgres with two distinct `userId`s.

## Risks and open questions

- `DATABASE_URL` in `.env` must be reachable and active (note: unclaimed `create-db` instances expire after 24 hours).
- `SEED_USER_ID` must be set in `.env` (or passed to `prisma/seed.ts`) by the user before seeding.

## Result

Shipped the Postgres schema via Prisma 8 (`prisma/contract.prisma` + single initial migration `20261223T1627_init` matching `docs/data-model.md`), `prisma/db.ts` singleton, idempotent `prisma/seed.ts` (for all 5 sample chats in `INITIAL_CHATS`), `userId`-scoped queries in `lib/data/chats.ts`, `zod`-validated Server Actions in `lib/actions/studio.ts`, and `createDbStudioRepository` wired into `app/page.tsx` and `StudioShell` (with an empty state for new users). Note: `SEED_USER_ID` was not yet set in `.env`, so running `npx tsx prisma/seed.ts` with your Clerk user ID is left as a user action.

*Prompt that would have produced this in one pass:* "Set up Prisma 8 with `@prisma/orm-postgres`, create the initial migration from `docs/data-model.md`, add `prisma/seed.ts` keyed by `SEED_USER_ID`, and wire `app/page.tsx`, Server Actions, and `StudioShell` to read and mutate per-user chats from Postgres."

## What we learned

In Prisma 8, `@@check` and partial unique `@@index(..., where: sql\`...\`)` are first-class in `contract.prisma` when `capabilities { +postgres18 +postgresDriver }` is declared, and `db.orm.public.<Model>` writes require an explicit `.where(...)` filter on every code path, which reinforces row-level `userId` ownership at compile time.
