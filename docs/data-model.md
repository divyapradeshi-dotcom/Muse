# AdMuse Data Model (Draft)

> **Status:** Draft for review — no database tables or migrations have been created yet.

## 1. What the App Needs to Remember

1. **Identity anchor (`User`)** — Links every piece of data to a signed-in Clerk user without duplicating email, name, or plan.
2. **Saved ad projects (`Chat`)** — Each conversation in the studio, its title, and which ad image is currently selected.
3. **Conversation history (`Message`)** — User prompts, action triggers (Generate, Edit, Background, Remove, 16:9 Fill), and assistant replies.
4. **Images (`Asset`)** — Uploaded product photos and AI-generated ad variations/edits stored in Cloudinary (`authenticated`), their lineage (`parentId`), dimensions, and optional headline overlay.
5. **AI jobs (`Generation`)** — The job queue and ledger for every paid AI operation, its status, cost, idempotency key, and Cloudinary target.
6. **Monthly quotas (`Usage`)** — Per-user, per-UTC-month generation counter used for atomic credit checks.

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    User ||--o{ Chat : owns
    User ||--o{ Asset : owns
    User ||--o{ Generation : owns
    User ||--o{ Usage : tracks

    Chat ||--o{ Message : contains
    Chat ||--o{ Asset : has
    Chat }o--o| Asset : "selectedAssetId"

    Message ||--o{ Generation : triggers
    Message }o--o| Asset : "inputAssetId (optional)"

    Asset ||--o{ Asset : "parentId (lineage)"
    Asset ||--o{ Generation : "sourceAssetId"
    Generation }o--o| Asset : "outputAssetId"
```

---

## 3. Tables, Columns & Rules

### 3.1 `User`
Thin foreign-key anchor for Clerk users. Clerk owns identity and billing.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `String` | **PK.** Clerk user ID (e.g. `user_2abc...`). Inserted on first write. |
| `createdAt` | `DateTime` | Default `now()`. |

**Rules:**
- Never copy `email`, `name`, or `plan` from Clerk.

---

### 3.2 `Chat`
One saved ad studio conversation.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `String` | **PK.** UUID / CUID. |
| `userId` | `String` | **FK → `User.id`**, indexed. |
| `title` | `String` | Short title (e.g. derived from first prompt). |
| `selectedAssetId` | `String?` | **FK → `Asset.id`** (nullable). Currently active ad image in the canvas. |
| `aspectRatio` | `String` | Default `"1:1"`. Active preview aspect ratio (`1:1`, `4:5`, `16:9`). |
| `createdAt` | `DateTime` | Default `now()`. |
| `updatedAt` | `DateTime` | Updated on new messages or selection changes. |

**Rules:**
- Every read/write filters by `userId`.
- Changing `selectedAssetId` is an in-place update (cheap presentation state).

---

### 3.3 `Message`
A single turn in a `Chat` (user request or assistant response).

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `String` | **PK.** UUID / CUID. |
| `chatId` | `String` | **FK → `Chat.id`**, indexed. |
| `userId` | `String` | **FK → `User.id`**, indexed (for direct ownership checks). |
| `role` | `Enum` | `user` \| `assistant`. |
| `action` | `Enum?` | `generate` \| `edit` \| `background` \| `remove` \| `fill_16_9` \| `headline` (nullable for plain text). |
| `prompt` | `String` | Up to 500 characters for user prompts. |
| `inputAssetId` | `String?` | **FK → `Asset.id`** (nullable). Product photo or image being refined. |
| `createdAt` | `DateTime` | Default `now()`. |

**Rules:**
- Messages are append-only; they are not edited after creation.
- Studio polls a narrow endpoint per `Message` every 2s while its `Generation` rows are active.

---

### 3.4 `Asset`
Every uploaded product photo and AI-generated image. **Pixels are immutable.**

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `String` | **PK.** UUID / CUID. |
| `userId` | `String` | **FK → `User.id`**, indexed. |
| `chatId` | `String` | **FK → `Chat.id`**, indexed. |
| `parentId` | `String?` | **FK → `Asset.id`** (nullable). Points to the source asset for edits/fills. |
| `kind` | `Enum` | `upload` \| `variation` \| `edit` \| `fill_16_9`. |
| `cloudinaryPublicId` | `String` | Unique. Deterministic for AI outputs: `generations/<generationId>`. |
| `cloudinaryAssetId` | `String` | Cloudinary `asset_id` (required for `image_to_image` references). |
| `width` | `Int` | Pixel width. |
| `height` | `Int` | Pixel height. |
| `format` | `String` | `jpg` \| `png` \| `webp`. |
| `bytes` | `Int` | File size in bytes (uploads ≤ 10 MB). |
| `headlineText` | `String?` | Nullable. Cheap presentation overlay rendered via signed URL. |
| `headlineStyle` | `String?` | Nullable. Preset headline style (`top_dark`, `top_light`, `bottom_dark`, `bottom_light`). |
| `subheadlineText` | `String?` | Nullable. Secondary copy line rendered below the headline. |
| `ctaText` | `String?` | Nullable. Short CTA badge text (e.g. `"Shop Now"`). |
| `showBrandLogo` | `Boolean` | Default `false`. Whether to overlay the workspace Brand Kit logo. |
| `createdAt` | `DateTime` | Default `now()`. |

**Rules:**
- Stored as `authenticated` in Cloudinary; browser only ever receives server-signed URLs.
- Edits never overwrite an existing `Asset`—they create a new `Asset` with `parentId` set.
- Only `headlineText` (cheap presentation data) updates in place.

---

### 3.5 `Generation`
The async job queue and credit ledger for every paid AI action.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `String` | **PK.** UUID / CUID (also used in `generations/<id>`). |
| `userId` | `String` | **FK → `User.id`**, indexed. |
| `messageId` | `String` | **FK → `Message.id`**, indexed. |
| `sourceAssetId` | `String?` | **FK → `Asset.id`** (nullable). Input image for the job. |
| `outputAssetId` | `String?` | **FK → `Asset.id`** (nullable). Set when job succeeds. |
| `action` | `Enum` | `generate` \| `edit` \| `background` \| `remove` \| `fill_16_9`. |
| `status` | `Enum` | `queued` \| `running` \| `succeeded` \| `failed`. |
| `cost` | `Int` | Credits charged (`1` per generated image; check constraint `cost >= 0`). |
| `variationIndex` | `Int` | Default `0`. The prompt variation slot (`0` or `1`); a retry reuses the failed slot. |
| `providerTaskId` | `String?` | Nullable. Cloudinary async Image Generation `task_id`, saved after an accepted start. |
| `idempotencyKey` | `String` | **Unique.** Prevents double-charging on retries/double-clicks (SQL state `23505`). |
| `usageMonth` | `String` | UTC month key (e.g. `2026-12`) so refunds credit the exact month charged. |
| `errorMessage` | `String?` | Nullable. Reason if `failed`. |
| `startedAt` | `DateTime?` | Set when transitioning to `running`. |
| `finishedAt` | `DateTime?` | Set when transitioning to `succeeded` or `failed`. |
| `createdAt` | `DateTime` | Default `now()`. |

**Rules:**
- **Forward-only status:** `queued` → `running` → `succeeded` | `failed` via compare-and-set (`updateMany` with expected status).
- **At most one live job per `(sourceAssetId, action, variationIndex)`** when `status IN ('queued', 'running')` (enforced via partial unique index), so each prompt runs two variation slots side by side while retries wait for their slot.
- **No transaction across network calls:** Reserve/charge in DB → call Cloudinary in `after()` → complete or fail+refund in DB.

---

### 3.6 `Usage`
Tracks monthly generation usage per user per UTC calendar month.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `String` | **PK.** |
| `userId` | `String` | **FK → `User.id`**. |
| `month` | `String` | UTC month `YYYY-MM` (unique with `userId`: `@@unique([userId, month])`). |
| `used` | `Int` | Default `0`. Check constraint: `used >= 0`. |
| `updatedAt` | `DateTime` | Default `now()`. |

**Rules:**
- Credits move **only inside a transaction** alongside the `Generation` rows they pay for.
- Atomic conditional increment: `UPDATE "Usage" SET used = used + cost WHERE userId = ... AND month = ... AND used + cost <= limit`.
- Refunds decrement `used` in the same transaction that marks `Generation.status = 'failed'`.

---

### 3.7 `BrandKit`
Workspace-scoped brand identity (brand name, accent color, and optional `authenticated` logo).

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `String` | **PK.** UUID. |
| `usageScope` | `String` | **Unique.** `user:<userId>` or `org:<orgId>`. |
| `userId` | `String?` | **FK → `User.id`** (`onDelete: SetNull`). |
| `brandName` | `String` | Default `""`. |
| `accentColor` | `String` | Default `"#FACC15"`. 6-digit hex color for CTA badges. |
| `logoPublicId` | `String?` | Nullable. Cloudinary public ID (`admuse/<scope>/brand/<uuid>`). |
| `logoAssetId` | `String?` | Nullable. Cloudinary asset ID. |
| `logoFormat` | `String?` | Nullable. Image format (`png`, `webp`, `jpg`). |
| `createdAt` | `DateTime` | Default `now()`. |
| `updatedAt` | `DateTime` | Updated on save. |

---

## 4. Open Decisions to Confirm

### Basics (Let's decide these first)
1. **`User` table scope:** Keep `User` to just `id` + `createdAt` (Recommended — Clerk owns email/name/plan), or cache any profile fields?
2. **`Chat` title & active image:** Auto-generate `Chat.title` from the first prompt (editable later) and store `selectedAssetId` on `Chat` (Recommended), or require a title upfront?
3. **Headline styling:** Store only `headlineText` for now (Recommended — simple, one column), or also store headline position/color/font size columns right away?

### Harder Questions (Saved for after the basics)
4. **Versions / branching:** When a user refines variation A, then goes back and refines variation B, is `parentId` on `Asset` enough to form a version tree, or do you want named "versions"/snapshots?
5. **Credits & plan changes mid-month:** If a user upgrades from Free (10) to Pro (200) mid-month, `Usage.used` stays as-is and `limit` comes live from Clerk Billing (`200`). What if they downgrade from Pro (used 50) back to Free (limit 10)? (Recommended: block new generations until next UTC month or upgrade, never delete usage history.)
6. **Deleting chats & accounts:** Should deleting a `Chat` or `User` hard-delete rows + enqueue Cloudinary asset cleanup, or soft-delete (`deletedAt`) first?
