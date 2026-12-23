import { getTableColumns } from "drizzle-orm";
import {
  academicYears,
  attendance,
  auditLogs,
  classSubjects,
  classes,
  enrollments,
  examSubjects,
  examinations,
  feeCategories,
  feeConcessions,
  feeInvoiceConcessions,
  feeInvoiceItems,
  feeInvoices,
  feePayments,
  feeStructures,
  gradingScale,
  marks,
  notes,
  notices,
  parentChildren,
  sections,
  settings,
  students,
  subjects,
  teachers,
  users,
} from "@/db/schema";

export const BACKUP_VERSION = 3;

/**
 * Tenant tables in foreign-key insertion order. Every row is scoped to the
 * signed-in admin's school on both delete and insert. `settings` is exported
 * with the rest but restored separately because only tenant-prefixed keys are
 * touched.
 */
export const BACKUP_TABLES: [string, any][] = [
  ["academic_years", academicYears],
  ["classes", classes],
  ["sections", sections],
  ["subjects", subjects],
  ["students", students],
  ["teachers", teachers],
  ["users", users],
  ["parent_children", parentChildren],
  ["class_subjects", classSubjects],
  ["enrollments", enrollments],
  ["attendance", attendance],
  ["examinations", examinations],
  ["exam_subjects", examSubjects],
  ["marks", marks],
  ["notes", notes],
  ["notices", notices],
  ["grading_scale", gradingScale],
  ["settings", settings],
  ["audit_logs", auditLogs],
  ["fee_categories", feeCategories],
  ["fee_structures", feeStructures],
  ["fee_concessions", feeConcessions],
  ["fee_invoices", feeInvoices],
  ["fee_invoice_items", feeInvoiceItems],
  ["fee_payments", feePayments],
  ["fee_invoice_concessions", feeInvoiceConcessions],
];

export const RESTORE_TENANT_TABLES: [string, any][] = BACKUP_TABLES.filter(([name]) => name !== "settings");

/** Tables introduced in backup v3; v2 backups may omit them. */
export const OPTIONAL_RESTORE_TABLES = new Set(["fee_concessions", "fee_invoice_concessions"]);

export const RESTORE_SEQUENCE_TABLES = [
  ...RESTORE_TENANT_TABLES.map(([name]) => name),
  "sessions",
];

/** Settings keys belonging to one school (see settingKey in lib/grading). */
export function isTenantSettingKey(key: string, schoolId: number): boolean {
  if (schoolId === 1) return !/^s\d+:/.test(key);
  return key.startsWith(`s${schoolId}:`);
}

/**
 * Maps a JSON backup row back onto a table's columns: unknown keys are
 * dropped, timestamps become Dates, and school_id is forced to this tenant.
 */
export function prepareBackupRow(
  table: any,
  raw: unknown,
  schoolId: number,
  name: string,
): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error(`Invalid row in ${name}.`);
  }
  const src = raw as Record<string, unknown>;
  const cols = getTableColumns(table) as Record<string, any>;
  const row: Record<string, unknown> = {};
  for (const [prop, col] of Object.entries(cols)) {
    if (!(prop in src)) continue;
    let value = src[prop];
    if (value != null && col.columnType === "PgTimestamp" && typeof value === "string") {
      const d = new Date(value);
      if (Number.isNaN(d.getTime())) throw new Error(`Invalid date in ${name}.${prop}.`);
      value = d;
    }
    row[prop] = value;
  }
  if ("schoolId" in cols) {
    if (src.schoolId != null && Number(src.schoolId) !== schoolId) {
      throw new Error(`The ${name} data belongs to a different school.`);
    }
    row.schoolId = schoolId;
  }
  return row;
}

/** Lists required restore tables missing from a backup payload (v2/v3 compatible). */
export function findMissingRestoreTables(data: Record<string, unknown>): string[] {
  const missing = RESTORE_TENANT_TABLES
    .map(([name]) => name)
    .filter((name) => !OPTIONAL_RESTORE_TABLES.has(name) && !Array.isArray(data[name]));
  if (!Array.isArray(data.settings)) missing.push("settings");
  return missing;
}
