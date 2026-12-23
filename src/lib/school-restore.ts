import type { Pool, PoolClient } from "pg";
import { getTableColumns } from "drizzle-orm";
import {
  acquireStudentLock,
  assertIncomingStudentLimitInTransaction,
} from "./subscriptions";

/**
 * Transactional school restore.
 *
 * Lock order (shared with student creation): BEGIN, then the single per-school
 * advisory lock `school_students:<schoolId>`, then the plan-limit re-check and
 * all deletes/inserts, then COMMIT. Both paths use the same lock key and only
 * touch one school, so create/restore serialize per tenant and cannot deadlock.
 * Any failure rolls the whole transaction back, leaving existing data intact.
 */
export type RestoreTable = [string, any];
export type PreparedTable = [string, any, Record<string, unknown>[]];
export type RestoreSettingRow = { key: string; value: string | null };

export type RunSchoolRestoreParams = {
  pool: Pool;
  schoolId: number;
  incomingStudentCount: number;
  tenantTables: RestoreTable[];
  prepared: PreparedTable[];
  settingRows: RestoreSettingRow[];
  sequenceTables: string[];
  platformOwnerUserId: number;
};

export type RunSchoolRestoreResult =
  | { ok: true }
  | { ok: false; error: string };

function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

async function insertRows(
  client: PoolClient,
  tableName: string,
  table: any,
  rows: Record<string, unknown>[],
): Promise<void> {
  if (rows.length === 0) return;
  const colsMeta = getTableColumns(table) as Record<string, { name: string }>;
  // Group rows by their exact key set so every multi-row INSERT has matching columns.
  const groups = new Map<string, { props: string[]; rows: Record<string, unknown>[] }>();
  for (const row of rows) {
    const props = Object.keys(row).sort();
    const key = props.join("\u0000");
    const existing = groups.get(key);
    if (existing) existing.rows.push(row);
    else groups.set(key, { props, rows: [row] });
  }
  for (const { props, rows: groupRows } of groups.values()) {
    if (props.length === 0) continue;
    const colNames = props.map((prop) => {
      const col = colsMeta[prop];
      if (!col) throw new Error(`Unknown column "${prop}" in ${tableName}.`);
      return col.name;
    });
    for (let start = 0; start < groupRows.length; start += 500) {
      const slice = groupRows.slice(start, start + 500);
      const values: unknown[] = [];
      const tuples: string[] = [];
      for (const row of slice) {
        const placeholders = props.map((prop) => {
          values.push(row[prop] ?? null);
          return `$${values.length}`;
        });
        tuples.push(`(${placeholders.join(",")})`);
      }
      await client.query(
        `INSERT INTO ${quoteIdent(tableName)} (${colNames.map(quoteIdent).join(",")}) VALUES ${tuples.join(",")}`,
        values,
      );
    }
  }
}

export async function runSchoolRestore(params: RunSchoolRestoreParams): Promise<RunSchoolRestoreResult> {
  const {
    pool,
    schoolId,
    incomingStudentCount,
    tenantTables,
    prepared,
    settingRows,
    sequenceTables,
    platformOwnerUserId,
  } = params;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await acquireStudentLock(client, schoolId);

    // Authoritative limit check inside the locked transaction.
    const limitError = await assertIncomingStudentLimitInTransaction(client, schoolId, incomingStudentCount);
    if (limitError) {
      await client.query("ROLLBACK");
      return { ok: false, error: limitError };
    }

    await client.query(
      "DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE school_id = $1)",
      [schoolId],
    );

    for (const [name] of [...tenantTables].reverse()) {
      if (name === "users") {
        await client.query("DELETE FROM users WHERE school_id = $1 AND id <> $2", [schoolId, platformOwnerUserId]);
      } else {
        await client.query(`DELETE FROM ${quoteIdent(name)} WHERE school_id = $1`, [schoolId]);
      }
    }

    for (const [name, table, rows] of prepared) {
      await insertRows(client, name, table, rows);
    }

    if (schoolId === 1) {
      await client.query("DELETE FROM settings WHERE key NOT LIKE 's%:%'");
    } else {
      await client.query("DELETE FROM settings WHERE key LIKE $1", [`s${schoolId}:%`]);
    }
    for (const row of settingRows) {
      await client.query(
        "INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
        [row.key, row.value],
      );
    }

    for (const tableName of sequenceTables) {
      await client.query(
        `SELECT setval(pg_get_serial_sequence('"${tableName}"', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM "${tableName}"`,
      );
    }

    await client.query("COMMIT");
    return { ok: true };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Restore failed", error);
    return {
      ok: false,
      error: "Restore failed and nothing was changed. The backup may not match this school.",
    };
  } finally {
    client.release();
  }
}
