# SikhyaSetu – Nepal Edition
## Comprehensive Technical Audit, Product Localization & Implementation Plan

**Audit date:** 22 December 2026  
**Repository:** https://github.com/bipulkushwaha04-ICT/school-management-system  
**Branch / HEAD:** `main` / `b124f5b`  
**Production:** https://school-management-system-azure-xi.vercel.app  
**Audit mode:** Read-only inspection. No source code, database, migration, environment, Git, Vercel, plan, or permission changes were made.

---

## 1. Executive Summary

SikhyaSetu is already an operational multi-tenant school management SaaS, not a greenfield product. It has a solid core: school-scoped data isolation, four school roles plus platform owner, students/teachers/classes/subjects, student attendance, examinations and marks, configurable grading and GPA, printable bilingual marksheets, fee structures/invoices/partial payments with auditable void/reversal, notices/notes, school branding, platform administration, subscription records, audit logs, and backup/restore.

The Nepal Edition gap is real but concentrated. The highest-value missing pieces are:

1. **Bikram Sambat (BS) calendar** — all dates are AD Gregorian; academic years are only free-text BS labels.
2. **Full Nepali/English localization** — UI is English-only (`lang="en"`); only the marksheet has bilingual headings and the school has a Nepali name.
3. **Fee concessions, discounts and installments** — discount columns exist but invoice creation always writes `0`; no concession/installment workflow.
4. **Online payments** — no eSewa/Khalti/Fonepay integration; “online” is a manually recorded payment method.
5. **Admission/transfer lifecycle** — no online admission workflow, student status history, TC register, or printable Transfer Certificate.
6. **NEB/SEE higher-secondary support** — no Grade 11–12 streams, credit-hour-weighted GPA, symbol/registration numbers, exam routine, admit card, tabulation, transcript or character certificate.
7. **EMIS/IEMIS reporting** — CSV exports only; no template-based Excel exports or official field mapping.
8. **Subscription enforcement and billing** — plans/subscriptions exist, but `studentLimit`, expiry and entitlements are not enforced and there is no billing/payment gateway.
9. **Teacher HR, library, transport, hostel, municipality dashboard** — no schema or code.
10. **PWA/offline/low-bandwidth mode** — responsive UI exists, but no service worker, offline attendance, or cached read-only experience.

**Recommendation:** implement the Nepal Edition incrementally behind additive migrations and feature flags. Start with BS date conversion (AD canonical), fee concessions/installments, server-side subscription enforcement, i18n foundation, and one payment gateway. Preserve all existing production records and never rewrite historical marks, fees, attendance or grading.

---

## 2. Existing System Architecture

| Layer | Verified implementation |
|---|---|
| Framework | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4 |
| Database | Neon PostgreSQL 18.7, Drizzle ORM, 9 migrations (`drizzle/0000`–`0008`) |
| Auth | Email/password (scrypt), DB-backed sessions (`sessions`), 7-day HttpOnly/SameSite=Lax cookie `sms_session`, session rotation, logout invalidation, password change revokes other sessions (`src/lib/auth.ts`, `src/actions/auth.ts`) |
| Roles | `admin`, `teacher`, `student`, `parent`; platform owner determined by `PLATFORM_OWNER_USER_ID`, role `admin`, and configured `SUPERADMIN_EMAIL` (`src/lib/platform-identity.ts`, `src/lib/platform-auth.ts`) |
| Tenant isolation | `school_id` on all domain tables; `currentSchoolId()` derives tenant from session (`src/lib/tenant.ts`); every query/action filters by `schoolId`; cross-tenant isolation covered by QA/security suites |
| Routing | `(app)` authenticated group; `/superadmin` platform console; public marketing/auth routes; API routes under `src/app/api` |
| Mutations | Server actions colocated in page files and `src/actions/`; server-side validation; audit logging via `logAudit()` |
| Security | CSP/HSTS/nosniff/frame deny/referrer/permissions headers (`next.config.ts`); cross-origin mutation guard (`src/proxy.ts`, `src/lib/request-security.ts`); login/contact rate limits; private uploads; MIME/signature checks; logo normalization with `sharp`; credential redaction in contact form |
| File storage | Vercel Blob in production (`@vercel/blob`) or local gitignored `storage/`; private files served only through `/api/files/[id]` with role/class checks |
| Documents/PDF | Browser print via `window.print()` and A4 print CSS; no server-side PDF library; Devanagari font `Noto Sans Devanagari` loaded via `next/font/google` |
| Backups | `/api/data?op=backup` JSON export (strips password hashes/sessions) and `/api/data?op=restore`; admin-only, tenant-scoped, same-origin guarded |
| Tests | 6 test files, 33 unit tests (`tests/*.ts`); separate browser QA suites verified 16/16 QA findings, 70/70 security checks, role workflows, logo, accessibility and responsive checks |
| Deployment | Vercel production; environment variables `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `SUPERADMIN_EMAIL`, `BLOB_READ_WRITE_TOKEN`, `BLOB_STORE_ID`, `BLOB_WEBHOOK_PUBLIC_KEY` (names only verified; values not exposed) |

**Current production baseline:** 31 public tables, 9 migrations applied, one active tenant (School ID 1), 40 active students. No schema changes are proposed to existing columns that would rewrite historical data.

---

## 3. Current Feature Inventory

| Module | Status | Evidence |
|---|---|---|
| Multi-tenant SaaS core | Fully Implemented | `src/db/schema.ts` (`schools`, `schoolId` FKs), `src/lib/tenant.ts`, platform owner/approval/suspension |
| Students | Fully Implemented (core) | `src/app/(app)/students/page.tsx`, `students/[id]/page.tsx`; admission/DOB validation; soft delete; `students.photoUrl` exists but no photo upload UI |
| Teachers | Partially Implemented | `src/app/(app)/teachers/page.tsx`; profile/status/assignment only; no attendance/leave/payroll |
| Classes/sections/subjects | Fully Implemented | `src/app/(app)/classes/page.tsx`, `subjects/page.tsx`; ECD–Grade 10 seeded; arbitrary classes can be added |
| Academic years | Partially Implemented | `src/app/(app)/academic-years/page.tsx`; free-text BS-style names; no BS/AD start/end dates |
| Enrollments/promotion | Fully Implemented | `enrollments` table; `src/app/(app)/promotion/page.tsx`; status `active/promoted/inactive` |
| Student attendance | Fully Implemented | `src/app/(app)/attendance/page.tsx`; P/L/A/LV; Nepal timezone validation; reports; CSV |
| Examinations | Fully Implemented (generic) | `src/app/(app)/examinations/page.tsx`; 6 generic exam types; start/end dates; no subject-wise routine table |
| Marks entry | Fully Implemented | `src/app/(app)/marks/page.tsx`; theory + practical; per-subject full/pass marks |
| Results/GPA/marksheet | Fully Implemented (core) | `src/lib/grading.ts`, `src/app/(app)/results/page.tsx`, `src/app/marksheet/page.tsx`; configurable scale; unweighted GPA; bilingual print marksheet |
| Fee management | Fully Implemented (core) / Partially Implemented (Nepal) | `src/app/(app)/fees/page.tsx`, `fees/invoices/[id]`, `fees/receipts/[id]`; categories/structures/invoices/partial payments/void/reverse/archive; discount columns unused; no installments/gateway |
| Notices & materials | Fully Implemented (in-app) | `src/app/(app)/notices/page.tsx`, `notes/page.tsx`; no SMS/email/push |
| School branding | Fully Implemented | `src/components/SchoolLogo.tsx`, `settings/LogoManager.tsx`, `/api/school-logo` |
| Reports | Partially Implemented | `src/app/(app)/reports/page.tsx`; students/classwise/attendance/results/subject/grade/teachers; CSV only |
| Platform console | Fully Implemented (core) | `/superadmin/*`; schools, users, plans, subscriptions, analytics, reports, audit, settings, messages |
| Subscription/billing | Partially Implemented | `subscription_plans`, `school_subscriptions`; CRUD only; no gateway, billing invoices, enforcement |
| Backup/restore | Fully Implemented | `/api/data`; JSON export excludes password hashes/sessions; restore validates tenant payload |

---

## 4. Nepal Edition Feature Gap Matrix

| Area | Classification | Verified evidence | Gap |
|---|---|---|---|
| BS calendar & academic sessions | Partially Implemented | Free-text `academic_years.name`; AD-only `date` columns; `Asia/Kathmandu` used for “today” (`src/lib/date-validation.ts`) | No BS↔AD conversion, BS picker, BS month/weekday names, BS fiscal-year boundaries or holidays |
| Nepal grading/GPA/marksheets | Implemented but Requires Modification | `grading_scale`, `gradeFor`, `computeClassResults`; 8-band production scale; unweighted average GPA; bilingual marksheet | No credit-hour weighting, effective-dated policies, rank/merit, tabulation, transcript/character certificate |
| ECD–Grade 12 structure | Partially Implemented | Seed creates ECD + Grade 1–10; classes page accepts arbitrary name/level | No predefined Grade 11–12, streams, credit hours, NEB subject templates |
| NEB/SEE examination support | Missing / Dependent on Official Approval | Generic exams only; no symbol/registration numbers, streams, routines, board fields | Requires NEB/SEE format confirmation; live board API not verified/authorized |
| Admission & transfer certificates | Partially Implemented | Admission fields/validation; soft delete; promotion | No application workflow, document upload, status history, TC register/generation, withdrawal/graduation |
| Scholarship & government grants | Missing | No tables/routes; CEHRD scholarship directive exists externally | No schemes, beneficiaries, grants, disbursements |
| Fee discounts/concessions/installments | Partially Implemented | `discount_paisa` columns exist; invoice creation hardcodes `0`; frequencies `one_time/monthly/term/yearly`; partial payments | No discount UI, approvals, concessions, installment schedules, late fee, defaulter reports |
| eSewa/Khalti/Fonepay | Missing / Dependent on External API | Payment methods manual; no gateway SDK/routes/keys | Merchant onboarding, callbacks, reconciliation, refunds, sandbox verification |
| SMS notifications & parent communication | Partially Implemented | In-app notices/notes; parent dashboard; no SMS/email dependency | No templates, outbox, delivery logs, absence/fee alerts, consent |
| Teacher attendance/leave/payroll | Missing | `teachers` profile only; no HR tables/routes | Staff attendance, leave, payroll, allowances, payslips |
| Library/inventory/transport/hostel | Missing | No tables/routes; seeded notice mentions library only | Entire modules absent |
| Municipality education dashboard | Missing | `schools` location fields; platform-wide analytics only | No municipality role/aggregation, read-only local-government view |
| EMIS/IEMIS reporting & Excel | Missing | CSV exports only; no `xlsx`/`exceljs` dependency | No official template mapping, validation, `.xlsx`, export logs |
| Nepali & English interface | Partially Implemented | `lang="en"`; Noto Sans Devanagari loaded; `nameNp`; bilingual marksheet labels | No i18n framework, language switcher, Nepali UI/errors/reports/invoices |
| Low-bandwidth & mobile | Partially Implemented | Responsive 390/768/1440 verified; server components; fast health/dashboard | No PWA/service worker/offline mode; tables scroll horizontally; no data-saver/image pipeline |
| Multi-school SaaS billing | Partially Implemented | Plans/subscriptions CRUD; school status/approval gating; tenant isolation | `studentLimit`/expiry/entitlements not enforced; no billing invoices/payments/renewals/dunning/self-serve signup |

---

## 5. BS Calendar Technical Design

### 5.1 Recommended architecture

- **Canonical storage stays AD Gregorian** (`date` columns already in production). Never store two independent editable copies of the same date.
- Add an internal conversion service `src/lib/bs-date.ts` that wraps a vetted BS conversion dataset/library and exposes:
  - `adToBs(adDate: string): BsDate | null`
  - `bsToAd(bsDate: BsDate): string | null`
  - `formatBs(adDate, pattern, locale)` with Nepali month/weekday names and optional Nepali digits
  - `formatDual(adDate, locale)` → e.g. `2083-09-06 (2026-12-22)`
  - explicit supported-range guard and error for out-of-range dates
- Keep timezone logic in `Asia/Kathmandu` (`SCHOOL_TIME_ZONE` already exists). Convert at UI/input boundaries only; store the resulting AD `YYYY-MM-DD` server-side.
- Add optional BS input fields in forms (BS date picker) that convert to AD before validation and persistence. Display BS alongside AD in attendance, admissions, exams, invoices, receipts, marksheets and certificates.
- **Do not duplicate date columns** unless a later reporting/export requirement demands a materialized BS display; if added, treat BS as derived and never authoritative.

### 5.2 Library comparison (npm registry metadata + README, accessed 22 Dec 2026)

| Library | Version / License | Range & data | Size | Notes |
|---|---|---|---|---|
| `nepali-date-converter` (subeshb1/Nepali-Date) | 3.4.2, MIT | Range defined by bundled `dateConfigMap`; README notes future month lengths may need data updates | ~542 KB unpacked | TypeScript, `NepaliDate`, `getBS()`, `getAD()`, `format(..., 'np')` with Nepali month/weekday names, `dateConfigMap` export; good formatting support |
| `@sbmdkl/nepali-date-converter` | 2.0.5, MIT | Explicit **1978–2099 BS / 1921–2040 AD** | ~44 KB unpacked | Small, simple `adToBs`/`bsToAd`/`calculateAge`; no rich Nepali month/weekday formatting |
| `nepali-date-picker` (Leapfrog) | 2.0.2, ISC | UI picker; check component compatibility with React 19 | — | Picker component, last published 2024; verify React 19/Next 16 compatibility before adopting |
| `nepali-datetime` (opensource-nepal) | 2.0.0, **GPL-3.0** | BS datetime/NPT utilities | — | License review required before use in a commercial SaaS |

**Recommendation:** use `nepali-date-converter` (MIT, formatting + data map) wrapped by our own `bs-date.ts`, or `@sbmdkl/nepali-date-converter` if bundle size is the priority and we implement Nepali formatting ourselves. Verify the supported year table covers at least 1978–2100 BS and lock tests around the boundary. Do not rely on future years without an explicit data-update process. A custom BS date picker built on our own calendar grid (using the library’s month lengths) avoids React 19 compatibility risk.

### 5.3 Database impact

- `academic_years`: add `start_ad date`, `end_ad date` (nullable, additive). BS labels remain `name` (e.g., `2083/2084`).
- Optional `holidays` table (`id`, `school_id`, `ad_date`, `bs_label`, `name_en`, `name_np`, `type`, `is_working_day`).
- No change to existing `students.dob`, `enrollments.admission_date`, `attendance.att_date`, `examinations.start_date/end_date`, `fee_invoices.issue_date/due_date`, `fee_payments.paid_at`; they remain AD.
- If BS input is needed on legacy forms, convert in server action before validation; do not add parallel editable BS columns.

### 5.4 UI component design

- `BsDateInput` client component: BS year/month/day selects (or calendar popover), month lengths from conversion library, Nepali/English labels, hidden AD value or callback; server action receives AD `YYYY-MM-DD`.
- `DualDate` display component: BS primary + AD secondary, configurable per school/user locale.
- Keep native `type="date"` fallback for low-bandwidth/unsupported browsers; show BS preview live.
- Date formatting uses school timezone; receipts/marksheets show BS and AD.

### 5.5 Test strategy

- Table-driven fixtures for BS month lengths and known anchor dates (e.g., 2000-01-01 AD ↔ 2056-09-17 BS; verify against authoritative calendar data before hardcoding).
- Round-trip property tests `adToBs(bsToAd(x)) === x` for 1978–2099 BS.
- Month boundaries (29/30/31/32-day months), year rollover (Baisakh 1), leap-like year variations, Chaitra end.
- Historical dates relevant to students/teachers (e.g., 1980–2026 AD) and future dates through 2040 AD.
- Nepal timezone “today” boundary tests around UTC midnight.
- UI tests: BS picker keyboard navigation, invalid BS date rejection, dual display on marksheet/receipt, print rendering with Devanagari digits.

---

## 6. Nepali/English Localization Architecture

### 6.1 Current state

- `src/app/layout.tsx` sets `<html lang="en">`, loads `Manrope`, `Fraunces`, `Noto_Sans_Devanagari` via `next/font/google`; `locale: "en_NP"`.
- `src/db/schema.ts` stores `schools.nameNp`; settings allow school name in Nepali.
- `src/app/marksheet/page.tsx` uses `font-deva` and bilingual section labels; invoices/receipts are English-only.
- No i18n dependency in `package.json`; all UI strings are hardcoded English.

### 6.2 Recommended architecture

- **Library:** `next-intl` (MIT, current 4.17.4 as of 22 Dec 2026) for Next.js App Router; it supports server components, messages, locale routing or cookie-based locale, and typed keys.
- **Locale source:** `users.locale` (`en`/`ne`) and `schools.default_locale`; cookie fallback for public pages. Resolve order: user preference → school default → `en`.
- **Translation files:** `messages/en.json`, `messages/ne.json` grouped by namespace (`nav`, `auth`, `students`, `attendance`, `exams`, `fees`, `documents`, `validation`, `notifications`, `reports`). No strings hardcoded in components; missing keys fall back to English and are logged in dev.
- **Server validation messages:** return stable message keys or `{ key, params }` from actions and translate in UI; keep server-side validation authoritative.
- **User content:** never translate student names, teacher names, school names, addresses or entered remarks. Translate only system labels/help/errors.
- **Formatting:** `Intl.NumberFormat('ne-NP')` / `'en-IN'` for NPR; BS dates via `bs-date.ts`; Nepali digits optional per user preference; keep `Rs.`/`रु.` formatting consistent in receipts.
- **Language switcher:** in header/profile; writes `users.locale` (or cookie for anonymous pages); persists across sessions; public marketing pages can default to English with Nepali option.
- **Fonts/print:** Noto Sans Devanagari is already bundled by `next/font`; browser print/PDF already renders Devanagari in Chrome. For server-generated PDFs, use headless Chromium HTML→PDF (best Devanagari shaping) or a font-embedding pipeline with a verified Devanagari font; `pdf-lib` alone does not provide reliable complex-script shaping. Test conjuncts/matras in browser print, PDF, tables and receipts.
- **Migration:** additive columns `users.locale`, `schools.default_locale`; default `en`; no data rewrite. Add `NextIntlClientProvider`; wrap layout; convert pages incrementally, starting with navigation/dashboard/login/attendance/marks/fees/marksheet.

### 6.3 PDF/font compatibility assessment

- Existing print pages use `@page { size: A4; margin: 15mm }` and `print-color-adjust: exact`; marksheet uses `font-deva`.
- Browser print works on desktop Chrome; verify mobile print/share PDF behavior and that fonts embed correctly.
- Server PDF is **not currently implemented**; plan a dedicated document renderer using Chromium print-to-PDF in a background job or serverless function with embedded Noto Sans Devanagari. Avoid client-side-only generation for official documents.

---

## 7. Academic Structure and NEB/SEE Design

### 7.1 Existing vs required grading

| Aspect | Existing | Required for NEB/SEE |
|---|---|---|
| Levels | ECD + Grade 1–10 seeded; arbitrary classes addable | ECD, Basic 1–8, Secondary 9–10, Higher Secondary 11–12, streams |
| Grade scale | Configurable 8-band production scale (A+ 90–100 … NG 0–34) | Configurable, effective-dated policies matching current NEB/SEE guidelines |
| GPA | Simple average of subject grade points (`points10` average) | Credit-hour-weighted GPA: `Σ(grade_point × credit_hours) / Σ(credit_hours)` per policy |
| Assessment | Theory + practical full/pass marks | Theory, practical, internal assessment; subject-wise pass rules |
| Board data | None | Symbol no., registration no., subject codes, stream, board exam type |
| Outputs | Marksheet | Routine, admit card, tabulation, result summary, merit list, transcript, character certificate |

**Official source note:** NEB’s official site (`https://neb.gov.np/`, accessed 22 Dec 2026) publishes SEE Class 10 registration notices (e.g., 2083 Kartik 9, `https://neb.gov.np/detail/244`) and Class 12 examination application notices (2083 Poush 1, `https://neb.gov.np/detail/250`), plus result/re-totaling notices. A consolidated official grading/credit-hour regulation or public API was **not** verified from the public site during this audit. Before locking Grade 11–12/SEE rules, confirm the current official grading directive/version with NEB/CDC and record the source, publication date and effective year. Do not claim direct NEB/SEE integration without written authorization and verified API access.

### 7.2 Credit-hour GPA design

- Add `exam_subjects.credit_hours numeric(5,2)` (or `class_subjects`/`subjects.credit_hours` default inherited at exam setup), `theory_full`, `practical_full`, `internal_full`, `subject_code`.
- Add `grading_policies` (id, school_id, name, effective_from, effective_to, board, rounding_rule, pass_rule_json) and link `examinations.grading_policy_id`; keep `grading_scale` rows per policy (or add `policy_id` to scale).
- Compute:
  - `subject_total = theory + practical + internal`
  - `subject_pct = subject_total / full_marks × 100`
  - `subject_grade_point` from policy
  - `GPA = round(Σ(grade_point × credit_hours) / Σ(credit_hours), policy.rounding)`
- Preserve historical results by snapshotting the policy id/version and computed result at publish time (or storing `result_snapshots` JSON for transcripts). Reopening/recomputing must use the exam’s original policy unless explicitly re-published with audit.
- Subject-wise pass: theory/practical/internal minimums per policy; fail-grade rules; practical-only subjects; optional subjects handling.

### 7.3 Database design (additive)

- `classes`: add `level_code` (`ecd`, `basic`, `secondary`, `higher_secondary`), optional `stream_id`.
- `streams` (`id`, `school_id`, `name`, `code`, `is_active`); `class_streams` if streams vary by class.
- `subjects`: add `code` (already exists), `subject_type` (`compulsory/optional/practical`), `credit_hours`, `default_theory_full`, `default_practical_full`, `default_internal_full`; keep existing columns.
- `exam_subjects`: add `credit_hours`, `theory_full`, `practical_full`, `internal_full`, `subject_code`, `is_optional`.
- `examinations`: add `board` (`internal/see/neb`), `grading_policy_id`, `symbol_prefix`, `routine_published_at`.
- `exam_routines` (`exam_id`, `class_id`, `subject_id`, `exam_date`, `start_time`, `end_time`, `room`, `school_id`).
- `exam_registrations` (`exam_id`, `student_id`, `symbol_no`, `registration_no`, `stream`, unique per exam/student).
- `marks`: add `internal` (nullable, default 0), keep `theory`/`practical`.
- `result_snapshots` (`exam_id`, `student_id`, `class_id`, `policy_id`, `result_json`, `published_at`) for immutable transcripts.
- `merit_lists` optional config (exam_id, class_id, enabled, tie-break rule).

### 7.4 Workflow & test scenarios

Workflow: configure policy → configure classes/streams/subjects/credit hours → create exam + routine → register students/symbols → enter marks (theory/practical/internal) → validate completeness → compute results → publish/lock + snapshot → print marksheet/admit card/tabulation/transcript → reopen with audit if correction needed.

Test scenarios: Grade 11 Science with 4 subjects × different credit hours; optional subject excluded; practical-only subject; fail in one theory component; internal assessment weighting; rounding boundary; historical policy change; missing marks blocking publish; empty class skipped; class with zero active students; reopened exam preserving old snapshot.

---

## 8. Document Generation Architecture

### 8.1 Current state

- Marksheet (`src/app/marksheet/page.tsx`), fee invoice (`fees/invoices/[id]/page.tsx`) and receipt (`fees/receipts/[id]/page.tsx`) are printable HTML pages with A4 CSS and `window.print()` (`src/components/print-button.tsx`).
- School logo, bilingual marksheet labels, principal/class teacher signature lines exist.
- No server PDF generation, no document numbering (except invoice/receipt numbers), no issued-document registry, no QR/verification, no admission/TC/ID/transcript templates.

### 8.2 Proposed document framework

- **Template engine:** React server components rendering A4 HTML with print CSS; shared `DocumentShell` (letterhead, logo, school name EN/NE, address, contact, document title, BS/AD issue date, signature blocks, footer with verification code).
- **Numbering:** `document_sequences` (`school_id`, `doc_type`, `academic_year_id`, `prefix`, `next_number`, `padding`, `reset_policy`) with transactional increment; never reuse numbers.
- **Issued registry:** `issued_documents` (`id`, `school_id`, `doc_type`, `document_no`, `student_id`, `staff_id`, `academic_year_id`, `issued_by`, `issued_at`, `bs_date_label`, `snapshot_json`, `verification_code`, `revoked_at`, `revoke_reason`). Snapshots preserve the exact content at issuance.
- **Verification:** optional signed verification URL/QR (random code stored hashed or opaque); verification page shows only minimal non-sensitive status (valid/revoked, doc type, school, date), not full PII.
- **Documents:** admission form, registration form, admission register, student ID card, TC, character certificate, bonafide certificate, study certificate, admit card, marksheet, transcript, fee invoice, payment receipt, teacher ID card, school reports.
- **Security/legal:** admin/authorized staff only; TC/character certificates require school approval workflow and reason; do not generate misleading certificates; log issuance/revocation; private documents stored in private storage; backups include issued registry/snapshots; printable A4 in Nepali/English; BS+AD dates.
- **PDF:** immediate phase uses browser print/save-as-PDF; later server job uses headless Chromium HTML→PDF for reliable Devanagari. Do not use `pdf-lib` alone for Devanagari shaping.

---

## 9. Student Admission and Lifecycle Design

### 9.1 Current state

- Direct student creation with admission number uniqueness, admission date/DOB validation, previous school, guardian fields, soft delete; promotion creates new enrollment and marks old `promoted`.
- No admission application, document upload, status history, TC, withdrawal, graduation, re-admission, or admission register.

### 9.2 Proposed design

- `admission_applications` (`school_id`, applicant details, guardian, previous school, class applied, academic year, status `submitted/reviewing/approved/rejected/waitlisted`, reviewed_by, decision_at, notes).
- `student_documents` (`student_id`, `application_id`, `doc_type`, `file_url` private, `file_name`, `uploaded_by`, `verified`, `verified_by`, `verified_at`).
- `student_status_history` (`student_id`, `school_id`, `status` `active/transferred/withdrawn/graduated/inactive`, `effective_date`, `reason`, `destination_school`, `tc_no`, `created_by`, `created_at`).
- `transfer_certificates` (`school_id`, `student_id`, `tc_no` unique per school, `issue_date`, `reason`, `destination_school`, `snapshot_json`, `issued_by`, `revoked_at`).
- Admission number generation via `document_sequences` or per-school sequence; keep existing `admission_no` values unchanged.
- Actions: submit application (public/office), review/approve/reject, convert approved application to student + enrollment (transaction), upload/verify documents, promote, transfer/withdraw/graduate, issue TC, re-admit (new enrollment linked to history).
- **Preservation:** never delete attendance/marks/invoices/enrollments; student soft delete remains; status history is additive; all actions audit-logged; permissions admin (application submit can be public with rate limiting if enabled).
- **Acceptance:** approved application creates exactly one student/enrollment; TC number unique; transferred student hidden from active rosters but historical results/fees readable by admin; no orphan records.

---

## 10. Financial Management Design

### 10.1 Current state

- `fee_categories`, `fee_structures` (`amount_paisa`, frequency `one_time/monthly/term/yearly`, archive/restore), `fee_invoices` (subtotal/discount/total, void fields), `fee_invoice_items` (discount fields), `fee_payments` (methods cash/bank/online/cheque, `transaction_ref`, status completed/reversed, reversal fields).
- All money in integer paisa; `parseNprToPaisa` enforces 2 decimals, positive, max NPR 10,000,000; void blocked if payments exist; payments reversed not deleted; audit logs.
- Invoice creation always sets discount to `0`; no discount UI, concession, installment schedule, late fee, defaulter report, or gateway.

### 10.2 Proposed design

- `fee_concessions` (`school_id`, `student_id`, `category_id`/`fee_structure_id`, `academic_year_id`, `type` `percent/fixed`, `value`, `reason`, `scheme_code`, `approved_by`, `approved_at`, `valid_from`, `valid_to`, `is_active`); approval required; never auto-applied.
- `invoice_installments` (`invoice_id`, `seq`, `due_date`, `amount_paisa`, `status` `pending/partial/paid/overdue`, `paid_paisa`); invoice creation can generate schedule from fee structure `installment_count`/template.
- `fee_late_fee_rules` (`school_id`, `grace_days`, `type`, `value`, `max_paisa`, `is_active`).
- Server-side calculation order: subtotal → approved concessions (per item/invoice) → total → installment split; payments allocated FIFO or per installment (configurable); never trust client amounts.
- Reports: defaulter by class/section, aging buckets, daily collection, financial-year summary (Nepali fiscal year mapping via BS dates), discount/concession register, audit trail.
- **Payment gateways (separate phase):** `payment_gateway_events` (`provider`, `event_id` unique, `payload_hash`, `processed_at`, `status`), extend `fee_payments` (`gateway`, `gateway_txn_id`, `gateway_status`, `verified_at`), `refunds` table; server-initiated checkout, signed callback verification, idempotency, reconciliation, refunds as new records; credentials only in env; no card data stored.
- Provider verification: eSewa, Khalti and Fonepay are private payment providers; merchant onboarding, current API versions, sandbox access and callback rules must be verified directly with each provider before implementation. Do not hardcode assumed endpoints or credentials.
- **Acceptance:** discount requires approval and is audit-logged; totals always reconcile (subtotal − discounts + late fees = total; paid + due = total); void/reversal preserve history; installment status updates atomically with payments; NPR precision tests pass.

---

## 11. EMIS/IEMIS Reporting Plan

### 11.1 Current state

- CSV exports: `/api/data?op=export&type=students|teachers|classes|attendance|results`; platform reports CSV (`/api/platform/reports`). No `.xlsx`, no EMIS fields, no export logs.

### 11.2 Official source verification

- CEHRD official website (`https://cehrd.gov.np/`, accessed 22 Dec 2026) lists **IEMIS** under services (`https://emis.cehrd.gov.np`).
- CEHRD publishes the School Scholarship Management Directive 2074 (posted 18 Bhadra 2083, `https://cehrd.gov.np/content/15850/school-scholarship-management-directory--2074/`) and a School Detailed Physical Infrastructure Survey guideline 2083.
- MoEST official site (`https://www.moest.gov.np/`, accessed 22 Dec 2026) was also checked; no public machine-readable EMIS/IEMIS export template or API specification was found during this audit.
- **Conclusion:** official field lists/templates must be obtained from CEHRD/IEMIS/local education office before implementing a “government-format” export. Do not invent fields or claim live API integration.

### 11.3 Proposed template-based export

- `emis_field_mappings` (`id`, `template_code`, `template_version`, `field_key`, `source_expression`, `required`, `sensitive`, `effective_from`).
- `emis_export_batches` (`id`, `school_id`, `template_code`, `academic_year_id`, `requested_by`, `created_at`, `row_count`, `status`, `error_report_json`, `file_name`).
- `student_emis_fields` (`student_id`, `school_id`, `academic_year_id`, `field_key`, `value`, `source` `import/manual/derived`, `verified`); restrict sensitive fields (caste/ethnicity, disability, mother tongue) with role permissions and purpose limitation.
- `school_infrastructure` (school_id, academic_year_id, classrooms, toilets, water, electricity, internet, library, etc. — only official fields).
- Export wizard: choose template/year/class → validate required fields → show missing/duplicate/conflict report → generate `.xlsx` via `exceljs` (MIT, 4.4.0) with multi-sheet templates → log batch/download → admin-only; no PII in filenames.
- Future live API/portal upload only after written government authorization and verified endpoint/spec.

---

## 12. Security and Privacy Assessment

### 12.1 Existing controls (verified)

- Tenant isolation: every domain table has `school_id`; queries/actions filter by session tenant; security suite 70/70.
- Role authorization: `requireRole`, `requirePlatformAdmin`, teacher class/subject assignment checks, parent-child links, student own-record checks; teacher IDOR fixed.
- CSRF/origin: `isSameOriginRequest`, `isCrossOriginMutation`; proxy returns 403 for cross-origin mutations; same-origin actions work.
- Rate limiting: login IP/email, contact IP, logo changes.
- Uploads: allowlist, signature checks, 15 MB cap, private storage, authenticated download, path traversal guards; logo normalized to 512 PNG via `sharp`.
- Sessions: HttpOnly/SameSite=Lax/Secure in production; logout/revocation; session rotation; password change revokes others.
- Backup: JSON export strips password hashes/sessions; restore validates `app`/`schoolId`, strips hashes, revokes sessions.
- Headers: CSP, HSTS, nosniff, DENY frame, referrer, permissions.
- Audit: sensitive actions logged; QA audit trail preserved.

### 12.2 New feature risk assessment

| Feature | Security/privacy risk | Required controls |
|---|---|---|
| BS dates | Low; wrong conversion could misstate DOB/admission | Deterministic table + range guard + tests; never approximate; store AD canonical |
| i18n | Low; XSS via translated strings if rendered unsafely | Static JSON messages; React escaping; no user-controlled HTML; missing-key fallback |
| Documents/PDF | High PII; forged certificates | Auth + role, issuance approval, sequential numbers, snapshot, verification code, revocation, private storage, audit, no public file URLs |
| Admission docs | High PII (birth certificates, IDs) | Private upload only, virus/MIME checks, retention policy, admin-only access, audit downloads |
| Fee concessions/installments | Financial manipulation | Server-side calculations, approval + audit, immutable invoice history, role restrictions |
| Payment gateways | Webhook forgery, replay, secret leakage | Signature verification, idempotency keys, timestamp/nonce checks, env secrets, no card data, reconciliation, refunds as records |
| SMS/email | PII to third party, spam | Opt-in/consent, template allowlist, rate limits, delivery logs, redaction, provider DPA |
| Teacher HR/payroll | Sensitive salary/ID data | Admin/accountant roles only, encrypted backups, restricted exports, audit |
| EMIS/IEMIS | Sensitive disaggregated student data | Official field list only, role-gated, export logs, no PII in filenames, retention rules |
| Municipality dashboard | Cross-school aggregation leakage | Separate read-only role scoped to municipality/ward, aggregate-only, no student-level PII, audit access |
| PWA/offline | Cross-tenant cache leakage on shared devices | Tenant/user-scoped cache keys, clear on logout, no sensitive HTML cached, conflict-safe sync |
| Subscription billing | Revenue/financial data | Server-side enforcement, gateway signatures, receipts, audit, no plan changes without superadmin |

**Backup/restore:** every new tenant table must be added to `/api/data` backup/restore table lists with tenant scoping and hash stripping; test restore roundtrip before release. **Retention:** define retention for issued documents, admission docs, SMS logs and payroll; soft-delete/archival rather than hard deletion for financial/academic records.

---

## 13. Database Change Proposal

### 13.1 Principles

- Additive migrations only; no column drops/renames/truncation of existing data.
- Every new tenant table includes `school_id integer not null references schools(id) on delete restrict` plus index on `(school_id, ...)`.
- Prefer `timestamp with time zone` for events and `date` for date-only AD values.
- Use integer paisa for money; `numeric` only for credit hours/percentages where needed.
- Unique constraints scoped by `school_id`; explicit `onDelete` behavior; audit fields (`created_by`, `created_at`, `updated_at`, `voided/reversed` where relevant).
- Migration order follows dependency order; each migration has a rollback note (drop new tables/columns only after verified backup; feature flags for code rollback).

### 13.2 Proposed migrations (phase-wise)

| Phase | Migration | Tables / columns | Key constraints / indexes |
|---|---|---|---|
| 1 | `bs_calendar_foundation` | `academic_years.start_ad`, `end_ad`; `holidays` | `holidays(school_id, ad_date)` index |
| 1 | `fee_concessions_installments` | `fee_concessions`, `invoice_installments`, `fee_late_fee_rules`; `fee_structures.installment_count` | unique active concession rule; index invoice/due date |
| 1 | `subscription_entitlements` | `schools.default_locale`; `users.locale`; `school_subscriptions.grace_until`, `cancelled_at`; `plan_entitlements` | unique plan/feature; index expiry/status |
| 2 | `payment_gateway` | `payment_gateway_events`, `refunds`; `fee_payments.gateway`, `gateway_txn_id`, `gateway_status`, `verified_at` | unique provider+event_id; unique gateway txn |
| 2 | `notifications` | `notification_templates`, `notification_outbox`, `communication_preferences` | index status/created; unique idempotency key |
| 3 | `student_lifecycle` | `admission_applications`, `student_documents`, `student_status_history`, `transfer_certificates`, `document_sequences`, `issued_documents` | unique TC no per school; unique document no; index student/status |
| 4 | `academic_structure_neb_see` | `streams`, `class_streams`; `classes.level_code`, `stream_id`; `subjects` type/credit/default marks; `exam_subjects` credit/internal/optional; `examinations` board/policy; `grading_policies`, `grading_scale.policy_id`; `exam_routines`, `exam_registrations`, `result_snapshots`; `marks.internal` | unique policy+grade; unique exam/student registration; index routine date |
| 4 | `emis_exports` | `emis_field_mappings`, `emis_export_batches`, `student_emis_fields`, `school_infrastructure` | unique template+field; index school/year; sensitive flag |
| 5 | `staff_hr` | `staff_attendance`, `leave_types`, `leave_requests`, `leave_balances`, `salary_structures`, `payroll_runs`, `payslips`, `allowances`, `deductions` | unique staff/date; index status/approver |
| 5 | `operations` | library, inventory, transport, hostel tables | school-scoped unique codes; index allocations |
| 6 | `saas_billing` | `billing_invoices`, `billing_payments`, `billing_events`, `school_usage`, `coupons`; `school_subscriptions.billing_cycle` | unique invoice no; index due/status |

### 13.3 Rollback strategy

- Take verified backup before every migration (existing `/api/data` plus full logical backup).
- Deploy code with feature flags; migrations are additive and backward-compatible.
- Rollback: disable flag → revert code → leave new tables/columns in place until safe; only drop after verified backup and approval. Never roll back by truncating data.

---

## 14. API and UI Architecture

### 14.1 Existing patterns to preserve

- Server components + server actions; validation and authorization in actions; `flashTo` redirects with toast; `PageHead`, `FormModal`, `ConfirmButton`, `Field`, `Badge`, `Empty`, `Icon` components.
- Role navigation in `src/app/(app)/layout.tsx`; school branding via `SchoolLogo`; print pages use A4 CSS.
- API routes for uploads/files/data/health/platform reports/school logo.
- No client-side state library; minimal JS; responsive tables.

### 14.2 Proposed additions

- **New routes:** `(app)/admissions`, `(app)/documents`, `(app)/concessions`, `(app)/hr/attendance`, `(app)/hr/leave`, `(app)/library`, `(app)/transport`, `(app)/reports/emis`, `(app)/settings/localization`, `(app)/exams/routine`, `(app)/exams/admit-cards`, `(app)/exams/tabulation`.
- **API routes:** `POST /api/payments/esewa/initiate`, `GET /api/payments/esewa/callback`, `POST /api/payments/khalti/callback`, `POST /api/payments/fonepay/callback` (or provider-agnostic `/api/payments/[provider]/...`), `POST /api/webhooks/sms`, `GET /api/documents/verify/[code]`, `GET /api/exports/emis/[batchId]`.
- **Server actions:** fee concession approval, installment generation, admission review/approve, status change/TC issue, document issue/revoke, leave approve, payroll run, subscription entitlement checks.
- **UI components:** `BsDateInput`, `DualDate`, `LanguageSwitcher`, `DocumentShell`, `PaymentCheckout`, `ConcessionForm`, `InstallmentTable`, `NotificationCenter`, `ExportWizard`, `DataTable` with mobile cards.
- **Low-bandwidth:** keep server rendering, add pagination/virtualization, compressed assets, skeleton states, PWA shell/offline attendance later; maintain visual identity and avoid heavy UI libraries.

---

## 15. Subscription Plan Recommendations

**Current production plans (read-only verification):**

| Plan | Monthly NPR | Annual NPR | Student limit |
|---|---:|---:|---:|
| Free | 0 | 0 | 50 |
| Basic | 1,500 | 15,000 | 300 |
| Professional | 4,000 | 40,000 | 1,000 |
| Enterprise | 10,000 | 100,000 | Unlimited |

**Recommended Nepal Edition editions (do not modify existing plans until entitlements are enforced):**

| Edition | Target | Suggested price | Core entitlements |
|---|---|---|---|
| Community School | Rural/community schools, ≤100 students | NPR 0 (or subsidized annual) | Core students/teachers/attendance/exams/marksheets/manual fees/notices; 1 admin; CSV export; community support |
| Basic | Small institutional schools, ≤300 students | NPR 1,500–2,000/mo or NPR 15,000–20,000/yr | Parent/student portals; fee invoices/receipts; installments; SMS/email credits; Excel/EMIS exports; 3 admins |
| Professional | Growing schools, ≤1,000 students | NPR 4,000–5,000/mo or NPR 40,000–50,000/yr | Online payments; concessions/scholarships; admission/TC; NEB/SEE reports; teacher leave; priority support |
| Enterprise | Large schools/trusts/municipality groups | NPR 10,000+/mo or custom annual | Unlimited students; multi-school group; municipality dashboard; payroll/library/transport modules; SSO/API; SLA |

- **Enforcement before sale:** `studentLimit`, subscription status/expiry/grace, feature entitlements must be checked server-side in actions/routes and UI. Existing School 1 must be grandfathered/grace-period protected.
- **Add-ons:** SMS credit packs, payment gateway pass-through fees, payroll module, library/transport/hostel, onboarding/training, EMIS/board template setup.
- **Billing:** add billing invoices/receipts, renewal reminders, grace period, dunning, NPR/VAT fields if applicable; payment gateway for subscriptions separate from school fee collection.

---

## 16. Six-Month Development Roadmap

Assumes one primary full-stack developer with AI assistance (~24–26 working weeks; 80% feature capacity, 20% QA/security/support). Each month ends with backup/restore test, tenant-isolation tests, security review and production smoke check.

| Month | Objectives / Features | Database | Backend / Frontend | External dependencies | Effort | QA / Security / Release criteria |
|---|---|---|---|---|---|---|
| **Month 1** | **Must:** BS calendar layer + dual dates; i18n foundation; fee concession/discount wiring; subscription entitlement + expiry/grace enforcement; backup of new tables | `bs_calendar_foundation`, `fee_concessions` (partial), locale columns, `plan_entitlements`, grace fields | `bs-date.ts`, `BsDateInput`, `DualDate`; `next-intl` provider + message files; discount calculation + approval; `canUseFeature`/student-limit checks | npm `nepali-date-converter`, `next-intl` | ~4–5 weeks | BS boundary/round-trip tests; existing dates unchanged; discount audit tests; expired/limit tests; regression 33+ tests; deploy behind flags |
| **Month 2** | **Must:** installment schedules + late fee; eSewa integration (one gateway) + reconciliation; SMS/email outbox + templates; **Should:** absence/fee reminder pilot | `invoice_installments`, `fee_late_fee_rules`, gateway fields/events, notification tables | Schedule generation, payment allocation, signed callback, idempotency, reconciliation UI; notification worker/outbox | eSewa merchant/sandbox credentials; SMS/email provider | ~5–6 weeks | Gateway signature/replay/refund tests; financial reconciliation; SMS consent/log tests; no secrets in repo |
| **Month 3** | **Must:** admission application + review + admission register; student status history; TC generation/print; document framework (sequence/issued registry/verification); **Should:** admission document upload | `admission_applications`, `student_documents`, `student_status_history`, `transfer_certificates`, `document_sequences`, `issued_documents` | Admission workflow, transactional conversion, TC numbering/snapshot, private uploads, print templates | none (browser print) | ~5–6 weeks | Role/tenant tests; TC uniqueness; snapshot immutability; PII access tests; restore roundtrip |
| **Month 4** | **Must:** NEB/SEE academic structure (streams, credit hours, policy versioning, Grade 11–12), credit-hour GPA, routine/admit card/tabulation/transcript; EMIS/IEMIS `.xlsx` template export + validation; **Should:** merit list | `streams`, `grading_policies`, exam columns, `exam_routines`, `exam_registrations`, `result_snapshots`, `marks.internal`, EMIS tables | Policy-aware GPA engine, board fields, routine/admit card, transcript, Excel export wizard | `exceljs`; official NEB grading/credit-hour confirmation; official EMIS template authorization | ~6–7 weeks | Golden-result tests across credit hours/policies; historical result preservation; export validation/missing/duplicate tests; government format review |
| **Month 5** | **Must:** Nepali UI rollout (navigation, dashboard, forms, errors, invoices/receipts, marksheet); **Should:** PWA shell + offline attendance draft, low-bandwidth optimizations; teacher attendance + leave workflow; Khalti | `staff_attendance`, `leave_types`, `leave_requests`, `leave_balances` | Translation rollout, language switcher, offline queue/sync, staff attendance/leave approvals, Khalti callback | Khalti merchant/sandbox; translation review | ~5–6 weeks | Nepali layout/print tests; missing-key tests; offline tenant cache clearing; leave approval tests; Khalti tests |
| **Month 6** | **Must:** subscription billing invoices/receipts/renewals + dunning; security/regression hardening; **Should:** Fonepay; teacher payroll/allowances; municipality read-only dashboard pilot; library/transport pilot; **Future:** hostel/live government API | Billing tables, payroll tables, municipality role/view, library/transport tables | Billing cycle, renewal reminders, payroll run/payslips, aggregate dashboard, pilot modules | Fonepay merchant; municipality data-sharing agreement; payroll policy review | ~5–6 weeks | Full security audit, tenant isolation, backup/restore drill, performance/accessibility, UAT with pilot school |

**MoSCoW separation:**

- **Must-have:** BS calendar; fee concessions/installments; eSewa; subscription enforcement; i18n foundation; admission/TC; NEB/SEE core; EMIS template export; security/backup tests.
- **Should-have:** SMS/email engine; full Nepali rollout; PWA/offline; teacher attendance/leave; billing invoices/renewals; Khalti.
- **Could-have:** payroll; municipality dashboard; library/transport; Fonepay; merit lists.
- **Future:** hostel, inventory, live government/NEB APIs, WhatsApp, advanced BI.

**Parallelization:** BS calendar + i18n scaffolding can run in parallel with fee concessions; payment gateway sandbox setup can run while installment UI is built; EMIS template discovery can start in Month 1 but implementation waits for official templates; translation work can start early with key extraction.

---

## 17. Estimated Effort and Dependencies

| Feature | Effort (1 dev + QA) | Dependencies | Parallelizable |
|---|---|---|---|
| BS calendar + dual dates | 2–3 weeks | Library selection/verification; test fixtures | Yes (with i18n/fees) |
| i18n foundation + full Nepali UI | 6–10 weeks (foundation 1–2; rollout 5–8) | Translation review; font/PDF verification | Yes |
| Fee concessions/installments/late fees | 4–6 weeks | BS fiscal-year mapping; approval roles | Yes |
| eSewa | 3–4 weeks | Merchant/sandbox credentials | Partially |
| Khalti / Fonepay | 3–4 weeks each | Merchant credentials/docs | No (after gateway abstraction) |
| Subscription enforcement + billing | 5–8 weeks | Plan entitlement design; grace policy | Yes |
| SMS/email outbox | 2–3 weeks | Provider account, sender ID/consent | Yes |
| Admission/TC + documents | 4–6 weeks | Private upload; numbering; print templates | Partially |
| NEB/SEE enhancements | 5–8 weeks | Official grading/credit-hour confirmation | Partially |
| EMIS/IEMIS `.xlsx` | 2–4 weeks | Official template/authorization | After template |
| Teacher attendance/leave | 3–4 weeks | HR policy | Yes |
| Payroll/allowances | 5–7 weeks | Salary/tax rules; approval workflow | No |
| Library/inventory/transport/hostel | 2–4 weeks each | School operations policy | Yes |
| Municipality dashboard | 4–6 weeks | Data-sharing agreement; role design | After aggregation model |
| PWA/offline | 3–5 weeks | Cache/sync design | Yes |

**External dependencies:** eSewa/Khalti/Fonepay merchant onboarding and current API docs; SMS/email provider accounts; official NEB/SEE grading/credit-hour guidelines; CEHRD/IEMIS official export template/authorization; municipality data-sharing agreement; translation quality review; font/PDF validation.

---

## 18. Testing and Acceptance Criteria

### 18.1 Existing test baseline

- `npm run test`: 33 unit tests across auth, CSV, grading, hardening, logo, security.
- Verified browser/QA suites: 16/16 QA findings, 70/70 security checks, role workflows (teacher/student/parent), platform superadmin, backup/restore, logo management, responsive/accessibility (42/42), production role pages (26/26).
- `npm run typecheck`, `npm run lint`, `npm run build`, `npm audit --omit=dev` (0 vulnerabilities) previously passed at HEAD `b124f5b`.

### 18.2 New test coverage required

| Area | Acceptance tests |
|---|---|
| BS calendar | Known anchor dates, month lengths, 1978–2099 BS round-trip, leap-like years, year rollover, timezone boundary, invalid/out-of-range rejection, UI picker keyboard, print BS/AD |
| i18n | All keys present in `ne`/`en`; missing key falls back; no raw key in UI; Nepali validation messages; number/date formatting; print/PDF Devanagari; language preference persistence |
| Grading/NEB | Credit-hour GPA golden cases; rounding; optional/practical/internal; subject fail rules; effective-dated policy; historical snapshot unchanged after policy edit; empty class publish; reopen preserves snapshot |
| Fees | Discount approval + audit; percent/fixed rounding in paisa; installment allocation; late fee cap; void/reverse; totals reconcile; overpayment/negative/overflow; financial-year report |
| Gateways | Signature verification, replay/idempotency, amount mismatch rejection, refund record, reconciliation, no secret exposure |
| Admissions/TC | Application → student transaction; duplicate admission no; TC unique; status history; transferred student hidden from active lists but history readable; private document access |
| Documents | Sequence uniqueness; snapshot immutable; verification page shows minimal data; revoke; authorization; print A4 in Nepali/English |
| EMIS export | Template validation; missing/duplicate report; export log; admin-only; sensitive field permissions; no PII in filename |
| Subscription | Student limit enforced at create/import; expired/grace behavior; entitlement checks on server; existing school grandfathering |
| Tenant/security | Every new table filtered by `school_id`; cross-school tests for all new endpoints/actions; CSRF/rate limits; backup/restore roundtrip includes new tables; no password hashes in backups |

### 18.3 Release acceptance

- All existing tests + new tests pass; backup verified before migration; restore test passes; typecheck/lint/build pass; `npm audit` clean; production smoke on public/auth/admin/teacher/student/parent routes; no console errors; rollback plan documented.

---

## 19. Risks and Mitigation

| Risk | Impact | Mitigation |
|---|---|---|
| Incorrect BS conversion / future year data | Wrong DOB/admission/exam dates | Vetted library + guarded range + comprehensive tests + data-update process; AD canonical |
| Grading/credit-hour change alters historical results | Legal/transcript disputes | Effective-dated policies + result snapshots + never recompute historical results silently |
| Migration/data loss | Production outage/data loss | Additive migrations, verified backups, staging/test tenant, transaction tests, feature flags, no destructive rollback |
| Gateway security/reconciliation | Financial loss/fraud | Server-side signature verification, idempotency, amount validation, reconciliation reports, env secrets, no card storage |
| PII leakage via documents/EMIS/admission uploads | Privacy/legal harm | Private storage, role checks, audit downloads, minimal verification page, retention rules, sensitive-field restrictions |
| Subscription enforcement breaks existing school | Loss of access/trust | Grace period, grandfather existing school, warning banners, admin override audit, phased enforcement |
| Scope overload for one developer | Delays/quality drops | MoSCoW, monthly release slices, reuse existing components, defer could-have modules |
| Devanagari PDF rendering issues | Unreadable official documents | Browser print baseline; headless Chromium PDF; font/shaping tests across documents |
| Translation quality/inconsistency | User confusion | Glossary + native review, key-based system, English fallback, screenshot review |
| External approvals (NEB/EMIS/gateways) | Blocked features | Start with template-based exports and configurable policies; pursue approvals in parallel; never claim integration early |
| Low-bandwidth/offline cache leaks | Cross-tenant data exposure | Tenant/user-scoped cache, clear on logout, no sensitive HTML cache, sync conflict handling |

---

## 20. Top 10 Features to Implement First

| # | Feature | Business value | Complexity | Priority | Dependencies | Key risks | Acceptance criteria |
|---|---|---|---|---|---|---|---|
| 1 | **BS calendar & dual dates** | Schools operate in BS; unlocks adoption across all workflows | Medium | Critical | BS library/data verification | Wrong conversion | Round-trip + boundary tests; existing AD data unchanged; BS/AD shown on marksheet/receipt/attendance |
| 2 | **Fee concessions, discounts & installments** | Real fee collection; existing discount columns are unused | Large | Critical | BS fiscal-year mapping; approval roles | Financial miscalculation | Server-side totals reconcile; approvals audited; installment statuses correct |
| 3 | **Subscription limit/expiry enforcement** | Protects SaaS revenue and plan integrity | Large | Critical | Entitlement model; grace policy | Locking out existing school | Limits/expiry enforced server-side; School 1 grandfathered; tests pass |
| 4 | **eSewa payment integration** | Parent convenience, faster collection, audit trail | Medium–Large | Critical | Merchant/sandbox credentials | Webhook forgery/replay | Signed callback, idempotency, reconciliation, refunds, no secret leakage |
| 5 | **Nepali/English i18n foundation** | Staff/parent accessibility; marksheet already bilingual | Large | High | Translation review; next-intl | Missing keys/layout breakage | Language switch persists; all keys fallback; Nepali print/PDF verified |
| 6 | **Admission + Transfer Certificate workflow** | Compliance and student lifecycle; replaces soft-delete-only exit | Large | High | Private uploads; numbering | PII exposure/duplicate TC | Application→student transaction; unique TC; status history; audit |
| 7 | **NEB/SEE exam enhancements** | Opens Grade 11–12 market; correct GPA/transcripts | Large | High | Official grading confirmation | Historical result alteration | Credit-hour GPA tests; policy snapshots; routine/admit card/transcript |
| 8 | **SMS/email notification engine** | Parent engagement; absence/fee/exam alerts | Medium | High | Provider account/consent | Spam/PII leak | Templates, opt-in, delivery logs, retries, rate limits |
| 9 | **EMIS/IEMIS-compatible Excel exports** | Reduces government reporting burden | Medium | High | Official template/authorization | Wrong fields/sensitive data | Template validation, missing/duplicate report, export log, admin-only |
| 10 | **Teacher attendance & leave workflow** | Staff compliance; stepping stone to payroll | Medium | High | HR policy | Approval abuse | Attendance/leave balances, approvals, audit, role checks |

### Final recommendation: What should SikhyaSetu implement first?

**Start with the compatibility and revenue foundations, not a broad rewrite:**

1. **BS calendar layer (AD canonical)** — highest Nepal-specific adoption value and low data risk when implemented as a conversion/display layer.
2. **Fee concessions, discounts and installments** — completes a half-built financial area and directly affects daily school operations.
3. **Server-side subscription enforcement with grace period** — protects the SaaS model before adding paid features.
4. **i18n foundation** — enables Nepali UI incrementally without blocking backend work.
5. **One payment gateway (eSewa)** — validates the payment architecture before adding Khalti/Fonepay.

Deliver these in Month 1–2 behind additive migrations and feature flags, with verified backups, regression tests, tenant-isolation tests and a restore drill before enabling them for School 1. Only after these foundations are stable should the team add admission/TC, NEB/SEE credit-hour grading, EMIS `.xlsx` exports, SMS, and staff HR modules.

---

### Audit Compliance Statement

- No source code, database records, migrations, environment variables, dependencies, `package.json`, Git branches, commits, pushes, Vercel deployments, subscription plans, or user permissions were modified.
- All findings are based on the repository at HEAD `b124f5b` and read-only database/metadata inspection.
- Official Nepal government references were checked on 22 Dec 2026; where a consolidated official grading/credit-hour or EMIS/IEMIS machine-readable specification was not publicly verifiable, it is explicitly marked as requiring confirmation/authorization rather than assumed.
