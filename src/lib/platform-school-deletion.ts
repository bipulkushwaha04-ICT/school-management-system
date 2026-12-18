import "server-only";

import { Pool, type PoolClient } from "pg";
import { pgPoolConfig } from "./pg-pool-config";

const globalForPg = globalThis as unknown as {
  platformSchoolPool?: Pool;
};

export const platformSchoolPool =
  globalForPg.platformSchoolPool ??
  new Pool({
    ...pgPoolConfig(),
    max: 3,
  });

if (process.env.NODE_ENV !== "production") {
  globalForPg.platformSchoolPool = platformSchoolPool;
}

export class SchoolDeletionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SchoolDeletionError";
  }
}

export const SCHOOL_SCOPED_TABLES = [
  "academic_years",
  "attendance",
  "audit_logs",
  "class_subjects",
  "classes",
  "enrollments",
  "exam_subjects",
  "examinations",
  "fee_categories",
  "fee_invoice_items",
  "fee_invoices",
  "fee_payments",
  "fee_structures",
  "grading_scale",
  "marks",
  "notes",
  "notices",
  "parent_children",
  "school_subscriptions",
  "sections",
  "students",
  "subjects",
  "teachers",
  "users",
] as const;

export async function getPlatformSchoolDeletionPageData(ownerUserId: number) {
  const ownerResult = await platformSchoolPool.query(
    "SELECT school_id FROM users WHERE id = $1 LIMIT 1",
    [ownerUserId],
  );

  const ownerSchoolId = ownerResult.rows[0]
    ? Number(ownerResult.rows[0].school_id)
    : null;

  const union = SCHOOL_SCOPED_TABLES.map(
    (table) =>
      `SELECT school_id, '${table}' AS table_name, COUNT(*)::bigint AS record_count FROM "${table}" GROUP BY school_id`,
  );

  union.push(`
    SELECT u.school_id, 'sessions' AS table_name, COUNT(*)::bigint AS record_count
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    GROUP BY u.school_id
  `);

  union.push(`
    SELECT
      CASE WHEN key ~ '^s[0-9]+:' THEN substring(key from '^s([0-9]+):')::int ELSE 1 END AS school_id,
      'settings' AS table_name,
      COUNT(*)::bigint AS record_count
    FROM settings
    GROUP BY 1
  `);

  const result = await platformSchoolPool.query(union.join("\nUNION ALL\n"));

  const countsBySchool: Record<number, Record<string, number>> = {};

  for (const row of result.rows) {
    const schoolId = Number(row.school_id);
    countsBySchool[schoolId] ??= {};
    countsBySchool[schoolId][row.table_name] = Number(row.record_count);
  }

  return { ownerSchoolId, countsBySchool };
}

function quoteIdentifier(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

async function checkCrossSchoolReferences(
  client: PoolClient,
  schoolId: number,
) {
  const constraints = await client.query(`
    SELECT
      fk.oid,
      child.relname AS child_table,
      parent.relname AS parent_table,
      array_agg(child_attr.attname::text ORDER BY key_pair.ord) AS child_columns,
      array_agg(parent_attr.attname::text ORDER BY key_pair.ord) AS parent_columns,
      EXISTS (
        SELECT 1 FROM pg_attribute a
        WHERE a.attrelid = child.oid
          AND a.attname = 'school_id'
          AND NOT a.attisdropped
      ) AS child_has_school_id,
      EXISTS (
        SELECT 1 FROM pg_attribute a
        WHERE a.attrelid = parent.oid
          AND a.attname = 'school_id'
          AND NOT a.attisdropped
      ) AS parent_has_school_id
    FROM pg_constraint fk
    JOIN pg_class child ON child.oid = fk.conrelid
    JOIN pg_namespace child_ns ON child_ns.oid = child.relnamespace
    JOIN pg_class parent ON parent.oid = fk.confrelid
    JOIN pg_namespace parent_ns ON parent_ns.oid = parent.relnamespace
    JOIN LATERAL unnest(fk.conkey, fk.confkey)
      WITH ORDINALITY AS key_pair(child_attnum, parent_attnum, ord)
      ON TRUE
    JOIN pg_attribute child_attr
      ON child_attr.attrelid = child.oid
      AND child_attr.attnum = key_pair.child_attnum
    JOIN pg_attribute parent_attr
      ON parent_attr.attrelid = parent.oid
      AND parent_attr.attnum = key_pair.parent_attnum
    WHERE fk.contype = 'f'
      AND child_ns.nspname = 'public'
      AND parent_ns.nspname = 'public'
    GROUP BY
      fk.oid, child.oid, parent.oid,
      child.relname, parent.relname
  `);

  for (const fk of constraints.rows) {
    if (!fk.child_has_school_id || !fk.parent_has_school_id) continue;

    const childTable = quoteIdentifier(fk.child_table);
    const parentTable = quoteIdentifier(fk.parent_table);

    const joins = (fk.child_columns as string[])
      .map(
        (column, index) =>
          `c.${quoteIdentifier(column)} = p.${quoteIdentifier(fk.parent_columns[index])}`,
      )
      .join(" AND ");

    const result = await client.query(
      `SELECT 1
       FROM ${childTable} c
       JOIN ${parentTable} p ON ${joins}
       WHERE c.school_id <> $1
         AND p.school_id = $1
       LIMIT 1`,
      [schoolId],
    );

    if (result.rowCount) {
      throw new SchoolDeletionError(
        `Deletion blocked: another school's ${fk.child_table} records reference this school's ${fk.parent_table} records. Resolve that relationship first.`,
      );
    }
  }

  const externalStudentLinks = await client.query(
    `SELECT 1
     FROM users u
     JOIN students s ON s.id = u.student_id
     WHERE u.school_id <> $1 AND s.school_id = $1
     LIMIT 1`,
    [schoolId],
  );

  if (externalStudentLinks.rowCount) {
    throw new SchoolDeletionError(
      "Deletion blocked: another school's user account references a student in this school.",
    );
  }

  const externalTeacherLinks = await client.query(
    `SELECT 1
     FROM users u
     JOIN teachers t ON t.id = u.teacher_id
     WHERE u.school_id <> $1 AND t.school_id = $1
     LIMIT 1`,
    [schoolId],
  );

  if (externalTeacherLinks.rowCount) {
    throw new SchoolDeletionError(
      "Deletion blocked: another school's user account references a teacher in this school.",
    );
  }
}

export async function permanentlyDeleteSchool(
  schoolId: number,
  confirmationName: string,
  ownerUserId: number,
) {
  const client = await platformSchoolPool.connect();

  try {
    await client.query("BEGIN");

    const targetResult = await client.query(
      `SELECT id, name, code, status
       FROM schools
       WHERE id = $1
       FOR UPDATE`,
      [schoolId],
    );

    const target = targetResult.rows[0];

    if (!target) {
      throw new SchoolDeletionError("School not found.");
    }

    const ownerResult = await client.query(
      `SELECT id, school_id
       FROM users
       WHERE id = $1
       FOR UPDATE`,
      [ownerUserId],
    );

    const owner = ownerResult.rows[0];

    if (!owner) {
      throw new SchoolDeletionError("Platform owner account could not be verified.");
    }

    const ownerSchoolId = Number(owner.school_id);

    if (schoolId === 1 || schoolId === ownerSchoolId) {
      throw new SchoolDeletionError(
        "This school is protected and cannot be deleted.",
      );
    }

    if (target.status === "active") {
      throw new SchoolDeletionError(
        "Deactivate or suspend the school before permanent deletion.",
      );
    }

    if (confirmationName.trim() !== target.name) {
      throw new SchoolDeletionError(
        "The school name confirmation does not match exactly.",
      );
    }

    await checkCrossSchoolReferences(client, schoolId);

    const counts: Record<string, number> = {};

    for (const table of SCHOOL_SCOPED_TABLES) {
      const result = await client.query(
        `SELECT COUNT(*)::bigint AS total FROM "${table}" WHERE school_id = $1`,
        [schoolId],
      );
      counts[table] = Number(result.rows[0].total);
    }

    const sessionCount = await client.query(
      `SELECT COUNT(*)::bigint AS total
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE u.school_id = $1`,
      [schoolId],
    );

    counts.sessions = Number(sessionCount.rows[0].total);

    const settingsCount = await client.query(
      "SELECT COUNT(*)::bigint AS total FROM settings WHERE key LIKE $1",
      [`s${schoolId}:%`],
    );
    counts.settings = Number(settingsCount.rows[0].total);

    const deletionOrder = [
      "fee_payments",
      "fee_invoice_items",
      "fee_invoices",
      "fee_structures",
      "school_subscriptions",
      "attendance",
      "parent_children",
      "marks",
      "exam_subjects",
      "examinations",
      "enrollments",
      "notes",
      "notices",
      "class_subjects",
      "sections",
      "classes",
      "subjects",
      "academic_years",
      "fee_categories",
      "grading_scale",
      "students",
      "teachers",
    ];

    for (const table of deletionOrder) {
      await client.query(
        `DELETE FROM "${table}" WHERE school_id = $1`,
        [schoolId],
      );
    }

    await client.query(
      `DELETE FROM sessions
       WHERE user_id IN (
         SELECT id FROM users WHERE school_id = $1
       )`,
      [schoolId],
    );

    await client.query(
      "DELETE FROM users WHERE school_id = $1",
      [schoolId],
    );

    await client.query(
      "DELETE FROM settings WHERE key LIKE $1",
      [`s${schoolId}:%`],
    );

    await client.query(
      "DELETE FROM audit_logs WHERE school_id = $1",
      [schoolId],
    );

    await client.query(
      `INSERT INTO audit_logs
        (school_id, user_id, action, entity, entity_id, details)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        ownerSchoolId,
        ownerUserId,
        "School permanently deleted",
        "school",
        String(schoolId),
        JSON.stringify({
          schoolName: target.name,
          schoolCode: target.code,
          deletedRecordCounts: counts,
        }),
      ],
    );

    const deleted = await client.query(
      "DELETE FROM schools WHERE id = $1 RETURNING id",
      [schoolId],
    );

    if (!deleted.rowCount) {
      throw new SchoolDeletionError(
        "School deletion could not be completed.",
      );
    }

    await client.query("COMMIT");

    return { schoolName: target.name, counts };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
