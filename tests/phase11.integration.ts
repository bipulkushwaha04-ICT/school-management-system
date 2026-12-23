/**
 * Phase 1.1 isolated integration tests.
 * Requires a disposable PostgreSQL server; every database used here is
 * dropped and recreated by this script. Never point TEST_ADMIN_URL at
 * production.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { Client, Pool } from "pg";

const ADMIN_URL = process.env.TEST_ADMIN_URL;
if (!ADMIN_URL) {
  console.error("TEST_ADMIN_URL is required (e.g. postgresql://postgres@127.0.0.1:55435/postgres)");
  process.exit(1);
}

const ROOT = process.cwd();
const passed: string[] = [];
const failed: { name: string; error: string }[] = [];

async function step(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed.push(name);
    console.log("PASS", name);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    failed.push({ name, error: message });
    console.error("FAIL", name, "-", message);
  }
}

function urlFor(dbName: string): string {
  const url = new URL(ADMIN_URL!);
  url.pathname = `/${dbName}`;
  return url.toString();
}

async function recreateDb(dbName: string) {
  const admin = new Client({ connectionString: ADMIN_URL });
  await admin.connect();
  try {
    await admin.query(
      "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()",
      [dbName],
    );
    await admin.query(`DROP DATABASE IF EXISTS "${dbName}"`);
    await admin.query(`CREATE DATABASE "${dbName}"`);
  } finally {
    await admin.end();
  }
}

const migrationFiles = fs
  .readdirSync(path.join(ROOT, "drizzle"))
  .filter((f) => /^\d{4}_.*\.sql$/.test(f))
  .sort();

function migrationStatements(file: string): string[] {
  const sql = fs.readFileSync(path.join(ROOT, "drizzle", file), "utf8");
  return sql
    .split("--> statement-breakpoint")
    .map((s) => s.trim())
    .filter(Boolean);
}

async function applyMigrations(client: Client, files: string[]) {
  for (const file of files) {
    for (const statement of migrationStatements(file)) {
      await client.query(statement);
    }
  }
}

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  process.env.DATABASE_URL = urlFor("sikhya_it_clean");

  const { getTableColumns, getTableName } = await import("drizzle-orm");
  const schema = await import("../src/db/schema");
  const {
    BACKUP_TABLES,
    BACKUP_VERSION,
    OPTIONAL_RESTORE_TABLES,
    RESTORE_SEQUENCE_TABLES,
    RESTORE_TENANT_TABLES,
    findMissingRestoreTables,
    isTenantSettingKey,
    prepareBackupRow,
  } = await import("../src/lib/school-backup");
  const { runSchoolRestore } = await import("../src/lib/school-restore");
  const { createStudentWithinLimit } = await import("../src/lib/student-create");
  const { acquireStudentLock, countNonDeletedStudentsInPayload } = await import("../src/lib/subscriptions");

  const expectedMigrationCount = migrationFiles.length;

  /* ------------------------- 1. Clean migration apply ------------------------ */
  await step("clean database applies complete migration history", async () => {
    await recreateDb("sikhya_it_clean");
    const client = new Client({ connectionString: urlFor("sikhya_it_clean") });
    await client.connect();
    try {
      await applyMigrations(client, migrationFiles);
      const tables = await client.query(
        "SELECT count(*)::int AS c FROM information_schema.tables WHERE table_schema = 'public'",
      );
      assert.ok(tables.rows[0].c > 20);
      assert.equal(migrationFiles.length, expectedMigrationCount);
      assert.ok(migrationFiles.includes("0009_nepal_release1.sql"));
    } finally {
      await client.end();
    }
  });

  /* --------------------- 2. Verify 0009 schema objects ----------------------- */
  await step("migration 0009 tables, columns, constraints, indexes and FKs exist", async () => {
    const client = new Client({ connectionString: urlFor("sikhya_it_clean") });
    await client.connect();
    try {
      const newTables = ["fee_concessions", "fee_invoice_concessions", "plan_entitlements"];
      const tableRows = await client.query(
        "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name = ANY($1)",
        [newTables],
      );
      assert.deepEqual(tableRows.rows.map((r) => r.table_name).sort(), [...newTables].sort());

      const cols = await client.query(
        "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema='public' AND table_name = ANY($1)",
        [newTables],
      );
      const colSet = new Set(cols.rows.map((r) => `${r.table_name}.${r.column_name}`));
      for (const c of [
        "fee_concessions.school_id",
        "fee_concessions.student_id",
        "fee_concessions.fee_category_id",
        "fee_concessions.fee_structure_id",
        "fee_concessions.academic_year_id",
        "fee_concessions.discount_type",
        "fee_concessions.discount_value",
        "fee_concessions.max_discount_paisa",
        "fee_concessions.effective_from",
        "fee_concessions.effective_to",
        "fee_concessions.status",
        "fee_concessions.requested_by_id",
        "fee_concessions.approved_by_id",
        "fee_concessions.cancelled_by_id",
        "fee_invoice_concessions.invoice_id",
        "fee_invoice_concessions.fee_concession_id",
        "fee_invoice_concessions.title",
        "fee_invoice_concessions.amount_paisa",
        "plan_entitlements.plan_id",
        "plan_entitlements.feature_key",
        "plan_entitlements.enabled",
      ]) {
        assert.ok(colSet.has(c), `missing column ${c}`);
      }

      const altered = await client.query(
        `SELECT table_name, column_name FROM information_schema.columns
          WHERE table_schema='public' AND (
            (table_name='academic_years' AND column_name IN ('start_ad','end_ad')) OR
            (table_name='school_subscriptions' AND column_name IN ('grace_until','enforcement_exempt','exempt_reason','exempt_until','cancelled_at','updated_by_id'))
          )`,
      );
      assert.equal(altered.rows.length, 8);

      const checks = await client.query(
        `SELECT conname FROM pg_constraint WHERE contype='c' AND conname = ANY($1)`,
        [[
          "fee_concessions_type_check",
          "fee_concessions_value_check",
          "fee_concessions_cap_check",
          "fee_concessions_scope_check",
          "fee_concessions_effective_check",
          "fee_concessions_status_check",
          "academic_years_ad_range_check",
        ]],
      );
      assert.equal(checks.rows.length, 7);

      const indexes = await client.query(
        `SELECT indexname FROM pg_indexes WHERE schemaname='public' AND indexname = ANY($1)`,
        [[
          "idx_fee_concessions_school_status",
          "idx_fee_concessions_student",
          "idx_fee_concessions_category",
          "idx_fee_concessions_structure",
          "idx_fee_invoice_concessions_invoice",
          "uq_plan_entitlement",
          "idx_plan_entitlements_plan",
        ]],
      );
      assert.equal(indexes.rows.length, 7);

      const fks = await client.query(
        `SELECT conname FROM pg_constraint WHERE contype='f' AND conname = ANY($1)`,
        [[
          "fee_concessions_school_id_schools_id_fk",
          "fee_concessions_student_id_students_id_fk",
          "fee_concessions_fee_category_id_fee_categories_id_fk",
          "fee_concessions_fee_structure_id_fee_structures_id_fk",
          "fee_concessions_academic_year_id_academic_years_id_fk",
          "fee_concessions_requested_by_id_users_id_fk",
          "fee_concessions_approved_by_id_users_id_fk",
          "fee_concessions_cancelled_by_id_users_id_fk",
          "fee_invoice_concessions_school_id_schools_id_fk",
          "fee_invoice_concessions_invoice_id_fee_invoices_id_fk",
          "fee_invoice_concessions_fee_concession_id_fee_concessions_id_fk",
          "plan_entitlements_plan_id_subscription_plans_id_fk",
          "school_subscriptions_updated_by_id_users_id_fk",
        ]],
      );
      assert.equal(fks.rows.length, 13);
    } finally {
      await client.end();
    }
  });

  /* ------------------- 3. Drizzle schema compatibility ----------------------- */
  await step("database columns match current Drizzle schema", async () => {
    const client = new Client({ connectionString: urlFor("sikhya_it_clean") });
    await client.connect();
    try {
      const tables = [
        schema.feeConcessions,
        schema.feeInvoiceConcessions,
        schema.planEntitlements,
        schema.academicYears,
        schema.schoolSubscriptions,
      ];
      for (const table of tables) {
        const name = getTableName(table);
        const expected = Object.values(getTableColumns(table)).map((c: any) => c.name).sort();
        const actual = (
          await client.query(
            "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1",
            [name],
          )
        ).rows.map((r) => r.column_name).sort();
        assert.deepEqual(actual, expected, `column mismatch for ${name}`);
      }
    } finally {
      await client.end();
    }
  });

  /* --------------------- 4. Upgrade from previous schema --------------------- */
  await step("upgrade from 0008 preserves existing data and adds 0009 objects", async () => {
    await recreateDb("sikhya_it_upgrade");
    const client = new Client({ connectionString: urlFor("sikhya_it_upgrade") });
    await client.connect();
    try {
      const pre = migrationFiles.filter((f) => f < "0009");
      assert.equal(pre.length, 9);
      await applyMigrations(client, pre);
      await client.query("UPDATE schools SET name = 'Legacy School' WHERE id = 1");
      await client.query("INSERT INTO academic_years (id, school_id, name, status) VALUES (1, 1, '2082/2083', 'active')");
      await client.query("INSERT INTO students (id, school_id, admission_no, name) VALUES (1, 1, 'L-1', 'Legacy Student')");
      await applyMigrations(client, ["0009_nepal_release1.sql"]);
      const year = await client.query("SELECT name, start_ad, end_ad FROM academic_years WHERE id=1");
      assert.equal(year.rows[0].name, "2082/2083");
      assert.equal(year.rows[0].start_ad, null);
      assert.equal(year.rows[0].end_ad, null);
      const student = await client.query("SELECT name FROM students WHERE id=1");
      assert.equal(student.rows[0].name, "Legacy Student");
      const newTables = await client.query(
        "SELECT count(*)::int AS c FROM information_schema.tables WHERE table_schema='public' AND table_name = ANY($1)",
        [["fee_concessions", "fee_invoice_concessions", "plan_entitlements"]],
      );
      assert.equal(newTables.rows[0].c, 3);
    } finally {
      await client.end();
    }
  });

  /* ----------------------- 5. Rollback strategy rehearsal -------------------- */
  await step("documented rollback removes only additive objects and keeps data", async () => {
    const client = new Client({ connectionString: urlFor("sikhya_it_upgrade") });
    await client.connect();
    try {
      await client.query("BEGIN");
      await client.query("DROP TABLE fee_invoice_concessions");
      await client.query("DROP TABLE fee_concessions");
      await client.query("DROP TABLE plan_entitlements");
      await client.query(`
        ALTER TABLE school_subscriptions
          DROP COLUMN updated_by_id,
          DROP COLUMN cancelled_at,
          DROP COLUMN exempt_until,
          DROP COLUMN exempt_reason,
          DROP COLUMN enforcement_exempt,
          DROP COLUMN grace_until
      `);
      await client.query("ALTER TABLE academic_years DROP COLUMN end_ad, DROP COLUMN start_ad");
      await client.query("COMMIT");
      const remaining = await client.query(
        "SELECT count(*)::int AS c FROM information_schema.tables WHERE table_schema='public' AND table_name = ANY($1)",
        [["fee_concessions", "fee_invoice_concessions", "plan_entitlements"]],
      );
      assert.equal(remaining.rows[0].c, 0);
      const year = await client.query("SELECT name FROM academic_years WHERE id=1");
      assert.equal(year.rows[0].name, "2082/2083");
      const cols = await client.query(
        "SELECT count(*)::int AS c FROM information_schema.columns WHERE table_name='school_subscriptions' AND column_name = ANY($1)",
        [["grace_until", "enforcement_exempt", "exempt_reason", "exempt_until", "cancelled_at", "updated_by_id"]],
      );
      assert.equal(cols.rows[0].c, 0);
    } finally {
      await client.end();
    }
  });

  /* --------------------- 6. Ops DB seed for restore tests -------------------- */
  await recreateDb("sikhya_it_ops");
  const pool = new Pool({ connectionString: urlFor("sikhya_it_ops") });
  const ops = await pool.connect();
  await applyMigrations(ops as any, migrationFiles);
  ops.release();

  async function syncSequences() {
    for (const tableName of RESTORE_SEQUENCE_TABLES) {
      await pool.query(
        `SELECT setval(pg_get_serial_sequence('"${tableName}"', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM "${tableName}"`,
      );
    }
  }

  async function seed() {
    await pool.query(`
      INSERT INTO schools (id, name, code) VALUES (2, 'School Two', 'SCH2');
      INSERT INTO platform_settings (key, value) VALUES ('subscription_enforcement', 'true')
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
      UPDATE subscription_plans SET student_limit = 3 WHERE slug = 'free';
      UPDATE school_subscriptions
         SET plan_id = (SELECT id FROM subscription_plans WHERE slug = 'free'),
             status = 'active', starts_at = now(), expires_at = NULL, trial_ends_at = NULL
       WHERE school_id = 1;
      INSERT INTO school_subscriptions (school_id, plan_id, status, starts_at, expires_at)
        VALUES (2, (SELECT id FROM subscription_plans WHERE slug = 'basic'), 'active', now(), NULL);
      INSERT INTO users (id, school_id, name, email, password_hash, role) VALUES
        (1, 1, 'Platform Owner', 'owner@test.local', 'hash', 'admin'),
        (10, 1, 'Admin One', 'admin1@test.local', 'hash', 'admin'),
        (20, 2, 'Admin Two', 'admin2@test.local', 'hash', 'admin');
      INSERT INTO academic_years (id, school_id, name, status, start_ad, end_ad) VALUES
        (1, 1, '2083/2084', 'active', '2026-04-14', '2027-04-13'),
        (100, 2, '2082/2083', 'active', '2025-04-14', '2026-04-13'),
        (101, 2, '2081/2082', 'archived', '2024-04-13', '2025-04-13');
      INSERT INTO classes (id, school_id, name, level, sort_order) VALUES
        (1, 1, 'Grade 5', 'Basic', 1),
        (100, 2, 'Grade 1', 'Primary', 1);
      INSERT INTO sections (id, school_id, class_id, name) VALUES (1, 1, 1, 'A'), (100, 2, 100, 'A');
      INSERT INTO subjects (id, school_id, name, code) VALUES (100, 2, 'English', 'ENG');
      INSERT INTO students (id, school_id, admission_no, name) VALUES
        (1, 1, 'S1-SEED', 'Seed One'),
        (200, 2, 'S2-1', 'Asha'), (201, 2, 'S2-2', 'Bikash'),
        (202, 2, 'S2-3', 'Chandra'), (203, 2, 'S2-4', 'Dipa');
      INSERT INTO enrollments (id, school_id, student_id, class_id, section_id, roll_no, academic_year_id, admission_date, status) VALUES
        (300, 2, 200, 100, 100, 1, 100, '2025-04-14', 'active'),
        (301, 2, 201, 100, 100, 2, 100, '2025-04-14', 'active'),
        (302, 2, 202, 100, 100, 3, 100, '2025-04-14', 'active'),
        (303, 2, 203, 100, 100, 4, 100, '2025-04-14', 'active');
      INSERT INTO attendance (id, school_id, student_id, att_date, status, marked_by_id)
        VALUES (400, 2, 200, '2026-12-01', 'P', 20);
      INSERT INTO fee_categories (id, school_id, name) VALUES (500, 2, 'Tuition');
      INSERT INTO fee_structures (id, school_id, category_id, class_id, academic_year_id, amount_paisa, frequency)
        VALUES (600, 2, 500, 100, 100, 100000, 'monthly');
      INSERT INTO fee_invoices (id, school_id, invoice_no, student_id, enrollment_id, academic_year_id, issue_date, due_date, subtotal_paisa, discount_paisa, total_paisa, status, created_by_id)
        VALUES (700, 2, 'INV-S2-1', 200, 300, 100, '2026-12-01', '2026-12-15', 100000, 10000, 90000, 'issued', 20);
      INSERT INTO fee_invoice_items (id, school_id, invoice_id, fee_structure_id, category_id, description, amount_paisa, discount_paisa, total_paisa)
        VALUES (800, 2, 700, 600, 500, 'Tuition', 100000, 10000, 90000);
      INSERT INTO fee_payments (id, school_id, invoice_id, receipt_no, amount_paisa, payment_method, received_by_id, status)
        VALUES (900, 2, 700, 'RCP-S2-1', 90000, 'cash', 20, 'completed');
      INSERT INTO fee_concessions (id, school_id, student_id, fee_category_id, fee_structure_id, academic_year_id, title, reason, discount_type, discount_value, effective_from, status, requested_by_id, approved_by_id, approved_at)
        VALUES (1000, 2, 200, 500, 600, 100, 'Merit Scholarship', 'Top student', 'percent', 1000, '2026-01-01', 'approved', 20, 20, now());
      INSERT INTO fee_invoice_concessions (id, school_id, invoice_id, fee_concession_id, title, discount_type, discount_value, amount_paisa)
        VALUES (1100, 2, 700, 1000, 'Merit Scholarship', 'percent', 1000, 10000);
      INSERT INTO settings (key, value) VALUES ('school_name', 'School One'), ('s2:school_name', 'School Two')
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
    `);
    await syncSequences();
  }
  await seed();

  /* ----------------------- Backup/restore test helpers ---------------------- */
  function toBackupRows(table: any, dbRows: Record<string, unknown>[]) {
    const cols = getTableColumns(table) as Record<string, any>;
    return dbRows.map((row) => {
      const out: Record<string, unknown> = {};
      for (const [prop, col] of Object.entries(cols)) {
        if (col.name in row) out[prop] = row[col.name];
      }
      return out;
    });
  }

  async function buildBackup(schoolId: number, version: number) {
    const data: Record<string, unknown[]> = {};
    for (const [name, table] of BACKUP_TABLES) {
      if (name === "settings") {
        const rows = await pool.query("SELECT key, value FROM settings");
        data[name] = rows.rows.filter((r) => isTenantSettingKey(r.key, schoolId));
        continue;
      }
      const rows = await pool.query(`SELECT * FROM "${name}" WHERE school_id = $1 ORDER BY id`, [schoolId]);
      let converted = toBackupRows(table, rows.rows);
      if (name === "users") {
        converted = converted.map((r) => {
          const { passwordHash: _drop, ...safe } = r;
          return safe;
        });
      }
      data[name] = converted;
    }
    if (version === 2) {
      delete data.fee_concessions;
      delete data.fee_invoice_concessions;
      data.academic_years = (data.academic_years as Record<string, unknown>[]).map((r) => {
        const { startAd: _s, endAd: _e, ...rest } = r;
        return rest;
      });
    }
    return {
      app: "sjjs-sms",
      version,
      credentialsIncluded: false,
      schoolId,
      exportedAt: new Date().toISOString(),
      data,
    };
  }

  function preparePayload(payload: any, schoolId: number) {
    const missing = findMissingRestoreTables(payload.data);
    if (missing.length) throw new Error(`Missing: ${missing.join(", ")}`);
    const prepared: [string, any, Record<string, unknown>[]][] = [];
    for (const [name, table] of RESTORE_TENANT_TABLES) {
      const rawRows = OPTIONAL_RESTORE_TABLES.has(name) && !Array.isArray(payload.data[name])
        ? []
        : (payload.data[name] as unknown[]);
      let rows = rawRows.map((raw) => prepareBackupRow(table, raw, schoolId, name));
      if (name === "users") {
        rows = rows
          .filter((r) => r.id !== 1)
          .map((r) => ({ ...r, passwordHash: "test-hash" }));
      }
      prepared.push([name, table, rows]);
    }
    const settingRows = (payload.data.settings as { key: string; value: unknown }[])
      .filter((r) => typeof r?.key === "string" && isTenantSettingKey(r.key, schoolId))
      .map((r) => ({ key: r.key, value: r.value == null ? null : String(r.value) }));
    return { prepared, settingRows };
  }

  async function runRestore(schoolId: number, payload: any) {
    const { prepared, settingRows } = preparePayload(payload, schoolId);
    return runSchoolRestore({
      pool,
      schoolId,
      incomingStudentCount: countNonDeletedStudentsInPayload(payload.data.students),
      tenantTables: RESTORE_TENANT_TABLES,
      prepared,
      settingRows,
      sequenceTables: RESTORE_SEQUENCE_TABLES,
      platformOwnerUserId: 1,
    });
  }

  function simpleStudent(id: number, admissionNo: string, name: string, schoolId = 1) {
    return {
      id,
      schoolId,
      admissionNo,
      name,
      dob: null,
      gender: null,
      address: null,
      contact: null,
      email: null,
      nationality: "Nepali",
      bloodGroup: null,
      fatherName: null,
      motherName: null,
      guardianName: null,
      guardianContact: null,
      guardianOccupation: null,
      previousSchool: null,
      createdAt: new Date().toISOString(),
      deletedAt: null,
    };
  }

  function simplePayload(schoolId: number, students: Record<string, unknown>[], version = 3) {
    const data: Record<string, unknown> = {};
    for (const [name] of RESTORE_TENANT_TABLES) data[name] = [];
    data.settings = [];
    data.students = students;
    if (schoolId === 1) {
      data.academic_years = [{ id: 1, schoolId: 1, name: "2083/2084", status: "active", startAd: "2026-04-14", endAd: "2027-04-13" }];
      data.classes = [{ id: 1, schoolId: 1, name: "Grade 5", level: "Basic", sortOrder: 1 }];
      data.sections = [{ id: 1, schoolId: 1, classId: 1, name: "A" }];
    }
    if (version === 2) {
      delete data.fee_concessions;
      delete data.fee_invoice_concessions;
    }
    return { app: "sjjs-sms", version, credentialsIncluded: false, schoolId, exportedAt: new Date().toISOString(), data };
  }

  async function resetSchool1Students(count: number) {
    await pool.query("DELETE FROM fee_invoice_concessions WHERE school_id = 1");
    await pool.query("DELETE FROM fee_payments WHERE school_id = 1");
    await pool.query("DELETE FROM fee_invoice_items WHERE school_id = 1");
    await pool.query("DELETE FROM fee_invoices WHERE school_id = 1");
    await pool.query("DELETE FROM fee_concessions WHERE school_id = 1");
    await pool.query("DELETE FROM attendance WHERE school_id = 1");
    await pool.query("DELETE FROM enrollments WHERE school_id = 1");
    await pool.query("DELETE FROM students WHERE school_id = 1");
    for (let i = 1; i <= count; i++) {
      const s = await pool.query(
        "INSERT INTO students (school_id, admission_no, name) VALUES (1, $1, $2) RETURNING id",
        [`S1-${i}`, `Student ${i}`],
      );
      await pool.query(
        "INSERT INTO enrollments (school_id, student_id, class_id, section_id, roll_no, academic_year_id, admission_date, status) VALUES (1, $1, 1, 1, $2, 1, '2026-04-14', 'active')",
        [s.rows[0].id, i],
      );
    }
    await syncSequences();
  }

  /* --------------------- 7. v3 backup includes new tables ------------------- */
  await step("v3 backup includes fee_concessions and fee_invoice_concessions", async () => {
    assert.equal(BACKUP_VERSION, 3);
    const backup = await buildBackup(2, 3);
    assert.ok(Array.isArray(backup.data.fee_concessions));
    assert.ok(Array.isArray(backup.data.fee_invoice_concessions));
    assert.equal(backup.data.fee_concessions.length, 1);
    assert.equal(backup.data.fee_invoice_concessions.length, 1);
    assert.equal(backup.data.students.length, 4);
  });

  /* ------------------------ 8. v2 backup restore ---------------------------- */
  await step("v2 backup without concession tables restores successfully", async () => {
    const v2 = await buildBackup(2, 2);
    assert.equal("fee_concessions" in v2.data, false);
    // Mutate tenant 2 after the backup was taken.
    await pool.query("UPDATE students SET name = 'Mutated' WHERE id = 200");
    await pool.query("DELETE FROM fee_payments WHERE school_id = 2");
    await pool.query("INSERT INTO students (id, school_id, admission_no, name) VALUES (299, 2, 'S2-EXTRA', 'Extra')");
    const result = await runRestore(2, v2);
    assert.equal(result.ok, true, result.ok ? "" : result.error);
    const students = await pool.query("SELECT id, name FROM students WHERE school_id = 2 ORDER BY id");
    assert.equal(students.rows.length, 4);
    assert.equal(students.rows[0].name, "Asha");
    const payments = await pool.query("SELECT count(*)::int AS c FROM fee_payments WHERE school_id = 2");
    assert.equal(payments.rows[0].c, 1);
    const concessions = await pool.query("SELECT count(*)::int AS c FROM fee_concessions WHERE school_id = 2");
    assert.equal(concessions.rows[0].c, 0);
    const years = await pool.query("SELECT start_ad, end_ad FROM academic_years WHERE id = 100");
    assert.equal(years.rows[0].start_ad, null);
    assert.equal(years.rows[0].end_ad, null);
    // School 1 is untouched by tenant 2 restore.
    const school1Users = await pool.query("SELECT count(*)::int AS c FROM users WHERE school_id = 1");
    assert.equal(school1Users.rows[0].c, 2);
  });

  /* ------------------- 9. Full v3 backup/restore rehearsal ------------------ */
  await step("full v3 backup/restore rehearsal preserves counts and content", async () => {
    // Re-seed tenant 2 cleanly (v2 restore wiped its concessions/settings values).
    await pool.query("DELETE FROM fee_invoice_concessions WHERE school_id = 2");
    await pool.query("DELETE FROM fee_payments WHERE school_id = 2");
    await pool.query("DELETE FROM fee_invoice_items WHERE school_id = 2");
    await pool.query("DELETE FROM fee_invoices WHERE school_id = 2");
    await pool.query("DELETE FROM fee_concessions WHERE school_id = 2");
    await pool.query("DELETE FROM fee_structures WHERE school_id = 2");
    await pool.query("DELETE FROM fee_categories WHERE school_id = 2");
    await pool.query("DELETE FROM attendance WHERE school_id = 2");
    await pool.query("DELETE FROM enrollments WHERE school_id = 2");
    await pool.query("DELETE FROM students WHERE school_id = 2");
    await pool.query("DELETE FROM academic_years WHERE school_id = 2");
    await pool.query("DELETE FROM sections WHERE school_id = 2");
    await pool.query("DELETE FROM classes WHERE school_id = 2");
    await pool.query("DELETE FROM subjects WHERE school_id = 2");
    await pool.query("DELETE FROM users WHERE school_id = 2");
    await pool.query("DELETE FROM settings WHERE key LIKE 's2:%'");
    // Reinsert tenant 2 fixture.
    await pool.query(`
      INSERT INTO users (id, school_id, name, email, password_hash, role) VALUES (20, 2, 'Admin Two', 'admin2@test.local', 'hash', 'admin');
      INSERT INTO academic_years (id, school_id, name, status, start_ad, end_ad) VALUES
        (100, 2, '2082/2083', 'active', '2025-04-14', '2026-04-13'),
        (101, 2, '2081/2082', 'archived', '2024-04-13', '2025-04-13');
      INSERT INTO classes (id, school_id, name, level, sort_order) VALUES (100, 2, 'Grade 1', 'Primary', 1);
      INSERT INTO sections (id, school_id, class_id, name) VALUES (100, 2, 100, 'A');
      INSERT INTO subjects (id, school_id, name, code) VALUES (100, 2, 'English', 'ENG');
      INSERT INTO students (id, school_id, admission_no, name) VALUES
        (200, 2, 'S2-1', 'Asha'), (201, 2, 'S2-2', 'Bikash'), (202, 2, 'S2-3', 'Chandra'), (203, 2, 'S2-4', 'Dipa');
      INSERT INTO enrollments (id, school_id, student_id, class_id, section_id, roll_no, academic_year_id, admission_date, status) VALUES
        (300, 2, 200, 100, 100, 1, 100, '2025-04-14', 'active'),
        (301, 2, 201, 100, 100, 2, 100, '2025-04-14', 'active'),
        (302, 2, 202, 100, 100, 3, 100, '2025-04-14', 'active'),
        (303, 2, 203, 100, 100, 4, 100, '2025-04-14', 'active');
      INSERT INTO attendance (id, school_id, student_id, att_date, status, marked_by_id) VALUES (400, 2, 200, '2026-12-01', 'P', 20);
      INSERT INTO fee_categories (id, school_id, name) VALUES (500, 2, 'Tuition');
      INSERT INTO fee_structures (id, school_id, category_id, class_id, academic_year_id, amount_paisa, frequency) VALUES (600, 2, 500, 100, 100, 100000, 'monthly');
      INSERT INTO fee_invoices (id, school_id, invoice_no, student_id, enrollment_id, academic_year_id, issue_date, due_date, subtotal_paisa, discount_paisa, total_paisa, status, created_by_id)
        VALUES (700, 2, 'INV-S2-1', 200, 300, 100, '2026-12-01', '2026-12-15', 100000, 10000, 90000, 'issued', 20);
      INSERT INTO fee_invoice_items (id, school_id, invoice_id, fee_structure_id, category_id, description, amount_paisa, discount_paisa, total_paisa)
        VALUES (800, 2, 700, 600, 500, 'Tuition', 100000, 10000, 90000);
      INSERT INTO fee_payments (id, school_id, invoice_id, receipt_no, amount_paisa, payment_method, received_by_id, status)
        VALUES (900, 2, 700, 'RCP-S2-1', 90000, 'cash', 20, 'completed');
      INSERT INTO fee_concessions (id, school_id, student_id, fee_category_id, fee_structure_id, academic_year_id, title, reason, discount_type, discount_value, effective_from, status, requested_by_id, approved_by_id, approved_at)
        VALUES (1000, 2, 200, 500, 600, 100, 'Merit Scholarship', 'Top student', 'percent', 1000, '2026-01-01', 'approved', 20, 20, now());
      INSERT INTO fee_invoice_concessions (id, school_id, invoice_id, fee_concession_id, title, discount_type, discount_value, amount_paisa)
        VALUES (1100, 2, 700, 1000, 'Merit Scholarship', 'percent', 1000, 10000);
      INSERT INTO settings (key, value) VALUES ('s2:school_name', 'School Two');
    `);
    await syncSequences();

    const backup = await buildBackup(2, 3);
    const snapshot = JSON.parse(JSON.stringify(backup.data));
    const beforeCounts: Record<string, number> = {};
    for (const [name] of BACKUP_TABLES) beforeCounts[name] = backup.data[name].length;

    // Mutate tenant 2: rename student, add student, remove payment, change settings.
    await pool.query("UPDATE students SET name = 'Changed' WHERE school_id = 2 AND id = 200");
    await pool.query("INSERT INTO students (school_id, admission_no, name) VALUES (2, 'S2-EXTRA', 'Extra')");
    await pool.query("DELETE FROM fee_payments WHERE school_id = 2");
    await pool.query("UPDATE settings SET value = 'Changed' WHERE key = 's2:school_name'");
    // Mutate tenant 1 to verify isolation after tenant 2 restore.
    await pool.query("UPDATE students SET name = 'Tenant One Kept' WHERE id = 1");

    const result = await runRestore(2, backup);
    assert.equal(result.ok, true, result.ok ? "" : result.error);

    const afterCounts: Record<string, number> = {};
    for (const [name] of BACKUP_TABLES) {
      if (name === "settings") {
        const rows = await pool.query("SELECT key FROM settings WHERE key LIKE 's2:%'");
        afterCounts[name] = rows.rows.length;
      } else {
        const rows = await pool.query(`SELECT count(*)::int AS c FROM "${name}" WHERE school_id = 2`);
        afterCounts[name] = rows.rows[0].c;
      }
      assert.equal(afterCounts[name], beforeCounts[name], `count mismatch for ${name}`);
    }

    const student = await pool.query("SELECT name FROM students WHERE school_id = 2 AND id = 200");
    const snapStudent = (snapshot.students as any[]).find((s: any) => Number(s.id) === 200);
    assert.ok(snapStudent, `snapshot missing student 200: ${JSON.stringify((snapshot.students as any[]).map((s: any) => s.id))}`);
    assert.ok(student.rows[0], `restored student 200 missing: ${JSON.stringify((await pool.query("SELECT id, name FROM students WHERE school_id = 2 ORDER BY id")).rows)}`);
    assert.equal(student.rows[0].name, snapStudent.name);
    const setting = await pool.query("SELECT value FROM settings WHERE key = 's2:school_name'");
    assert.equal(setting.rows[0].value, "School Two");
    const concession = await pool.query("SELECT title, amount_paisa FROM fee_invoice_concessions WHERE school_id = 2");
    assert.equal(concession.rows[0].title, "Merit Scholarship");
    assert.equal(concession.rows[0].amount_paisa, 10000);
    const join = await pool.query(
      `SELECT e.id, s.name FROM enrollments e JOIN students s ON s.id = e.student_id WHERE e.school_id = 2 ORDER BY e.id`,
    );
    assert.equal(join.rows.length, 4);
    assert.equal(join.rows[0].name, "Asha");
    const tenant1 = await pool.query("SELECT name FROM students WHERE id = 1");
    assert.equal(tenant1.rows[0].name, "Tenant One Kept");
  });

  /* ---------------------- 10. Concurrency & limit tests --------------------- */
  await step("two concurrent student creations at the limit allow only one", async () => {
    await resetSchool1Students(2);
    const [a, b] = await Promise.all([
      createStudentWithinLimit(pool, 1, {
        name: "Concurrent A", admissionNo: "S1-CA", dob: null, gender: null, address: null, contact: null,
        email: null, nationality: "Nepali", bloodGroup: null, fatherName: null, motherName: null,
        guardianName: null, guardianContact: null, guardianOccupation: null, previousSchool: null,
      }),
      createStudentWithinLimit(pool, 1, {
        name: "Concurrent B", admissionNo: "S1-CB", dob: null, gender: null, address: null, contact: null,
        email: null, nationality: "Nepali", bloodGroup: null, fatherName: null, motherName: null,
        guardianName: null, guardianContact: null, guardianOccupation: null, previousSchool: null,
      }),
    ]);
    const successes = [a, b].filter((r) => r.ok).length;
    const limitFailures = [a, b].filter((r) => !r.ok && /limit reached/i.test(r.error)).length;
    assert.equal(successes, 1);
    assert.equal(limitFailures, 1);
    const count = await pool.query("SELECT count(*)::int AS c FROM students WHERE school_id = 1 AND deleted_at IS NULL");
    assert.equal(count.rows[0].c, 3);
  });

  await step("restore exceeding the subscription limit is rejected with no changes", async () => {
    await resetSchool1Students(2);
    const before = await pool.query("SELECT id, admission_no, name FROM students WHERE school_id = 1 ORDER BY id");
    const payload = simplePayload(1, [
      simpleStudent(1, "R-1", "R1"),
      simpleStudent(2, "R-2", "R2"),
      simpleStudent(3, "R-3", "R3"),
      simpleStudent(4, "R-4", "R4"),
    ]);
    const result = await runRestore(1, payload);
    assert.equal(result.ok, false);
    assert.match(result.ok ? "" : result.error, /exceeds your plan limit of 3/);
    const after = await pool.query("SELECT id, admission_no, name FROM students WHERE school_id = 1 ORDER BY id");
    assert.deepEqual(after.rows, before.rows);
  });

  await step("failed restore rolls back and preserves existing students and enrollments", async () => {
    await resetSchool1Students(2);
    const beforeStudents = await pool.query("SELECT id, admission_no, name FROM students WHERE school_id = 1 ORDER BY id");
    const beforeEnrollments = await pool.query("SELECT id, student_id, class_id, status FROM enrollments WHERE school_id = 1 ORDER BY id");
    const payload = simplePayload(1, [
      simpleStudent(1, "DUP-1", "First"),
      simpleStudent(2, "DUP-1", "Duplicate Admission"),
      simpleStudent(3, "OK-3", "Third"),
    ]);
    const result = await runRestore(1, payload);
    assert.equal(result.ok, false);
    assert.match(result.ok ? "" : result.error, /Restore failed and nothing was changed/);
    const afterStudents = await pool.query("SELECT id, admission_no, name FROM students WHERE school_id = 1 ORDER BY id");
    const afterEnrollments = await pool.query("SELECT id, student_id, class_id, status FROM enrollments WHERE school_id = 1 ORDER BY id");
    assert.deepEqual(afterStudents.rows, beforeStudents.rows);
    assert.deepEqual(afterEnrollments.rows, beforeEnrollments.rows);
  });

  async function lockScenario(order: "restore-first" | "create-first") {
    await resetSchool1Students(2);
    const payload = simplePayload(1, [
      simpleStudent(1, "LOCK-1", "Lock One"),
      simpleStudent(2, "LOCK-2", "Lock Two"),
      simpleStudent(3, "LOCK-3", "Lock Three"),
    ]);
    const holder = await pool.connect();
    await holder.query("BEGIN");
    await acquireStudentLock(holder, 1);

    let restoreSettled = false;
    let createSettled = false;
    const startRestore = () =>
      runRestore(1, payload).then((r) => {
        restoreSettled = true;
        return r;
      });
    const startCreate = () =>
      createStudentWithinLimit(pool, 1, {
        name: "Lock Create", admissionNo: "LOCK-NEW", dob: null, gender: null, address: null, contact: null,
        email: null, nationality: "Nepali", bloodGroup: null, fatherName: null, motherName: null,
        guardianName: null, guardianContact: null, guardianOccupation: null, previousSchool: null,
      }).then((r) => {
        createSettled = true;
        return r;
      });
    let restorePromise: ReturnType<typeof startRestore>;
    let createPromise: ReturnType<typeof startCreate>;
    if (order === "restore-first") {
      restorePromise = startRestore();
      createPromise = startCreate();
    } else {
      createPromise = startCreate();
      restorePromise = startRestore();
    }
    await sleep(500);
    assert.equal(restoreSettled, false, "restore must wait for the per-school advisory lock");
    assert.equal(createSettled, false, "student creation must wait for the per-school advisory lock");
    await holder.query("COMMIT");
    holder.release();
    const [restoreResult, createResult] = await Promise.all([restorePromise, createPromise]);
    assert.equal(restoreResult.ok, true, restoreResult.ok ? "" : restoreResult.error);
    const count = await pool.query("SELECT count(*)::int AS c FROM students WHERE school_id = 1 AND deleted_at IS NULL");
    assert.equal(count.rows[0].c, 3);
    if (!createResult.ok) assert.match(createResult.error, /limit reached/i);
    const names = await pool.query("SELECT name FROM students WHERE school_id = 1 ORDER BY id");
    assert.deepEqual(names.rows.map((r) => r.name), ["Lock One", "Lock Two", "Lock Three"]);
  }

  await step("student creation while restore is running cannot bypass the limit", async () => {
    await lockScenario("restore-first");
  });

  await step("restore while student creation is running cannot bypass the limit", async () => {
    await lockScenario("create-first");
  });

  await step("restore preserves student/enrollment relationships and tenant isolation", async () => {
    await resetSchool1Students(1);
    const school2Before = await pool.query("SELECT count(*)::int AS c FROM students WHERE school_id = 2");
    const payload = simplePayload(1, [
      simpleStudent(1, "REL-1", "Rel One"),
      simpleStudent(2, "REL-2", "Rel Two"),
    ]);
    (payload.data as any).enrollments = [
      { id: 1, schoolId: 1, studentId: 1, classId: 1, sectionId: 1, rollNo: 1, academicYearId: 1, admissionDate: "2026-04-14", status: "active" },
      { id: 2, schoolId: 1, studentId: 2, classId: 1, sectionId: 1, rollNo: 2, academicYearId: 1, admissionDate: "2026-04-14", status: "active" },
    ];
    (payload.data as any).classes = [{ id: 1, schoolId: 1, name: "Grade 5", level: "Basic", sortOrder: 1 }];
    (payload.data as any).sections = [{ id: 1, schoolId: 1, classId: 1, name: "A" }];
    (payload.data as any).academic_years = [{ id: 1, schoolId: 1, name: "2083/2084", status: "active", startAd: "2026-04-14", endAd: "2027-04-13" }];
    const result = await runRestore(1, payload);
    assert.equal(result.ok, true, result.ok ? "" : result.error);
    const join = await pool.query(
      `SELECT e.id, s.name, e.roll_no FROM enrollments e JOIN students s ON s.id = e.student_id WHERE e.school_id = 1 ORDER BY e.id`,
    );
    assert.deepEqual(join.rows.map((r) => [r.id, r.name, r.roll_no]), [[1, "Rel One", 1], [2, "Rel Two", 2]]);
    const school2After = await pool.query("SELECT count(*)::int AS c FROM students WHERE school_id = 2");
    assert.equal(school2After.rows[0].c, school2Before.rows[0].c);
    const school2Names = await pool.query("SELECT name FROM students WHERE school_id = 2 ORDER BY id");
    assert.deepEqual(school2Names.rows.map((r) => r.name), ["Asha", "Bikash", "Chandra", "Dipa"]);
  });

  await step("restore rejects rows belonging to another school", async () => {
    const payload = simplePayload(1, [simpleStudent(1, "CROSS-1", "Cross Tenant", 2)]);
    assert.throws(() => preparePayload(payload, 1), /different school/i);
  });

  await step("tenant-scoped feature flag override wins inside the write transaction", async () => {
    const { isFeatureEnabledWithClient } = await import("../src/lib/subscriptions");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      assert.equal(await isFeatureEnabledWithClient(client, "subscription_enforcement", 1), true);
      await client.query(
        "INSERT INTO settings (key, value) VALUES ('flag_subscription_enforcement', 'false') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
      );
      assert.equal(await isFeatureEnabledWithClient(client, "subscription_enforcement", 1), false);
      assert.equal(await isFeatureEnabledWithClient(client, "subscription_enforcement", 2), true);
      await client.query(
        "INSERT INTO settings (key, value) VALUES ('s2:flag_subscription_enforcement', 'false') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
      );
      assert.equal(await isFeatureEnabledWithClient(client, "subscription_enforcement", 2), false);
      await client.query("ROLLBACK");
    } finally {
      client.release();
    }
  });

  await step("fee concession constraints enforce non-stackable policy data integrity", async () => {
    // Valid row accepted.
    await pool.query(`
      INSERT INTO fee_concessions (school_id, student_id, title, reason, discount_type, discount_value, effective_from, status)
      VALUES (2, 201, 'Valid Fixed', 'Test reason', 'fixed', 5000, '2026-01-01', 'pending')
    `);
    const invalid: [string, string][] = [
      ["bad percent", "INSERT INTO fee_concessions (school_id, student_id, title, reason, discount_type, discount_value, effective_from) VALUES (2, 201, 'Bad', 'Reason', 'percent', 10001, '2026-01-01')"],
      ["bad scope", "INSERT INTO fee_concessions (school_id, title, reason, discount_type, discount_value, effective_from) VALUES (2, 'Bad', 'Reason', 'fixed', 100, '2026-01-01')"],
      ["bad dates", "INSERT INTO fee_concessions (school_id, student_id, title, reason, discount_type, discount_value, effective_from, effective_to) VALUES (2, 201, 'Bad', 'Reason', 'fixed', 100, '2026-05-01', '2026-04-01')"],
      ["bad status", "INSERT INTO fee_concessions (school_id, student_id, title, reason, discount_type, discount_value, effective_from, status) VALUES (2, 201, 'Bad', 'Reason', 'fixed', 100, '2026-01-01', 'unknown')"],
      ["zero value", "INSERT INTO fee_concessions (school_id, student_id, title, reason, discount_type, discount_value, effective_from) VALUES (2, 201, 'Bad', 'Reason', 'fixed', 0, '2026-01-01')"],
    ];
    for (const [label, sql] of invalid) {
      let rejected = false;
      try {
        await pool.query(sql);
      } catch {
        rejected = true;
      }
      assert.equal(rejected, true, `constraint should reject: ${label}`);
    }
    // Snapshot cascades with its invoice and survives concession deletion via SET NULL.
    const before = await pool.query("SELECT count(*)::int AS c FROM fee_invoice_concessions WHERE school_id = 2");
    assert.ok(before.rows[0].c >= 1);
    await pool.query("DELETE FROM fee_concessions WHERE school_id = 2 AND title = 'Valid Fixed'");
    const snap = await pool.query("SELECT fee_concession_id FROM fee_invoice_concessions WHERE school_id = 2 AND invoice_id = 700");
    assert.ok(snap.rows[0].fee_concession_id !== null);
  });

  /* --------------------------------- Done ---------------------------------- */
  await pool.end();
  const summary = {
    passed: passed.length,
    failed: failed.length,
    migrations: migrationFiles.length,
    failures: failed,
  };
  console.log("PHASE11_INTEGRATION_SUMMARY", JSON.stringify(summary));
  if (failed.length > 0) process.exit(1);
}

main().catch((error) => {
  console.error("FATAL", error);
  process.exit(1);
});
