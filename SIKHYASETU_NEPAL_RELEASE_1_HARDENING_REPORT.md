# SikhyaSetu Nepal Edition — Release 1 Phase 1.1 Hardening Report

Date: 23 December 2026
Branch: `feat/nepal-release-1`
Base commit: `39d2b92` (Phase 1 implementation)
Phase 1.1 implementation commit: `fbe5637`
Checkpoint created before changes: tag `phase1.1-start` and branch `checkpoint/phase1.1-start` at `39d2b92`

No GitHub push, merge to `main`, Vercel deployment, production database migration, production data modification, or production environment variable change was performed.

---

## 1. Changes made

### 1.1 Restore and student-creation concurrency

- Extracted student creation into `src/lib/student-create.ts` (`createStudentWithinLimit`). It opens a `pg` transaction, acquires the per-school advisory lock `school_students:<schoolId>`, re-checks the subscription flag, plan limit and current student count inside that transaction, inserts the student, and commits; any error rolls back.
- Extracted the school restore transaction into `src/lib/school-restore.ts` (`runSchoolRestore`). It opens one `pg` transaction on `feePaymentPool`, acquires the **same** per-school advisory lock before the limit check and before any delete/insert, re-checks the incoming non-deleted student count against the plan limit inside the transaction, replaces all tenant tables in foreign-key order, restores settings and sequences, and commits. Any failure rolls back the entire restore.
- Added transaction-scoped flag/limit helpers in `src/lib/subscriptions.ts`: `isFeatureEnabledWithClient`, `assertStudentLimitInTransaction`, and `assertIncomingStudentLimitInTransaction`. These mirror the existing feature-flag precedence (tenant override wins; school 1 uses bare keys, other schools use `s<id>:...`) using the transaction client, so the check participates in the same transaction as the guarded write.
- Replaced the old Neon HTTP `db.batch` restore path in `src/app/api/data/route.ts` with `runSchoolRestore` and removed the pre-transaction limit check (the authoritative check now runs under the lock).
- Documented lock acquisition order in both modules: one lock per school, acquired first, held to COMMIT/ROLLBACK, no other advisory locks while held, one school per transaction → no deadlock cycle between create and restore.
- Extracted backup/restore metadata and row preparation into `src/lib/school-backup.ts` (`BACKUP_TABLES`, `RESTORE_TENANT_TABLES`, optional v3 tables, `prepareBackupRow`, `findMissingRestoreTables`, `isTenantSettingKey`) so the route and integration tests share the exact same compatibility logic.

### 1.2 Other hardening

- Approval separation for fee concessions moved into pure `evaluateConcessionApproval` in `src/lib/fee-concessions.ts`, used by `approveFeeConcession`.
- Notice expiry now validates the date and parses the end of day in Nepal time (`+05:45`) instead of a timezone-naive local timestamp.
- Examination date validation now uses strict calendar validation (`isValidDateString`) instead of `new Date(...)` rollover checks.
- Added `test:integration` npm script and `tests/phase11.integration.ts`.

### 1.3 Exact files modified in Phase 1.1

Modified:
- `package.json`
- `src/actions/fee-concessions.ts`
- `src/app/(app)/examinations/page.tsx`
- `src/app/(app)/notices/page.tsx`
- `src/app/(app)/students/page.tsx`
- `src/app/api/data/route.ts`
- `src/lib/fee-concessions.ts`
- `src/lib/subscriptions.ts`
- `tests/bs-date.test.ts`
- `tests/fee-concessions.test.ts`

Added:
- `src/lib/school-backup.ts`
- `src/lib/school-restore.ts`
- `src/lib/student-create.ts`
- `tests/phase11.integration.ts`
- `SIKHYASETU_NEPAL_RELEASE_1_HARDENING_REPORT.md` (this report, committed separately)

### 1.4 New commits

- `fbe5637` — `fix: harden restore/student-creation concurrency and verify Phase 1.1` (code, tests, package script)
- `b4aca67` — `docs: add Nepal Release 1 Phase 1.1 hardening report` (this report)

---

## 2. Database environment used

- Isolated local PostgreSQL 16.6 cluster initialized for this phase at `.workbuddy-ai/pgtest3/data` (gitignored), listening on `127.0.0.1:55435` with trust auth for local user `postgres`.
- Databases created and dropped by the integration script on every run: `sikhya_it_clean`, `sikhya_it_upgrade`, `sikhya_it_ops`.
- No production database or Neon branch was touched. The integration script refuses to run without `TEST_ADMIN_URL` and explicitly drops/recreates only the three disposable databases above.

---

## 3. Migration verification (actually executed)

Command: `TEST_ADMIN_URL=postgresql://postgres@127.0.0.1:55435/postgres npm run test:integration` (with the local cluster running).

Result: **17/17 integration checks passed**, including:

1. **Clean database apply** — all 10 migration files `0000`–`0009` applied from an empty database.
2. **Migration 0009 objects verified**:
   - Tables: `fee_concessions`, `fee_invoice_concessions`, `plan_entitlements`.
   - New columns: `academic_years.start_ad`, `academic_years.end_ad`; `school_subscriptions.grace_until`, `enforcement_exempt`, `exempt_reason`, `exempt_until`, `cancelled_at`, `updated_by_id`.
   - Check constraints: all 6 `fee_concessions_*` checks plus `academic_years_ad_range_check`.
   - Indexes: 4 `fee_concessions` indexes, `idx_fee_invoice_concessions_invoice`, `uq_plan_entitlement`, `idx_plan_entitlements_plan`.
   - Foreign keys: 13 expected FKs including the 8 on `fee_concessions`, 3 on `fee_invoice_concessions`, plan FK and `school_subscriptions.updated_by_id`.
3. **Drizzle schema compatibility** — actual PostgreSQL columns exactly matched `getTableColumns` for `fee_concessions`, `fee_invoice_concessions`, `plan_entitlements`, `academic_years`, and `school_subscriptions`.
4. **Upgrade from previous schema** — applied `0000`–`0008`, inserted a legacy school/year/student, applied `0009`, verified existing rows unchanged and new columns null/defaulted plus new tables present.
5. **Rollback strategy rehearsal** — on the disposable upgrade database, executed the additive down path (drop the 3 new tables, drop the new columns) and verified original tables/data remained intact and new columns were gone. No production rollback was attempted.

---

## 4. Backup/restore verification (actually executed)

All checks ran against `sikhya_it_ops`:

- **v3 backup includes both concession tables** — backup payload version 3 contained `fee_concessions` (1 row) and `fee_invoice_concessions` (1 row), plus 4 students and all other tenant tables.
- **v2 backup remains restorable** — built a v2 payload by omitting both concession tables and new `academic_years` date keys; restore succeeded, restored 4 students, restored payments, left `fee_concessions` empty, defaulted academic year dates to null, and did not touch school 1 users.
- **Full v3 backup/restore rehearsal** — backed up a full tenant with academic years, class, section, subject, 4 students, 4 enrollments, attendance, fee category/structure, invoice, invoice item, payment, concession, invoice concession, user, and settings. Mutated the tenant (renamed student, added student, deleted payment, changed setting), mutated school 1, then restored. Verified:
  - Every table count in `BACKUP_TABLES` matched the pre-restore snapshot.
  - Student name, setting value, concession snapshot title/amount, and 4 student↔enrollment joins matched.
  - Tenant 1 data remained unchanged (tenant isolation).
- **Rollback on failure** — a restore payload with duplicate admission numbers failed inside the transaction; the original students and enrollments remained byte-for-byte identical (verified by row comparison).
- **Over-limit restore rejected** — a restore with 4 active students on a 3-student plan was rejected before any change; original 2 students remained identical.
- **Cross-tenant rows rejected** — a student row carrying another school's `schoolId` was rejected during preparation (`belongs to a different school`).

---

## 5. Concurrency test results (actually executed)

All in `tests/phase11.integration.ts` against PostgreSQL 16.6:

| Scenario | Result |
|---|---|
| Two concurrent `createStudentWithinLimit` calls at 2/3 students | Exactly 1 succeeded, 1 failed with limit message; final count 3 |
| Restore with 4 students on limit 3 | Rejected (`exceeds your plan limit of 3`); existing rows unchanged |
| Failed restore (duplicate admission) | Transaction rolled back; existing students and enrollments unchanged |
| Student creation while restore is running (both blocked on the same per-school advisory lock, then released) | Neither proceeded while lock was held; after release restore succeeded and final count was 3; create either succeeded before restore or failed with limit message |
| Restore while student creation is running (create queued first, then restore, same lock) | Same invariant: restore succeeded, final active count 3, no bypass |
| Restore with student/enrollment relationships | Enrollments joined to the correct restored students; tenant 2 unchanged |
| Tenant-scoped feature flag override inside transaction | Global flag on; school 1 bare override off → school 1 false; school 2 still true; `s2:` override off → school 2 false |
| Fee concession DB constraints | Invalid percent >100%, missing target, reversed effective dates, invalid status, zero value all rejected; snapshot survived concession deletion via SET NULL |

The lock tests explicitly held the advisory lock in a separate transaction and asserted both restore and student creation were still unsettled after 500 ms, then released the lock and verified the final invariant.

---

## 6. Subscription enforcement audit

Static audit of every tenant-mutating path plus runtime tests:

- **All 46 tenant server actions** in `src/app/(app)/**/page.tsx` were scanned and each contains a `getWriteBlockReason` guard: academic years (4), attendance (1), classes (6), examinations (5), fees (8), marks (1), notes (2), notices (2), profile (1), promotion (1), results (1), settings (2), students (2), subjects (3), teachers (3), users (4).
- **All 5 fee-concession server actions** in `src/actions/fee-concessions.ts` are guarded.
- **All 4 tenant-mutating API handlers** are guarded: `POST /api/data` (restore), `POST /api/upload`, `POST /api/school-logo`, `DELETE /api/school-logo`.
- **Allowed while read-only**: login/logout/password change (`actions/auth.ts`), all GET pages, backup export (`GET /api/data?op=backup`), CSV exports, file/logo reads.
- **State machine** (unit tests): active/trial with no expiry writable; 14-day warning window; 7-day grace writable with warning; read-only after grace; pending/suspended/expired/none read-only; platform `enforcement_exempt` writable until `exempt_until`, then reverts to normal state.
- **Student limit**: enforced server-side in `createStudentWithinLimit` under the advisory lock and in restore under the same lock; student count excludes soft-deleted rows; restore counts non-deleted students in the payload.
- **School 1 behavior**: school 1 uses bare flag keys (verified by integration test); production School 1 baseline (Free plan, limit 50, 40 active students, active, no expiry, one active admin) was verified read-only in Phase 0 and was not modified in this phase.
- **Existing plans**: migration `0004` plans (Free/Basic/Professional/Enterprise) were left unchanged by `0009`; new features default to enabled for all plans including Free via code defaults in `hasFeature`.

---

## 7. Fee concession audit

- Pure rules verified by unit tests: student-specific priority over category; ambiguous multiple matches rejected; non-stackable single concession; fixed and percentage discounts; integer paisa; floor rounding; max discount caps; discount capped at subtotal.
- Input parsing verified: NPR → paisa, percent → basis points with max 2 decimals, 100% max, cap parsing.
- Approval separation verified by new unit tests: ≥2 active admins blocks requester self-approval; a different admin can approve; single active admin self-approval returns `selfApproved: true` (recorded in audit log); null requester not treated as self-approval.
- DB constraints verified in PostgreSQL (see section 5).
- Invoice snapshot table has no update path; invoice creation writes the snapshot and updates invoice/item discount + total; invoice print view displays snapshot title/amount. Existing invoices/payments are untouched by migration (only additive columns/tables) and upgrade test confirmed existing data preserved.
- Tenant isolation: all concession queries filter `school_id`; cross-tenant row restore is rejected; integration test confirmed another tenant's data unchanged.

---

## 8. BS calendar audit

- Range constants: 1978–2099 BS / 1921-04-13–2043-04-14 AD.
- Added explicit tests for dates beyond the library's native AD→BS limit (`2040-12-30`, `2040-12-31`, `2041-01-01`, `2041-01-14`, `2042-04-13`, `2043-04-14`), verifying round-trip through `bsToAd` and `formatBs`; far-end BS `2097-01-01` and `2099-12-31` accepted, `2099-12-32` rejected.
- Existing round-trip test covers every BS year 1978–2099 at months 1/4/8/12 for first and last day, with verified month lengths 28–32.
- Invalid inputs rejected: impossible days, malformed strings, out-of-range AD/BS, invalid BS month/day.
- Added Asia/Kathmandu boundary test: `18:14:59Z` → same Nepal day, `18:15:00Z` → next Nepal day.
- Native AD fallback: `BsDateInput` renders a native `type="date"` AD input when `nepal_bs_calendar` is off and the BS picker with a hidden canonical AD value when on; all server actions store/validate the hidden AD `YYYY-MM-DD` value.
- Notice expiry parsing fixed to `+05:45`; exam dates now use strict calendar validation.

---

## 9. Full regression results

| Gate | Result |
|---|---|
| `npm run typecheck` | Passed (0 errors) |
| `npm run lint` | Passed (0 errors, 0 warnings) |
| `npm test` | **55/55 passed** |
| `npm run test:integration` | **17/17 passed** (isolated PostgreSQL 16.6) |
| `npm run build` | Passed (production build) |
| `npm audit --omit=dev` | **0 vulnerabilities** |
| `git diff --check` | Clean |

Coverage vs pre-Release 1 baseline:
- Pre-Release 1 suite (commit `b124f5b`): 33 tests across `grading`, `auth`, `csv`, `security`, `logo`, `hardening` — all still pass with no expectation changes.
- Added in Phase 1: 22 tests (6 BS, 8 fee concession, 8 subscription) → 55 total.
- Added in Phase 1.1: 2 BS tests, 1 concession approval test, plus 17 database integration checks (run separately via `test:integration`).

E2E browser tests: **not run**. The existing Playwright harness targets a running deployment; the application's Drizzle client uses the Neon HTTP driver, so it cannot be pointed at the isolated local PostgreSQL without changing application code, and running it against production is prohibited in this phase.

---

## 10. Remaining limitations

- Restore is serialized with student creation, but not with other concurrent tenant writes (fee payments, attendance, marks, etc.). Those operations remain tenant-scoped and transactional individually, but a restore could race with them; recommend running restores during a maintenance window.
- Restore now requires a working direct/pooled `pg` connection (`feePaymentPool` / `DATABASE_URL`); this is the same pool already used for fee transactions. Verify connection limits and Neon pooler behavior in staging before production use.
- Browser UI flows for the BS picker, concession manager, and subscription banner were not exercised in a browser this phase; they are covered by typecheck/build and server-side tests.
- Production School 1 state was not re-queried in this phase; the Phase 0 read-only baseline remains the reference.
- Integration tests use local PostgreSQL 16.6 rather than a Neon branch; Neon-specific HTTP batching is no longer used by restore, but a staging rehearsal on a Neon branch is still recommended.

---

## 11. Explicit production deployment risks

1. **Migration 0009** is additive but `ALTER TABLE` takes brief locks; apply during low traffic after a verified backup. Verify migration state is at 9 migrations before applying (production baseline from Phase 0).
2. **Enabling `subscription_enforcement` globally** makes any school with no subscription row, expired plan, or no plan read-only. Confirm every production school has an active plan or a documented override before enabling; School 1 must still show Free/50/40 active/active/no expiry/one admin.
3. **Feature flags default off**; enabling `nepal_bs_calendar` or `fee_concessions` changes UI/behavior for all schools. Roll out per school via tenant overrides first if desired.
4. **Restore behavior changed** from Neon HTTP batch to a `pg` pool transaction with an advisory lock; verify the production `DATABASE_URL` pooler supports session advisory locks and transactions from the serverless runtime.
5. **Restore is destructive by design** (replaces tenant rows inside a transaction); ensure a fresh backup is taken immediately before any production restore and confirm no other writes are running.
6. **Notice expiry timezone fix** changes only newly published notices; existing notice timestamps are unchanged.
7. **No production deployment, push, or migration was performed**; all results above are local/isolated only.
