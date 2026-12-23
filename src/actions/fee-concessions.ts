"use server";

import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  academicYears,
  feeCategories,
  feeConcessions,
  feeStructures,
  students,
} from "@/db/schema";
import { requireRole, logAudit } from "@/lib/auth";
import { flashTo } from "@/actions/auth";
import { currentSchoolId } from "@/lib/tenant";
import { feePaymentPool } from "@/lib/fee-payment-pool";
import { getWriteBlockReason, hasFeature } from "@/lib/subscriptions";
import {
  evaluateConcessionApproval,
  parseDiscountValueInput,
  parseMaxDiscountInput,
  validateConcessionDraft,
  type ConcessionDraft,
} from "@/lib/fee-concessions";

async function ensureEnabled(schoolId: number) {
  if (!(await hasFeature(schoolId, "fee_concessions"))) {
    await flashTo("/fees", "Fee concessions are not enabled for this school.", true);
  }
}

function readId(value: FormDataEntryValue | null): number | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : Number.NaN;
}

function parseDraftFromForm(formData: FormData):
  | { ok: true; value: ConcessionDraft }
  | { ok: false; error: string } {
  const discountType = String(formData.get("discountType") ?? "").trim();
  const parsedValue = parseDiscountValueInput(discountType, formData.get("discountValue"));
  if (!parsedValue.ok) return parsedValue;
  const parsedMax = parseMaxDiscountInput(formData.get("maxDiscount"));
  if (!parsedMax.ok) return parsedMax;

  const studentId = readId(formData.get("studentId"));
  const feeCategoryId = readId(formData.get("feeCategoryId"));
  const feeStructureId = readId(formData.get("feeStructureId"));
  const academicYearId = readId(formData.get("academicYearId"));
  for (const value of [studentId, feeCategoryId, feeStructureId, academicYearId]) {
    if (Number.isNaN(value)) return { ok: false, error: "Select valid concession targets." };
  }

  return validateConcessionDraft({
    title: formData.get("title"),
    reason: formData.get("reason"),
    notes: formData.get("notes"),
    discountType,
    discountValue: parsedValue.value,
    maxDiscountPaisa: parsedMax.value,
    effectiveFrom: formData.get("effectiveFrom"),
    effectiveTo: formData.get("effectiveTo"),
    studentId,
    feeCategoryId,
    feeStructureId,
    academicYearId,
  });
}

async function validateTargets(schoolId: number, draft: ConcessionDraft): Promise<string | null> {
  if (draft.studentId != null) {
    const [row] = await db
      .select({ id: students.id })
      .from(students)
      .where(and(eq(students.id, draft.studentId), eq(students.schoolId, schoolId), isNull(students.deletedAt)))
      .limit(1);
    if (!row) return "Selected student was not found in this school.";
  }
  let category: { id: number } | undefined;
  if (draft.feeCategoryId != null) {
    const [row] = await db
      .select({ id: feeCategories.id })
      .from(feeCategories)
      .where(and(eq(feeCategories.id, draft.feeCategoryId), eq(feeCategories.schoolId, schoolId)))
      .limit(1);
    if (!row) return "Selected fee category was not found in this school.";
    category = row;
  }
  if (draft.feeStructureId != null) {
    const [row] = await db
      .select({ id: feeStructures.id, categoryId: feeStructures.categoryId })
      .from(feeStructures)
      .where(and(eq(feeStructures.id, draft.feeStructureId), eq(feeStructures.schoolId, schoolId)))
      .limit(1);
    if (!row) return "Selected fee structure was not found in this school.";
    if (category && row.categoryId !== category.id) {
      return "Selected fee structure does not belong to the selected fee category.";
    }
  }
  if (draft.academicYearId != null) {
    const [row] = await db
      .select({ id: academicYears.id })
      .from(academicYears)
      .where(and(eq(academicYears.id, draft.academicYearId), eq(academicYears.schoolId, schoolId)))
      .limit(1);
    if (!row) return "Selected academic year was not found in this school.";
  }
  return null;
}

function valueLabel(draft: Pick<ConcessionDraft, "discountType" | "discountValue">): string {
  return draft.discountType === "percent"
    ? `${(draft.discountValue / 100).toFixed(2)}%`
    : `NPR ${(draft.discountValue / 100).toFixed(2)}`;
}

export async function createFeeConcession(formData: FormData) {
  const user = await requireRole("admin");
  const schoolId = await currentSchoolId();
  await ensureEnabled(schoolId);
  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) return await flashTo("/fees", blocked, true);

  const parsed = parseDraftFromForm(formData);
  if (!parsed.ok) return await flashTo("/fees", parsed.error, true);
  const draft = parsed.value;
  const targetError = await validateTargets(schoolId, draft);
  if (targetError) return await flashTo("/fees", targetError, true);

  const [row] = await db
    .insert(feeConcessions)
    .values({
      schoolId,
      studentId: draft.studentId,
      feeCategoryId: draft.feeCategoryId,
      feeStructureId: draft.feeStructureId,
      academicYearId: draft.academicYearId,
      title: draft.title,
      reason: draft.reason,
      notes: draft.notes,
      discountType: draft.discountType,
      discountValue: draft.discountValue,
      maxDiscountPaisa: draft.maxDiscountPaisa,
      effectiveFrom: draft.effectiveFrom,
      effectiveTo: draft.effectiveTo,
      status: "pending",
      requestedById: user.id,
    })
    .returning({ id: feeConcessions.id });

  await logAudit(
    user.id,
    "Created fee concession",
    "fee_concession",
    row.id,
    `${draft.title} · ${valueLabel(draft)} · effective ${draft.effectiveFrom}${draft.effectiveTo ? ` to ${draft.effectiveTo}` : ""}`,
  );
  await flashTo("/fees", "Fee concession created. It is pending approval and cannot be applied until approved.");
}

export async function updateFeeConcession(formData: FormData) {
  const user = await requireRole("admin");
  const schoolId = await currentSchoolId();
  await ensureEnabled(schoolId);
  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) return await flashTo("/fees", blocked, true);

  const id = Number(formData.get("id"));
  if (!Number.isSafeInteger(id) || id <= 0) await flashTo("/fees", "Invalid fee concession.", true);

  const [existing] = await db
    .select()
    .from(feeConcessions)
    .where(and(eq(feeConcessions.id, id), eq(feeConcessions.schoolId, schoolId)))
    .limit(1);
  if (!existing) await flashTo("/fees", "Fee concession not found.", true);
  if (existing.status !== "pending") {
    await flashTo("/fees", "Only pending concessions can be edited. Cancel and create a new one instead.", true);
  }

  const parsed = parseDraftFromForm(formData);
  if (!parsed.ok) return await flashTo("/fees", parsed.error, true);
  const draft = parsed.value;
  const targetError = await validateTargets(schoolId, draft);
  if (targetError) return await flashTo("/fees", targetError, true);

  await db
    .update(feeConcessions)
    .set({
      studentId: draft.studentId,
      feeCategoryId: draft.feeCategoryId,
      feeStructureId: draft.feeStructureId,
      academicYearId: draft.academicYearId,
      title: draft.title,
      reason: draft.reason,
      notes: draft.notes,
      discountType: draft.discountType,
      discountValue: draft.discountValue,
      maxDiscountPaisa: draft.maxDiscountPaisa,
      effectiveFrom: draft.effectiveFrom,
      effectiveTo: draft.effectiveTo,
      updatedAt: new Date(),
    })
    .where(and(eq(feeConcessions.id, id), eq(feeConcessions.schoolId, schoolId), eq(feeConcessions.status, "pending")));

  await logAudit(
    user.id,
    "Updated fee concession",
    "fee_concession",
    id,
    `${draft.title} · ${valueLabel(draft)}`,
  );
  await flashTo("/fees", "Fee concession updated.");
}

export async function approveFeeConcession(formData: FormData) {
  const user = await requireRole("admin");
  const schoolId = await currentSchoolId();
  await ensureEnabled(schoolId);
  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) return await flashTo("/fees", blocked, true);

  const id = Number(formData.get("id"));
  if (!Number.isSafeInteger(id) || id <= 0) await flashTo("/fees", "Invalid fee concession.", true);

  let failure: string | null = null;
  let selfApproved = false;
  const client = await feePaymentPool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<{
      id: number;
      status: string;
      requested_by_id: number | null;
      title: string;
    }>(
      "SELECT id, status, requested_by_id, title FROM fee_concessions WHERE id = $1 AND school_id = $2 FOR UPDATE",
      [id, schoolId],
    );
    const row = result.rows[0];
    if (!row) {
      failure = "Fee concession not found.";
      await client.query("ROLLBACK");
    } else if (row.status !== "pending") {
      failure = "Only pending concessions can be approved.";
      await client.query("ROLLBACK");
    } else {
      const adminCount = await client.query<{ c: number }>(
        "SELECT count(*)::int AS c FROM users WHERE school_id = $1 AND role = 'admin' AND is_active = true",
        [schoolId],
      );
      const activeAdmins = Number(adminCount.rows[0]?.c ?? 0);
      const decision = evaluateConcessionApproval({
        activeAdminCount: activeAdmins,
        requestedById: row.requested_by_id,
        approverId: user.id,
      });
      if (!decision.ok) {
        failure = decision.error;
        await client.query("ROLLBACK");
      } else {
        selfApproved = decision.selfApproved;
        await client.query(
          `UPDATE fee_concessions
              SET status = 'approved', approved_by_id = $1, approved_at = now(), updated_at = now()
            WHERE id = $2 AND school_id = $3`,
          [user.id, id, schoolId],
        );
        await client.query("COMMIT");
      }
    }
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  if (failure) await flashTo("/fees", failure, true);
  await logAudit(
    user.id,
    "Approved fee concession",
    "fee_concession",
    id,
    selfApproved ? "self_approved=true (single active administrator)" : "self_approved=false",
  );
  await flashTo(
    "/fees",
    selfApproved
      ? "Fee concession approved (self-approved: this school has one active administrator)."
      : "Fee concession approved.",
  );
}

export async function rejectFeeConcession(formData: FormData) {
  const user = await requireRole("admin");
  const schoolId = await currentSchoolId();
  await ensureEnabled(schoolId);
  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) return await flashTo("/fees", blocked, true);

  const id = Number(formData.get("id"));
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300);
  if (!Number.isSafeInteger(id) || id <= 0) await flashTo("/fees", "Invalid fee concession.", true);

  const [existing] = await db
    .select({ id: feeConcessions.id, status: feeConcessions.status })
    .from(feeConcessions)
    .where(and(eq(feeConcessions.id, id), eq(feeConcessions.schoolId, schoolId)))
    .limit(1);
  if (!existing) await flashTo("/fees", "Fee concession not found.", true);
  if (existing.status !== "pending") await flashTo("/fees", "Only pending concessions can be rejected.", true);

  await db
    .update(feeConcessions)
    .set({
      status: "rejected",
      cancelledById: user.id,
      cancelledAt: new Date(),
      cancelReason: reason || "Rejected",
      updatedAt: new Date(),
    })
    .where(and(eq(feeConcessions.id, id), eq(feeConcessions.schoolId, schoolId), eq(feeConcessions.status, "pending")));

  await logAudit(user.id, "Rejected fee concession", "fee_concession", id, reason || "Rejected");
  await flashTo("/fees", "Fee concession rejected.");
}

export async function cancelFeeConcession(formData: FormData) {
  const user = await requireRole("admin");
  const schoolId = await currentSchoolId();
  await ensureEnabled(schoolId);
  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) return await flashTo("/fees", blocked, true);

  const id = Number(formData.get("id"));
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300);
  if (!Number.isSafeInteger(id) || id <= 0) await flashTo("/fees", "Invalid fee concession.", true);
  if (reason.length < 3) await flashTo("/fees", "Enter a short reason for cancelling this concession.", true);

  const [existing] = await db
    .select({ id: feeConcessions.id, status: feeConcessions.status, title: feeConcessions.title })
    .from(feeConcessions)
    .where(and(eq(feeConcessions.id, id), eq(feeConcessions.schoolId, schoolId)))
    .limit(1);
  if (!existing) await flashTo("/fees", "Fee concession not found.", true);
  if (!["pending", "approved"].includes(existing.status)) {
    await flashTo("/fees", "This concession is already closed.", true);
  }

  await db
    .update(feeConcessions)
    .set({
      status: "cancelled",
      cancelledById: user.id,
      cancelledAt: new Date(),
      cancelReason: reason,
      updatedAt: new Date(),
    })
    .where(and(eq(feeConcessions.id, id), eq(feeConcessions.schoolId, schoolId)));

  await logAudit(
    user.id,
    "Cancelled fee concession",
    "fee_concession",
    id,
    `${existing.title} · ${reason} · existing invoices unchanged`,
  );
  await flashTo("/fees", "Fee concession cancelled. Existing invoices are unchanged.");
}
