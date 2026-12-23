# SikhyaSetu Nepal Edition — Release 1
## Phase 0: Implementation Plan (Read-Only Planning)

**Date:** 22 December 2026  
**Repository:** https://github.com/bipulkushwaha04-ICT/school-management-system  
**Branch / HEAD:** `main` / `b124f5b` (remote `origin/main` matches; working tree has only the untracked audit report `SIKHYASETU_NEPAL_EDITION_TECHNICAL_AUDIT.md`)  
**Production:** https://school-management-system-azure-xi.vercel.app — latest deployment `school-management-system-nbyyvpnho-bipul10.vercel.app` **Ready**, `/api/health` → `{"ok":true}`  
**Phase status:** Phase 0 only. No source, database, migration, dependency, environment, Git, GitHub, or Vercel changes were made.

---

## 1. Existing Architecture Assessment

| Area | Verified implementation | Key files |
|---|---|---|
| Framework | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4 | `package.json`, `next.config.ts` |
| Database | Neon PostgreSQL 18.7, Drizzle ORM, 9 migrations applied (`0000`–`0008`) | `src/db/schema.ts`, `drizzle/*.sql`, `drizzle/meta/_journal.json` |
| DB clients | `db` = `drizzle-orm/neon-http` (supports `db.batch`, not interactive transactions); `feePaymentPool` = `pg.Pool` for transactional SQL | `src/db/index.ts`, `src/lib/fee-payment-pool.ts` |
| Auth/session | scrypt password hashes; DB sessions; 7-day HttpOnly/SameSite=Lax cookie `sms_session`; rotation, revocation, password-change session cleanup | `src/lib/auth.ts`, `src/actions/auth.ts` |
| Roles | `admin`, `teacher`, `student`, `parent`; platform owner = user 1 + admin + configured email | `src/db/schema.ts`, `src/lib/platform-identity.ts`, `src/lib/platform-auth.ts` |
| Tenant isolation | `school_id` on all tenant tables; `currentSchoolId()` from session; all queries/actions filter by tenant; 70/70 security checks previously passed | `src/lib/tenant.ts`, `src/app/(app)/*`, `src/app/api/*` |
| Date handling | AD `YYYY-MM-DD` strings; `todayInTimeZone()` uses `Asia/Kathmandu`; `fmtDate()` formats AD; no BS conversion | `src/lib/date-validation.ts`, `src/lib/grading.ts` |
| Fee management | Categories, structures, invoices, items, partial payments, void/reverse/archive, integer paisa; `discount_paisa` columns exist but invoice creation hardcodes `0` | `src/app/(app)/fees/page.tsx`, `src/app/(app)/fees/invoices/[id]/page.tsx`, `src/app/(app)/fees/receipts/[id]/page.tsx`, `src/lib/money.ts` |
| Subscriptions | Plans + school subscriptions CRUD; `student_limit` display only; no enforcement, grace, entitlements, or billing | `src/actions/platform.ts`, `src/app/superadmin/plans/page.tsx`, `src/app/superadmin/subscriptions/page.tsx`, `src/db/schema.ts` |
| Settings/flags | Global `platform_settings` key/value; tenant `settings` key/value with `settingKey()` (`school 1` bare keys, others `s<id>:key`); **no feature-flag system exists** | `src/lib/grading.ts`, `src/app/superadmin/settings/page.tsx`, `src/actions/platform.ts` |
| Backup/restore | `/api/data?op=backup` JSON (version 2, no password hashes); restore requires every current tenant table and uses `db.batch` as one transaction; old backups will need compatibility handling when new tables are added | `src/app/api/data/route.ts` |
| Security | CSP/HSTS/nosniff/frame deny/referrer/permissions; cross-origin mutation 403 guard; login/contact/logo rate limits; private uploads; audit logs | `next.config.ts`, `src/proxy.ts`, `src/lib/request-security.ts`, `src/lib/auth.ts` |
| Tests | 33 unit tests across 6 files; browser QA suites previously passed (16/16 QA findings, 70/70 security, roles, logo, 42/42 a11y) | `tests/*.ts`, `package.json` scripts |
| Deployment | Vercel production; env names verified: `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `SUPERADMIN_EMAIL`, `BLOB_READ_WRITE_TOKEN`, `BLOB_STORE_ID`, `BLOB_WEBHOOK_PUBLIC_KEY` (values not exposed) | Vercel project `bipul10/school-management-system` |

### Current production data baseline (read-only verification)

- **Schools:** 1 (`Shree Jana Jagriti Secondary School`, active, approved).
- **School 1 subscription:** plan **Free** (id 1), `monthly_paisa = 0`, `student_limit = 50`, `status = active`, `starts_at = 2026-11-24`, `expires_at = NULL`, `trial_ends_at = NULL`.
- **School 1 students:** **41 total / 40 non-deleted** (one soft-deleted demo student). Limit count should use `deleted_at IS NULL` → **40 / 50**, 10 students of headroom.
- **School 1 admins:** **only one active admin** (user id 1, also platform owner). This matters for fee-concession approval separation (see Decisions Required).
- **Plans:** Free (50 students, NPR 0), Basic (300, NPR 1,500/mo), Professional (1,000, NPR 4,000/mo), Enterprise (unlimited, NPR 10,000/mo). **No price changes proposed.**
- **Migrations:** 9 applied; latest `0008_qa_hardening`.

---

## 2. Existing Features That Can Be Reused

| Need | Existing asset | Reuse decision |
|---|---|---|
| Money precision | `parseNprToPaisa`, `MAX_FEE_PAISA`, `formatPaisa`, integer paisa columns | Reuse unchanged for concession values, caps and invoice calculations |
| Invoice discount fields | `fee_invoices.subtotal_paisa/discount_paisa/total_paisa`; `fee_invoice_items.amount_paisa/discount_paisa/total_paisa`; invoice/receipt UI already display discount | **Reuse, do not duplicate**; add snapshot table for provenance |
| Transactional fee writes | `feePaymentPool` (`pg.Pool`) + `BEGIN/COMMIT/ROLLBACK`, `SELECT ... FOR UPDATE` pattern in `collectFeePayment` | Reuse for invoice creation with concessions and for subscription student-limit locking |
| Audit trail | `logAudit()`, `audit_logs` table, activity page | Reuse for all concession and override actions; no duplicate event table |
| Tenant settings | `settings` table + `settingKey()`; `platform_settings` table | Reuse for global flags (`platform_settings`) and optional per-school overrides (`settings`) |
| Subscription tables | `subscription_plans` (`studentLimit`, `features`), `school_subscriptions` (`status`, `expiresAt`, `trialEndsAt`) | Extend additively; keep existing plan prices and status values |
| Platform admin UI | `requirePlatformAdmin`, superadmin settings/subscriptions/school detail pages, `assignSubscription` | Extend for flags, grace/exempt fields, override audit |
| Date/timezone helpers | `isValidDateString`, `todayInTimeZone`, `dateYearsBefore` | Reuse; BS layer must use date-only strings and `Asia/Kathmandu` |
| UI primitives | `PageHead`, `Field`, `FormModal`, `ConfirmButton`, `Badge`, `Empty`, `Flash`, `Modal`, `Stat` | Reuse; no new UI library |
| Feature gating pattern | `requireRole`, `requirePlatformAdmin`, `isPlatformAdminUser` | Add server-side `isFeatureEnabled` + `assertSchoolWritable` helpers |
| Backup/restore | `/api/data` version 2 JSON backup/restore, `prepareRow`, `db.batch` | Extend with version 3 and backward compatibility for version 2 |

---

## 3. Feature-by-Feature Technical Plan

### Feature A — Nepal BS Calendar

#### A.1 Library evaluation (verified 22 Dec 2026)

| Candidate | Version / License | Range / data | Size | Assessment |
|---|---|---|---|---|
| **`@sbmdkl/nepali-date-converter`** | 2.0.5, MIT | **1978–2099 BS** (~1921–2042 AD); 12-month length table per BS year; anchor `1921-04-13 AD = 1978-01-01 BS`; functions `adToBs`, `bsToAd` | ~44 KB unpacked | **Recommended**: best range, small, MIT, maintained (npm metadata modified 2026-05-02) |
| `nepali-date-converter` (subeshb1) | 3.4.2, MIT | **2000–2090 BS only** per `date-config.ts`; built-in formatting/Nepali digits | ~542 KB unpacked | Rejected for Release 1: range ends at 2090 BS (2033 AD), too narrow for long-lived school records; larger |
| `nepali-date-picker` | 2.0.2, ISC | UI picker; last modified 2024 | — | Not chosen: React 19/Next 16 compatibility unverified; we will build a small picker using the conversion service |
| `nepali-datetime` | 2.0.0, GPL-3.0 | BS datetime/NPT | — | Rejected: GPL-3.0 license review required for commercial SaaS |

**Recommendation:** add only `@sbmdkl/nepali-date-converter@2.0.5` and wrap it in `src/lib/bs-date.ts`. Do not expose the raw library to pages. Implement our own formatting (Nepali month/weekday names, optional Devanagari digits) so UI labels are controlled and testable.

#### A.2 Central service design (`src/lib/bs-date.ts`)

- Types:
  ```ts
  type BsDate = { year: number; month: number; day: number }; // month 1..12
  type BsResult<T> = { ok: true; value: T } | { ok: false; error: string };
  ```
- Range constants: `BS_MIN = 1978-01-01`, `BS_MAX = 2099-12-31` (verify exact last day from library data), AD range derived from conversion; reject anything outside with explicit error — **never return a fallback/wrong date**.
- APIs:
  - `adToBs(ad: string): BsResult<BsDate>` — validates `YYYY-MM-DD` via `isValidDateString`, range-checks AD, calls library with date-only string, parses result; catches library errors.
  - `bsToAd(bs: string | BsDate): BsResult<string>` — validates real BS date against month lengths (via library call), range-checks, returns AD `YYYY-MM-DD`.
  - `formatBs(ad: string, options?: { pattern?: string; nepaliDigits?: boolean }): string` — default `YYYY-MM-DD`; month/weekday names from internal constants (Baisakh…Chaitra; Nepali weekdays).
  - `formatDual(ad: string): string` — e.g. `2083-09-07 BS (2026-12-22 AD)`; returns AD-only string if conversion fails/out of range (never crashes page; log/flag invalid input on forms).
  - `isValidBsDate(bs)`, `getBsMonthLength(year, month)`, `bsToday()` using `todayInTimeZone()`.
- **Timezone rule:** conversion takes date-only strings; never `new Date("YYYY-MM-DD")` UTC parsing; `today` always comes from `todayInTimeZone()` (`Asia/Kathmandu`). Test with `TZ=Asia/Kathmandu` and `TZ=UTC`.
- **No duplicate storage:** AD remains canonical in all existing `date` columns. BS is derived for display/input. Optional `academic_years.start_ad/end_ad` are nullable AD dates, not BS columns.

#### A.3 UI integration

- New `src/components/BsDateInput.tsx` (client): BS year/month/day selects or compact BS calendar popover, hidden AD `YYYY-MM-DD` input with the original field name so existing server actions receive AD unchanged; validates via `bs-date.ts`; supports `min`/`max` AD constraints (e.g., DOB cannot be future); falls back to native date input if conversion out of range.
- New `src/components/DualDate.tsx` (server-compatible): renders BS + AD; feature-flag controlled.
- Feature flag `nepal_bs_calendar` gates display and BS input. When off, existing AD UI is unchanged.
- Integration points (safe, high-value):
  - **Display dual dates:** `src/app/marksheet/page.tsx` (generated date, exam dates, DOB), `src/app/(app)/fees/invoices/[id]/page.tsx` and `fees/receipts/[id]/page.tsx` (issue/due/payment dates), `src/app/(app)/attendance/page.tsx` (register/report dates), `src/app/(app)/examinations/page.tsx` (exam date ranges, student routine), `src/app/(app)/notices/page.tsx` (expiry), `src/app/(app)/students/[id]/page.tsx` (DOB/admission/attendance/invoice dates), `src/app/(app)/dashboard/page.tsx` (upcoming exam dates, notices), `src/app/(app)/academic-years/page.tsx` (optional session dates).
  - **BS input where appropriate:** attendance date, exam start/end dates, notice expiry, fee due date, student DOB/admission date, academic year start/end (if columns added). Teacher DOB/join date can use native AD in Release 1 or BS optionally.
  - **Do not change** existing `date` column types, server action parameter names, or stored values.
  - Notices expiry is stored as timestamp (`new Date(`${expiresRaw}T23:59:59`)` in `notices/page.tsx`); display converts the date part only; do not alter existing storage semantics in Release 1.

#### A.4 Tests

- Anchor test: `1978-01-01 BS = 1921-04-13 AD` (library source anchor); current example `2083-09-07 BS = 2026-12-22 AD` verified against library at implementation time.
- Round-trip every day across 1978–2099 BS (or sampled every month + full loop in a fast test) `adToBs(bsToAd(x)) === x`.
- Month-end/year-end: Baisakh 1 rollover, Chaitra last day, 29/30/31/32-day months, 2099 boundary.
- Invalid input: impossible dates (`2083-13-01`, `2083-02-32`), malformed strings, AD before/after range; assert `ok:false` and no silent fallback.
- Timezone: `todayInTimeZone` around UTC 18:15/18:30 boundary; conversion never shifts date.
- Regression: existing `tests/grading.test.ts` date tests and production historical date values unchanged (no writes to existing date columns).

---

### Feature B — Fee Concessions and Discounts

#### B.1 Existing discount columns — decision

`fee_invoices` and `fee_invoice_items` already have `discount_paisa`; invoice creation (`createFeeInvoice`) inserts `0` for both; invoice print and receipt already display discount. **Reuse these columns; do not add duplicate discount columns.** Add a snapshot table so issued invoices remain immutable and traceable to the concession(s) applied.

#### B.2 Database additions

**`fee_concessions`** (tenant table; `school_id` FK restrict):

| Column | Type | Notes |
|---|---|---|
| `id` | serial PK | |
| `school_id` | integer not null FK schools | tenant isolation |
| `student_id` | integer null FK students (restrict) | student-specific; null for category-wide |
| `fee_category_id` | integer null FK fee_categories (restrict) | category-based; null for student-only |
| `fee_structure_id` | integer null FK fee_structures (set null) | optional narrower target |
| `academic_year_id` | integer null FK academic_years (restrict) | optional year scope |
| `title` | text not null | display name |
| `reason` | text not null | justification |
| `notes` | text null | supporting notes |
| `discount_type` | varchar(10) not null | `fixed` or `percent` |
| `discount_value` | integer not null | fixed = paisa; percent = basis points (10000 = 100%) |
| `max_discount_paisa` | integer null | cap for percent/overall |
| `priority` | integer not null default 100 | lower applies first |
| `stackable` | boolean not null default false | explicit stacking opt-in |
| `effective_from` | date not null | AD canonical |
| `effective_to` | date null | AD canonical; null = open-ended |
| `status` | varchar(12) not null default `pending` | `pending/approved/rejected/cancelled/expired` |
| `requested_by_id` | integer not null FK users (set null) | creator |
| `approved_by_id` | integer null FK users (set null) | approver |
| `approved_at` | timestamptz null | |
| `cancelled_by_id` | integer null FK users (set null) | |
| `cancelled_at` | timestamptz null | |
| `cancel_reason` | text null | |
| `created_at` / `updated_at` | timestamptz | |

Constraints/indexes: check `discount_type in ('fixed','percent')`; `discount_value > 0`; percent `<= 10000`; `effective_from <= effective_to` when set; `student_id is not null or fee_category_id is not null`; status check; indexes `(school_id, status, effective_from, effective_to)`, `(school_id, student_id)`, `(school_id, fee_category_id)`, `(school_id, fee_structure_id)`. **No unique index** because multiple stackable concessions may exist; app-level rule blocks ambiguous non-stackable matches.

**`fee_invoice_concessions`** (immutable snapshot; tenant table):

| Column | Type | Notes |
|---|---|---|
| `id` | serial PK | |
| `school_id` | integer not null FK schools | |
| `invoice_id` | integer not null FK fee_invoices (cascade) | |
| `fee_concession_id` | integer null FK fee_concessions (set null) | preserve snapshot if concession row later archived/deleted (we will not hard-delete) |
| `title` | text not null | snapshot |
| `discount_type` | varchar(10) not null | snapshot |
| `discount_value` | integer not null | snapshot |
| `amount_paisa` | integer not null | actual applied paisa |
| `priority` | integer not null | |
| `created_at` | timestamptz | |

Index `(school_id, invoice_id)`. Rows are insert-only; no update/delete API (cascade only when invoice deleted by restore; normal app never deletes invoices).

**Existing tables:** no column changes to `fee_invoices`/`fee_invoice_items`/`fee_payments`. Existing invoices with `discount_paisa = 0` remain valid; no backfill.

#### B.3 Financial rules (explicit)

1. **Eligibility at invoice creation:** approved (`status='approved'`), `effective_from <= issueDate`, `effective_to is null or issueDate <= effective_to`, matching `school_id`, and matching:
   - `student_id` equals invoice student (if set), and/or
   - `fee_category_id` equals invoice item category (if set), and/or
   - `fee_structure_id` equals structure (if set); optional `academic_year_id` matches structure year (if set).
2. **Non-stackable ambiguity:** if more than one matching concession has `stackable=false`, **block invoice creation** with a clear message listing conflicting concessions; require admin to reject/cancel/adjust one. Never silently choose.
3. **Stacking order (when allowed):** sort matching approved concessions by `priority ASC, id ASC`; apply **percent** concessions first on the original item amount, then **fixed** concessions; each discount is capped at remaining payable (`min(computed, remaining)`); total discount cannot exceed subtotal; final payable `max(0, subtotal - totalDiscount)`.
4. **Rounding:** percent uses integer basis points: `floor(amountPaisa * discountValue / 10000)`; never round up to over-discount. `max_discount_paisa` caps the result. Fixed uses `min(discount_value, remaining)`.
5. **Approval:** only `admin` can create/approve/reject/cancel (existing fee role model); no teacher/student/parent access. **Self-approval policy requires decision** (see §10) because School 1 has only one admin. Recommended: if school has ≥2 active admins, enforce `approved_by_id != requested_by_id`; if exactly one active admin, allow self-approval with `self_approved` audit detail and UI warning.
6. **Immutability:** invoice creation writes `fee_invoices.discount_paisa`, `fee_invoice_items.discount_paisa`, totals, and `fee_invoice_concessions` snapshot in one `feePaymentPool` transaction. Changing/approving/cancelling a concession later **never updates existing invoices**. Existing payments/receipts/void/reverse logic untouched.
7. **Audit:** log every create, update, submit, approve, reject, cancel with actor, concession id, target, type/value, reason; activity log entity `fee_concession`.
8. **Feature flag:** when `fee_concessions` is off, hide UI, reject new concession actions server-side, and make `createFeeInvoice` behave exactly as today (discount 0). Existing invoice data untouched.

#### B.4 Server actions / UI

- New pure module `src/lib/fee-concessions.ts`: validation, matching/eligibility, precedence, calculation (returns `{ ok, lines, totalDiscountPaisa, payablePaisa, error }`), state transition rules. No DB imports so it is unit-testable and cannot be bypassed by client.
- New `src/actions/fee-concessions.ts` (`"use server"`): `createFeeConcession`, `updateFeeConcession` (pending only), `approveFeeConcession`, `rejectFeeConcession`, `cancelFeeConcession`; all check `requireRole("admin")`, feature flag, tenant scoping, effective dates, validation, audit logs; use `feePaymentPool` where transactional updates/approval need row locks.
- Modify `createFeeInvoice` in `src/app/(app)/fees/page.tsx`: inside existing `feePaymentPool` transaction, load approved matching concessions, compute via pure module, insert invoice with subtotal/discount/total, insert item with amount/discount/total, insert `fee_invoice_concessions` snapshot rows. Existing invoice numbering/status/audit unchanged.
- UI: `src/components/FeeConcessionsManager.tsx` (or section in `fees/page.tsx`) listing concessions with status/effective dates/target/type/value/approver and actions (create, approve/reject, cancel); invoice create form shows a server-computed preview/notice when eligible concessions will apply; invoice page shows applied concession snapshot lines alongside existing discount total. All forms reuse `FormModal`, `Field`, `ConfirmButton`, `Badge`.

---

### Feature C — SaaS Subscription Enforcement

#### C.1 Current state and School 1 safety

- Plans have `student_limit` (`NULL` = unlimited); `school_subscriptions` has `school_id` unique, `plan_id`, `status`, `starts_at`, `expires_at`, `trial_ends_at`. No grace, entitlements, override, or billing.
- **School 1:** Free plan, limit 50, non-deleted students 40, active, `expires_at NULL`. No mismatch; no downgrade/suspension needed. Enforcement counts `deleted_at IS NULL`, so School 1 remains allowed (40/50) once enabled. No plan prices change.
- **Important timezone detail:** `assignSubscription` stores date inputs as `new Date(`${raw}T23:59:59Z`)` (UTC). New subscription state logic will compare `now` against stored timestamps; new/updated assignments should store end-of-day `Asia/Kathmandu` converted to UTC, and existing rows (School 1 has null expiry) are unaffected. Do not rewrite existing timestamps.

#### C.2 Database additions (additive)

**`school_subscriptions` new columns:**
- `grace_until timestamptz NULL` — explicit grace end; if null, service computes `expires_at + platform grace days`.
- `enforcement_exempt boolean NOT NULL DEFAULT false`
- `exempt_reason text NULL`
- `exempt_until timestamptz NULL`
- `cancelled_at timestamptz NULL`
- `updated_by_id integer NULL REFERENCES users(id) ON DELETE SET NULL`
- Existing rows default `false/NULL`; no data rewrite.

**`plan_entitlements`** (platform-level; not tenant table):
- `id serial PK`, `plan_id integer not null FK subscription_plans (cascade)`, `feature_key varchar(60) not null`, `enabled boolean not null default true`, `limit_value integer null`, `created_at`, `updated_at`; unique `(plan_id, feature_key)`; index `(plan_id)`.
- **No seeding of existing plans in the migration by default**; code defaults for Release 1: `bs_calendar` and `fee_concessions` enabled for all plans (protects School 1 Free), `core` enabled; future features default false unless a row enables them. Super Admin can add/override rows later. (Decision: whether to seed rows now or rely on defaults.)

**No changes** to `subscription_plans` columns/prices; no billing tables (Release 2).

#### C.3 Subscription service (`src/lib/subscriptions.ts`)

Pure + DB helpers:
- `getEffectiveSubscriptionState({ status, startsAt, expiresAt, trialEndsAt, graceUntil, enforcementExempt, exemptUntil }, plan, now, graceDays)` → `{ state: 'active'|'trial'|'grace'|'expired'|'suspended'|'exempt'|'none', isWritable, isExpired, daysRemaining, graceEndsAt, ... }`:
  - `enforcement_exempt` and (`exempt_until` null or now <= exempt_until) → `exempt` (full access; platform override).
  - `status='suspended'` → `suspended` (read-only; no mutations).
  - `status='active'|'trial'`: effective end = `trialEndsAt` for trial if set else `expiresAt`; if null → active/trial with no expiry; if now <= end → active/trial; if now <= end + grace → `grace` (full access + warning); else `expired` (read-only).
  - `status='expired'` → `expired` (read-only).
  - No subscription row → `none` (treat as expired/read-only? Decision: existing schools all have subscription; define `none` as read-only with clear admin message, not data deletion; platform owner/exempt bypass).
- `getSchoolSubscriptionSummary(schoolId)` returns plan, state, limits, usage count (`students where school_id and deleted_at is null`), days remaining, warning threshold (`<=14 days`), grace end.
- `assertSchoolWritable(schoolId, user?)`: allows if feature flag `subscription_enforcement` off, or platform owner, or state `isWritable` (active/trial/grace/exempt); otherwise throws/returns clear "subscription expired — read-only" message and logs audit `Subscription restriction blocked action` (rate-limited/once per action).
- `assertCanCreateStudent(schoolId, user?)`: first checks writable state; then if feature flag on, checks limit:
  - `plan.studentLimit == null` → allowed.
  - Count non-deleted students in `students where school_id = $1 and deleted_at is null`; if `count >= limit` → reject with message `Student limit reached (40/50 on Free plan). Upgrade plan or remove/archive students.`; existing records never deleted.
  - Must run under per-school lock (see C.4).
- `hasFeature(schoolId, featureKey)`: global flag `featureKey` must be on (if it is a rollout flag); then check `plan_entitlements` row for current plan; if no row use Release 1 default map; platform owner bypass? Owner should be able to test; allow owner override (audit? just bypass). Return boolean.
- `getSubscriptionWarnings(summary)` for banner: expiring soon, grace, expired/read-only, over-limit (existing school over limit → warn + block new creates, never delete).

#### C.4 Enforcement points and concurrency

1. **Student creation** (`saveStudent` in `src/app/(app)/students/page.tsx`, create path only; edit path unaffected):
   - Replace final create path with a `feePaymentPool` transaction: `BEGIN; SELECT pg_advisory_xact_lock(hashtext('school_students:' || $1));` (or lock `schools` row `FOR UPDATE`); re-check count; if limit reached rollback with friendly flash; insert student + enrollment in same transaction; commit. This serializes concurrent creates per school.
   - Existing duplicate admission/roll validation stays; unique constraint catches races.
2. **Backup restore** (`POST /api/data?op=restore`): compute non-deleted student count in payload; if limit exceeded and flag on → return 400 before batch; inside `db.batch`, acquire same advisory lock as first statement (`SELECT pg_advisory_xact_lock(hashtext('school_students:' || $1))`) so restore and student create cannot race. Ensure restore does not exceed limit.
3. **Bulk/import:** no student bulk import exists today; any future import must call the same helper. Document in code comments.
4. **Read-only after expiry/grace:** apply `assertSchoolWritable(schoolId)` server-side to all mutating actions/routes. Exact list:
   - `src/app/(app)/students/page.tsx` (`saveStudent`, `deleteStudent`), `src/app/(app)/teachers/page.tsx`, `src/app/(app)/classes/page.tsx`, `src/app/(app)/subjects/page.tsx`, `src/app/(app)/academic-years/page.tsx`, `src/app/(app)/promotion/page.tsx`, `src/app/(app)/attendance/page.tsx` (`markAttendance`), `src/app/(app)/examinations/page.tsx`, `src/app/(app)/marks/page.tsx`, `src/app/(app)/results/page.tsx` (`setExamStatus`), `src/app/(app)/notices/page.tsx`, `src/app/(app)/notes/page.tsx`, `src/app/(app)/fees/page.tsx` (all fee mutations, including `createFeeInvoice`, `collectFeePayment`, `voidFeeInvoice`, `reverseFeePayment`, archive/restore), `src/app/(app)/users/page.tsx`, `src/app/(app)/settings/page.tsx` (`saveSchoolSettings`, `saveGradingScale`), `src/actions/fee-concessions.ts`, `src/actions/platform-schools.ts` is platform-only (not tenant admin; platform owner bypass), `src/app/api/upload/route.ts`, `src/app/api/school-logo/route.ts`, `src/app/api/data/route.ts` (`restore`; backup/export read-only allowed), `src/app/(app)/profile/page.tsx` password/profile (allow profile/password? Recommend allow login/logout/password change even when expired so users can access account; block school data mutations; document decision).
   - Platform owner and `enforcement_exempt` schools bypass; platform superadmin actions are not tenant writes.
5. **Login:** do **not** block login on subscription expiry (so schools can view/export data and admins see banner); existing school status/approval gate remains. This preserves data access and avoids lockout.
6. **School admin UI:** `src/components/SubscriptionBanner.tsx` rendered in `src/app/(app)/layout.tsx` for school users (at minimum admins; recommended all roles with role-appropriate text): shows plan, status, expiry/grace, usage `40/50 students`, warning when `<=14` days, read-only notice when expired. `src/app/(app)/settings/page.tsx` adds subscription status card for admin (plan, state, start/expiry, student usage, grace). No client-only enforcement.
7. **Platform Super Admin:** `src/app/superadmin/subscriptions/page.tsx` shows effective state, grace, exempt, usage; `src/actions/platform.ts` extends `assignSubscription` for `graceUntil`, `enforcementExempt`, `exemptReason`, `exemptUntil` (audit "Subscription override updated"/"Subscription assigned"); add `setSubscriptionOverride` if separate form preferred; `src/app/superadmin/schools/[id]/page.tsx` shows subscription/usage instead of "no billing record" placeholder. Platform owner bypasses subscription access checks.
8. **Warning before expiry:** default `subscription_warning_days = 14` and `subscription_grace_days = 7` stored in `platform_settings` (code defaults if missing; editable in superadmin settings); no schema change needed.

#### C.5 Feature flags

- New `src/lib/feature-flags.ts`: `isFeatureEnabled(key, schoolId?)`.
  - Global flag: `platform_settings` key exactly `nepal_bs_calendar`, `fee_concessions`, `subscription_enforcement` (value `'true'`/`'false'`; default **false** if missing).
  - Optional per-school override: `settings` key `settingKey(schoolId, 'flag_' + key)` (`'true'`/`'false'`); if present overrides global. Only platform/superadmin can write; tenant admins cannot.
  - Server-side only; no cross-school caching; read per request (or React `cache()` per request only).
- Superadmin UI: `src/app/superadmin/settings/page.tsx` adds toggles for the 3 flags + grace/warning days; `savePlatformSettings` allowed keys extended; audit log on save (existing "Platform settings updated" plus details listing changed flags).
- Rollout: flags default off; enable `nepal_bs_calendar` / `fee_concessions` for test tenant first (via per-school override) or School 1 after verification; `subscription_enforcement` enable only after School 1 verification (40/50) and backup/restore tests.

---

## 4. Database Migration Proposal

### 4.1 Migration `drizzle/0009_nepal_release1.sql` (additive only)

1. `ALTER TABLE "school_subscriptions" ADD COLUMN ...` (`grace_until`, `enforcement_exempt`, `exempt_reason`, `exempt_until`, `cancelled_at`, `updated_by_id` + FK/index).
2. `CREATE TABLE "plan_entitlements"` + unique/index/FK.
3. `CREATE TABLE "fee_concessions"` + FKs/checks/indexes.
4. `CREATE TABLE "fee_invoice_concessions"` + FKs/indexes.
5. Optional `ALTER TABLE "academic_years" ADD COLUMN "start_ad" date`, `"end_ad" date` (nullable; check `start_ad <= end_ad` when both set).
6. `drizzle/meta/_journal.json` updated by `drizzle-kit generate --name nepal_release1` (existing convention).

No `DROP`, `RENAME`, `UPDATE`, `DELETE`, or column type changes. No existing plan/price/subscription/student/invoice rows modified.

### 4.2 Backup and migration procedure (before any production migration)

1. Verify target DB is production Neon `neondb`, school 1 exists, record current counts (schools, students, fee tables, subscriptions, plans, migrations).
2. Create **verified full logical backup** of all public tables + schema metadata + migrations (as previously done in the audit; file + SHA-256 + timestamp + backup ID) and a school-scoped `/api/data?op=backup` JSON.
3. Confirm backup checksum and perform **restore rehearsal** in a temporary schema (or isolated Neon branch/local database): restore every table, compare row counts and content hashes, then drop temporary schema.
4. Test migration 0009 on an isolated test database/schema first; run new and existing tests.
5. **Obtain explicit approval for production migration** before running `drizzle-kit migrate` against production.
6. After migration: verify schema columns/tables/indexes, run read-only checks, verify existing counts unchanged, run app smoke tests with flags off.
7. Record backup ID, migration timestamp, verification results.

### 4.3 Rollback strategy

- Feature flags off → revert code → new tables/columns remain unused; no data loss.
- Code rollback via Git revert of logical commits; no force-push.
- Database rollback only after verified backup and explicit approval: drop new tables (`fee_invoice_concessions`, `fee_concessions`, `plan_entitlements`) and new nullable columns; never truncate/drop existing tables or data.
- Restore rehearsal validates ability to recover pre-migration state.

### 4.4 Backup/restore compatibility

- Bump backup `version` to `3`; include new tenant tables `fee_concessions` and `fee_invoice_concessions` in `GET /api/data?op=backup` and `POST /api/data?op=restore` table lists, sequence resets, and missing-table validation.
- **Backward compatibility:** restore must accept version 2 backups (existing production backups) where new tenant tables are absent → treat missing new tables as `[]`; version 3 requires all tables. `plan_entitlements` and `school_subscriptions` are platform-level and are **not** in school backups (unchanged behavior).
- New tables must be included in restore FK order: `fee_concessions` after `fee_structures` (needs students/users/categories/structures/years), `fee_invoice_concessions` after `fee_invoices`; delete in reverse.
- Add new serial sequences to `sequenceTables` in restore.

---

## 5. Proposed Source-Code Changes (Exact Files)

### New files

| File | Purpose |
|---|---|
| `drizzle/0009_nepal_release1.sql` | Additive migration (generated) |
| `src/lib/bs-date.ts` | BS↔AD conversion, validation, formatting, range guard, Nepal timezone |
| `src/lib/feature-flags.ts` | Global + per-school feature flag resolution |
| `src/lib/subscriptions.ts` | Effective subscription state, student limit, entitlements, writability checks, student-limit transaction helper |
| `src/lib/fee-concessions.ts` | Pure eligibility/stacking/calculation/state rules |
| `src/actions/fee-concessions.ts` | Concession server actions with admin/flag/tenant/audit checks |
| `src/components/BsDateInput.tsx` | BS date picker with hidden AD value |
| `src/components/DualDate.tsx` | BS + AD display |
| `src/components/SubscriptionBanner.tsx` | Warning/grace/expired banner |
| `src/components/FeeConcessionsManager.tsx` | Concession list/create/approve/cancel UI |
| `tests/bs-date.test.ts` | BS conversion/range/timezone/round-trip tests |
| `tests/fee-concessions.test.ts` | Fixed/percent/cap/precedence/snapshot-rule tests |
| `tests/subscriptions.test.ts` | Effective state, grace, limits, entitlement tests |

### Modified files

| File | Change |
|---|---|
| `package.json` / `package-lock.json` | Add `@sbmdkl/nepali-date-converter@2.0.5`; add new test files to `test` script |
| `src/db/schema.ts` | New tables/columns/indexes/relations |
| `drizzle/meta/_journal.json` | Migration journal entry (generated) |
| `src/app/(app)/fees/page.tsx` | Apply concessions transactionally in `createFeeInvoice`; load/render concessions; BS dual dates |
| `src/app/(app)/fees/invoices/[id]/page.tsx` | Show applied concession snapshot + dual dates |
| `src/app/(app)/fees/receipts/[id]/page.tsx` | Dual dates; unchanged totals logic |
| `src/app/(app)/students/page.tsx` | Student-limit transaction on create; BS input/display for DOB/admission |
| `src/app/(app)/students/[id]/page.tsx` | Dual date display |
| `src/app/(app)/attendance/page.tsx` | BS display/input for attendance date/report range |
| `src/app/(app)/examinations/page.tsx` | BS display/input for exam dates/routine |
| `src/app/(app)/notices/page.tsx` | BS display/input for expiry |
| `src/app/(app)/academic-years/page.tsx` | Optional session start/end dates + BS display |
| `src/app/marksheet/page.tsx` | Dual dates (generated, exam, DOB) |
| `src/app/(app)/dashboard/page.tsx` | Dual date display for upcoming exams/notices where safe |
| `src/app/(app)/layout.tsx` | Render subscription banner; pass subscription summary |
| `src/app/(app)/settings/page.tsx` | Subscription status/usage card; guard writes on expiry |
| `src/app/superadmin/settings/page.tsx` | Feature flag toggles + grace/warning days |
| `src/app/superadmin/subscriptions/page.tsx` | Effective state, grace/exempt fields, usage, override form |
| `src/app/superadmin/schools/[id]/page.tsx` | Subscription/usage details |
| `src/actions/platform.ts` | Extend `savePlatformSettings` keys; extend `assignSubscription`; add override action + audit |
| `src/app/api/data/route.ts` | Backup v3, restore compatibility, new tables/sequences, restore student-limit check/lock |
| `src/app/api/upload/route.ts`, `src/app/api/school-logo/route.ts` | `assertSchoolWritable` guard |
| `src/app/(app)/teachers/page.tsx`, `classes/page.tsx`, `subjects/page.tsx`, `promotion/page.tsx`, `marks/page.tsx`, `results/page.tsx`, `notes/page.tsx`, `users/page.tsx` | `assertSchoolWritable` guard on mutating actions |
| `src/app/(app)/profile/page.tsx` | Allow login/password; optionally guard profile edits (decision) |

**Not changed in Release 1:** `src/lib/grading.ts` grading logic, `src/lib/money.ts` (reused), `src/lib/auth.ts` login flow, existing fee/payment tables, plan prices, existing date column values, existing production records, installments/late fees/gateways (Release 2).

---

## 6. Security and Tenant-Isolation Risks

| Risk | Mitigation |
|---|---|
| Cross-tenant concession/invoice references | Every query filters `school_id`; validate student/category/structure/year/user all belong to same school inside transaction; `fee_invoice_concessions` FKs + tenant checks; security tests for cross-school IDs |
| Client-side discount manipulation | All calculations in server-side pure module inside `feePaymentPool` transaction; ignore client amounts; invoice snapshot immutable |
| Unauthorized approval / self-approval | `requireRole("admin")`; approval policy decision; audit actor/approver; no teacher/student/parent access |
| Subscription limit race | Per-school transaction + advisory lock/row lock held across count + insert; restore uses same lock; test parallel creates |
| Restore bypasses limit | Pre-validate payload student count; advisory lock inside `db.batch`; reject 400 with clear message |
| Expired school still mutating via forgotten action | Central `assertSchoolWritable` called in every mutating action/API; test all role actions with expired fixture; feature flag off = unchanged behavior |
| Feature flags changed by tenant | Flags stored in `platform_settings` (superadmin only); per-school overrides only via platform console; audit changes |
| Platform owner locked out | `isPlatformAdminUser` bypasses subscription access gates; School 1 within limit (40/50) and no expiry |
| BS conversion wrong/out of range | Central service validates range/date, returns `ok:false`, never silent fallback; exhaustive tests; no historical date writes |
| Backup/restore regression | Version 3 backup + version 2 compatibility; restore rehearsal; new tables in table/sequence lists; hash verification |
| Secrets/PII | No new secrets; env values never logged; audit logs contain no secrets; reports/commits contain no credentials |
| Data deletion on expiry | Expiry never deletes/alters school data; only blocks mutations and shows read-only banner |

---

## 7. Testing Strategy

### 7.1 Unit tests (pure, added to `npm run test`)

- **`tests/bs-date.test.ts`**: anchor, known dates, round-trip full range/sample, month/year boundaries, invalid dates, out-of-range, timezone (`TZ=Asia/Kathmandu` and UTC), formatting/dual format.
- **`tests/fee-concessions.test.ts`**: fixed/percent, floor rounding, max cap, zero/negative/over-max validation, precedence (percent before fixed), stackable vs non-stackable ambiguity, total capped at subtotal, effective date boundaries, state transitions, eligibility matching student/category/structure/year.
- **`tests/subscriptions.test.ts`**: effective state for active/trial/grace/expired/suspended/exempt/none, null expiry, grace days, warning threshold, student limit count/math, entitlement defaults/overrides.

### 7.2 Integration/E2E (isolated QA tenant, not production records)

- BS display/input on attendance, exams, notices, fee due date, student DOB/admission, marksheet/receipt; verify existing AD records unchanged; invalid BS rejected.
- Fee concessions: create/approve as admin; teacher/student/parent denied; fixed and percent invoices; stacking/ambiguity; invoice snapshot unchanged after concession edit/cancel; existing invoice/payment/receipt/void/reverse regressions; audit logs present; flag off behavior identical to today.
- Subscription: within/at/above limit; concurrent student creation (two parallel requests, only allowed count succeeds); restore over limit rejected; expired/grace/suspended read-only checks for admin/teacher/student/parent actions; banner/warning; platform override + audit; School 1 login and read/write unaffected (40/50); flag off no enforcement.
- Backup/restore: version 3 round-trip with new tables; version 2 backup restore still works; password hashes excluded; cross-tenant isolation for new tables.
- Existing suites: `qa-fixes` 16/16, `qa-security-test` 70/70, role workflows, logo, a11y/responsive (42/42), `qa-restore`.

### 7.3 Commands/gates

`npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `npm audit --omit=dev`; E2E suites against isolated QA tenant; backup/restore rehearsal; production smoke only after authorized deployment.

---

## 8. Estimated Implementation Sequence (after approval)

| Step | Work | Est. effort |
|---|---|---|
| 1 | Safe checkpoint: local feature branch `feat/nepal-release-1` from `b124f5b`; baseline tests; no push/deploy | 0.5 day |
| 2 | Add BS dependency; implement `src/lib/bs-date.ts` + `tests/bs-date.test.ts`; run pure tests | 2–3 days |
| 3 | Feature flags (`feature-flags.ts`), superadmin toggles, audit | 1–2 days |
| 4 | Schema/migration 0009; isolated DB migration test; backup/restore compatibility updates (version 3 + v2) | 2–3 days |
| 5 | Fee concession pure module + actions + UI + invoice integration + tests | 4–6 days |
| 6 | Subscription service + student-limit transaction + write guards + banner/settings + superadmin UI + tests | 5–7 days |
| 7 | BS UI integration (dual dates/pickers) across agreed pages behind flag | 3–5 days |
| 8 | Full regression/security/backup-restore/E2E; documentation; deployment report (no push/deploy without authorization) | 2–3 days |

**Total:** roughly **4–5 weeks** for one full-stack developer with AI assistance, excluding production migration approval wait. Logical commits: (1) BS service + tests, (2) feature flags, (3) schema/migration + backup compatibility, (4) fee concessions, (5) subscription enforcement, (6) BS UI integration, (7) tests/docs.

---

## 9. Acceptance Criteria

### Feature A — BS Calendar
- `adToBs`/`bsToAd` return exact verified conversions across 1978–2099 BS; round-trip passes; invalid/out-of-range inputs return explicit errors, never wrong dates.
- Dual dates render as `2083-09-07 BS (2026-12-22 AD)` where enabled; `Asia/Kathmandu` today behavior verified.
- Existing production date columns/values are unchanged; historical records render correctly; feature flag off restores current AD-only UI.
- Tests for boundaries, invalid input, timezone pass; no client-side-only conversion authority.

### Feature B — Fee Concessions
- Admin can create fixed/percent/category/student concessions with effective dates, reason, approval status; unauthorized roles rejected server-side.
- Approval policy enforced (per decision); every create/update/approve/reject/cancel audit-logged.
- Invoice creation applies eligible approved concessions in one transaction; precedence/stacking explicit; percent floor rounding; payable never negative; discount capped.
- Issued invoice snapshot (`fee_invoice_concessions` + existing discount columns) never changes when concession is later modified/cancelled; existing invoices/payments/receipts unchanged; void/reverse still work.
- UI displays original fee, discount, final payable; flag off preserves exact current behavior.

### Feature C — Subscription Enforcement
- Plan student limits enforced server-side on student create and restore/bulk paths; concurrent requests cannot exceed limit; count uses `deleted_at IS NULL`.
- Effective state handles active/trial/grace/expired/suspended/exempt; warning before expiry; read-only after grace/expired with clear banner; no data deletion; platform owner/exempt override audited.
- School 1 (Free, 50 limit, 40 non-deleted students, active, no expiry) retains full access; no plan price changes; feature flag off = current behavior.
- School admin sees subscription status/usage; superadmin can manage grace/exempt/status with audit.
- Backup/restore includes new tables; v2 backups still restorable; v3 round-trip verified; cross-tenant tests pass.

---

## 10. Explicit Decisions Required Before Phase 1

1. **Approval to start Phase 1** and create a local feature branch (`feat/nepal-release-1`); no GitHub push or Vercel deployment until separately authorized.
2. **BS library:** approve `@sbmdkl/nepali-date-converter@2.0.5` (MIT, 1978–2099 BS) wrapped by `src/lib/bs-date.ts`; acknowledge future BS years beyond 2099 will require a data update/guard.
3. **BS UI scope:** confirm dual-date display across marksheet/receipts/invoice/attendance/exams/notices/students and BS input on attendance date, exam dates, notice expiry, fee due date, student DOB/admission (native AD fallback retained). Any page you want excluded?
4. **Fee concession approval policy for single-admin schools:** School 1 has only one admin (also platform owner). Recommended: allow self-approval only when the school has exactly one active admin, with explicit `self_approved` audit detail/UI warning; when ≥2 active admins, enforce requester ≠ approver. Alternative: require platform owner approval or add a finance role. **Choose one.**
5. **Concession stacking/precedence:** confirm recommended rule: non-stackable by default; multiple matching non-stackable concessions block invoice creation with a clear error; explicit `stackable` concessions apply by `priority`, percent before fixed, floor rounding, capped at subtotal/payable ≥ 0.
6. **Concession targeting:** confirm Release 1 supports student-specific and category-based (with optional fee structure/academic-year scope); no class-only/global percentage rules beyond that.
7. **Plan entitlements:** confirm `bs_calendar` and `fee_concessions` remain enabled for **all existing plans including Free** in Release 1 (protects School 1); no plan price changes. Confirm whether to seed `plan_entitlements` rows or rely on code defaults until superadmin configures them.
8. **Subscription expiry policy:** confirm default grace **7 days**, warning **14 days**; after grace/expired → **read-only** (login/read/export allowed; all school data mutations blocked; password/profile allowed) rather than login lockout. Confirm whether profile edits are allowed while read-only.
9. **Platform override:** confirm `enforcement_exempt`/`exempt_until` override with audit logs, plus platform owner bypass.
10. **Academic year columns:** confirm adding nullable `academic_years.start_ad`/`end_ad` in Release 1 (optional) or defer to a later release.
11. **Production migration/testing:** confirm how Phase 1 should test migration 0009 before production (isolated Neon branch/local PostgreSQL vs production after verified backup), and that applying migration 0009 to production requires a separate explicit approval after backup + restore rehearsal.

---

## 11. Potential Production Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Production migration runs before verified backup | Data loss / outage | Backup + checksum + restore rehearsal + explicit approval; test migration on isolated DB first |
| Student limit counts include soft-deleted student (41 vs 40) | School 1 unnecessary block (still < 50, but logic must be right) | Count `deleted_at IS NULL`; test with soft-deleted fixture |
| Old backups rejected after adding new required tables | Restore failure for pre-Release-1 backups | Version 3 backup; restore accepts version 2 with optional new tables |
| Expired subscription blocks too many actions or locks out users | School disruption | Feature flag default off; read-only not login lockout; platform owner/exempt bypass; test every role/action |
| Concession approval blocked by single-admin School 1 | Feature unusable for School 1 | Decision #4; safe self-approval fallback or platform approval |
| Wrong BS conversion for future years | Incorrect dates | Library range guard 1978–2099 BS; explicit errors; tests; data-update process; no silent fallback |
| Existing historical dates altered | Data integrity/legal | AD canonical, no updates to existing date columns; migration only nullable additions; tests assert unchanged |
| Discount math/rounding errors or negative payable | Financial loss/disputes | Integer paisa/basis points, floor rounding, caps, pure module tests, server-side only, immutable snapshots |
| Restore bypasses student limit or races with create | Plan limit bypass | Pre-check payload + per-school advisory lock in both paths; concurrency test |
| Feature flag accidentally enabled | Unexpected behavior | Defaults false; superadmin-only toggles; audit; enable per test tenant first |
| Scope creep into Release 2 (installments, late fees, gateways) | Delay/risk | Strict Release 1 scope; document as Release 2 |

---

## 12. Phase 0 Compliance

- No source code, database records, migrations, dependencies, environment variables, Git commits/branches, GitHub pushes, Vercel deployments, subscription plans, or permissions were changed.
- Only this implementation plan (and the previously requested audit report) were written as Markdown files in the workspace.
- **STOPPING after Phase 0. Awaiting explicit approval and answers to the decisions in §10 before Phase 1.**
