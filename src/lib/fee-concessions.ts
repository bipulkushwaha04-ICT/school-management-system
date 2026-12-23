import { isValidDateString } from "./date-validation";
import { parseNprToPaisa } from "./money";

/**
 * Pure fee-concession rules (server-side authority).
 *
 * Release 1 policy (approved):
 * - Non-stackable: at most ONE concession applies to an invoice item.
 * - Student-specific concessions take priority over category-based ones.
 * - If multiple equally applicable concessions match, do NOT pick one:
 *   return a clear validation error so the administrator can resolve it.
 * - All amounts are integer paisa; percentages use basis points (10000 = 100%)
 *   and are floored so a discount can never exceed the fee amount.
 */

export type ConcessionDiscountType = "fixed" | "percent";

export type ConcessionRecord = {
  id: number;
  title: string;
  discountType: string;
  discountValue: number;
  maxDiscountPaisa?: number | null;
  effectiveFrom: string;
  effectiveTo?: string | null;
  status: string;
  studentId?: number | null;
  feeCategoryId?: number | null;
  feeStructureId?: number | null;
  academicYearId?: number | null;
};

export type ConcessionTarget = {
  studentId: number;
  feeCategoryId: number;
  feeStructureId: number | null;
  academicYearId: number;
  issueDate: string;
};

export type ConcessionCalculation =
  | {
      ok: true;
      concession: ConcessionRecord | null;
      discountPaisa: number;
      totalPaisa: number;
    }
  | { ok: false; error: string };

export type ConcessionApprovalDecision =
  | { ok: true; selfApproved: boolean }
  | { ok: false; error: string };

/**
 * Approval separation policy:
 * - Two or more active administrators: the requester cannot approve their own concession.
 * - Single active administrator: self-approval is allowed and flagged as audited self-approval.
 */
export function evaluateConcessionApproval(input: {
  activeAdminCount: number;
  requestedById: number | null;
  approverId: number;
}): ConcessionApprovalDecision {
  const isRequester = input.requestedById != null && input.requestedById === input.approverId;
  if (input.activeAdminCount >= 2 && isRequester) {
    return {
      ok: false,
      error: "Another active administrator must approve a concession you created.",
    };
  }
  return { ok: true, selfApproved: isRequester && input.activeAdminCount < 2 };
}

export type ConcessionDraft = {
  title: string;
  reason: string;
  notes: string | null;
  discountType: ConcessionDiscountType;
  discountValue: number;
  maxDiscountPaisa: number | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  studentId: number | null;
  feeCategoryId: number | null;
  feeStructureId: number | null;
  academicYearId: number | null;
};

const MAX_DISCOUNT_PAISA = 1_000_000_000;
const PERCENT_BPS = 10_000;

export function isConcessionEligible(concession: ConcessionRecord, target: ConcessionTarget): boolean {
  if (concession.status !== "approved") return false;
  if (!concession.effectiveFrom || concession.effectiveFrom > target.issueDate) return false;
  if (concession.effectiveTo && target.issueDate > concession.effectiveTo) return false;
  if (concession.academicYearId != null && concession.academicYearId !== target.academicYearId) return false;
  if (concession.feeStructureId != null && concession.feeStructureId !== target.feeStructureId) return false;
  return true;
}

/** Compute discount for a single invoice item amount (integer paisa). */
export function computeDiscountPaisa(concession: ConcessionRecord, subtotalPaisa: number): { ok: true; discountPaisa: number } | { ok: false; error: string } {
  if (!Number.isInteger(subtotalPaisa) || subtotalPaisa < 0) {
    return { ok: false, error: "Invalid fee amount." };
  }
  if (!Number.isInteger(concession.discountValue) || concession.discountValue <= 0) {
    return { ok: false, error: `Concession "${concession.title}" has an invalid value.` };
  }
  let discount = 0;
  if (concession.discountType === "fixed") {
    discount = concession.discountValue;
  } else if (concession.discountType === "percent") {
    if (concession.discountValue > PERCENT_BPS) {
      return { ok: false, error: `Concession "${concession.title}" percentage cannot exceed 100%.` };
    }
    discount = Math.floor((subtotalPaisa * concession.discountValue) / PERCENT_BPS);
  } else {
    return { ok: false, error: `Concession "${concession.title}" has an invalid discount type.` };
  }
  if (concession.maxDiscountPaisa != null) {
    if (!Number.isInteger(concession.maxDiscountPaisa) || concession.maxDiscountPaisa <= 0) {
      return { ok: false, error: `Concession "${concession.title}" has an invalid maximum discount.` };
    }
    discount = Math.min(discount, concession.maxDiscountPaisa);
  }
  discount = Math.max(0, Math.min(discount, subtotalPaisa));
  return { ok: true, discountPaisa: discount };
}

/**
 * Select and compute the single concession for one invoice item.
 * Student-specific matches win over category-based matches.
 */
export function calculateInvoiceConcession(
  concessions: ConcessionRecord[],
  target: ConcessionTarget,
  subtotalPaisa: number,
): ConcessionCalculation {
  const eligible = concessions.filter((c) => isConcessionEligible(c, target));

  const studentMatches = eligible.filter(
    (c) =>
      c.studentId === target.studentId &&
      (c.feeCategoryId == null || c.feeCategoryId === target.feeCategoryId),
  );
  if (studentMatches.length > 1) {
    return {
      ok: false,
      error: `Multiple student-specific concessions apply to this fee: ${studentMatches
        .map((c) => `"${c.title}"`)
        .join(", ")}. Keep only one active/approved concession before issuing the invoice.`,
    };
  }

  let chosen: ConcessionRecord | null = studentMatches[0] ?? null;

  if (!chosen) {
    const categoryMatches = eligible.filter(
      (c) => c.studentId == null && c.feeCategoryId === target.feeCategoryId,
    );
    if (categoryMatches.length > 1) {
      return {
        ok: false,
        error: `Multiple category concessions apply to this fee: ${categoryMatches
          .map((c) => `"${c.title}"`)
          .join(", ")}. Keep only one approved concession before issuing the invoice.`,
      };
    }
    chosen = categoryMatches[0] ?? null;
  }

  if (!chosen) {
    return { ok: true, concession: null, discountPaisa: 0, totalPaisa: subtotalPaisa };
  }

  const computed = computeDiscountPaisa(chosen, subtotalPaisa);
  if (!computed.ok) return computed;
  const totalPaisa = Math.max(0, subtotalPaisa - computed.discountPaisa);
  return {
    ok: true,
    concession: chosen,
    discountPaisa: computed.discountPaisa,
    totalPaisa,
  };
}

function optionalPositiveInt(value: unknown, label: string): { ok: true; value: number | null } | { ok: false; error: string } {
  if (value == null || value === "") return { ok: true, value: null };
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) return { ok: false, error: `Select a valid ${label}.` };
  return { ok: true, value: n };
}

export type DraftValidation =
  | { ok: true; value: ConcessionDraft }
  | { ok: false; error: string };

/** Validate admin-entered concession values before they touch the database. */
export function validateConcessionDraft(input: {
  title: unknown;
  reason: unknown;
  notes?: unknown;
  discountType: unknown;
  discountValue: unknown;
  maxDiscountPaisa?: unknown;
  effectiveFrom: unknown;
  effectiveTo?: unknown;
  studentId?: unknown;
  feeCategoryId?: unknown;
  feeStructureId?: unknown;
  academicYearId?: unknown;
}): DraftValidation {
  const title = String(input.title ?? "").trim();
  if (title.length < 2 || title.length > 120) {
    return { ok: false, error: "Concession title must be between 2 and 120 characters." };
  }
  const reason = String(input.reason ?? "").trim();
  if (reason.length < 3 || reason.length > 300) {
    return { ok: false, error: "Enter a reason between 3 and 300 characters." };
  }
  const notesRaw = String(input.notes ?? "").trim();
  if (notesRaw.length > 1000) {
    return { ok: false, error: "Supporting notes must be 1,000 characters or fewer." };
  }

  const discountType = String(input.discountType ?? "").trim();
  if (discountType !== "fixed" && discountType !== "percent") {
    return { ok: false, error: "Select a valid discount type (fixed amount or percentage)." };
  }
  const discountValue = Number(input.discountValue);
  if (!Number.isInteger(discountValue) || discountValue <= 0) {
    return {
      ok: false,
      error: discountType === "fixed"
        ? "Enter a valid fixed discount amount."
        : "Enter a valid percentage between 0.01 and 100.",
    };
  }
  if (discountType === "percent" && discountValue > PERCENT_BPS) {
    return { ok: false, error: "Percentage discount cannot exceed 100%." };
  }

  let maxDiscountPaisa: number | null = null;
  if (input.maxDiscountPaisa != null && String(input.maxDiscountPaisa).trim() !== "") {
    const cap = Number(input.maxDiscountPaisa);
    if (!Number.isInteger(cap) || cap <= 0 || cap > MAX_DISCOUNT_PAISA) {
      return { ok: false, error: "Maximum discount cap must be a positive NPR amount." };
    }
    maxDiscountPaisa = cap;
  }

  const effectiveFrom = String(input.effectiveFrom ?? "").trim();
  if (!isValidDateString(effectiveFrom)) {
    return { ok: false, error: "Enter a valid effective-from date." };
  }
  const effectiveToRaw = String(input.effectiveTo ?? "").trim();
  let effectiveTo: string | null = null;
  if (effectiveToRaw) {
    if (!isValidDateString(effectiveToRaw)) {
      return { ok: false, error: "Enter a valid effective-to date." };
    }
    if (effectiveToRaw < effectiveFrom) {
      return { ok: false, error: "Effective-to date cannot be before the effective-from date." };
    }
    effectiveTo = effectiveToRaw;
  }

  const student = optionalPositiveInt(input.studentId, "student");
  if (!student.ok) return student;
  const category = optionalPositiveInt(input.feeCategoryId, "fee category");
  if (!category.ok) return category;
  const structure = optionalPositiveInt(input.feeStructureId, "fee structure");
  if (!structure.ok) return structure;
  const year = optionalPositiveInt(input.academicYearId, "academic year");
  if (!year.ok) return year;

  if (student.value == null && category.value == null) {
    return { ok: false, error: "Choose a student and/or a fee category for this concession." };
  }

  return {
    ok: true,
    value: {
      title,
      reason,
      notes: notesRaw || null,
      discountType,
      discountValue,
      maxDiscountPaisa,
      effectiveFrom,
      effectiveTo,
      studentId: student.value,
      feeCategoryId: category.value,
      feeStructureId: structure.value,
      academicYearId: year.value,
    },
  };
}


export type ParsedDiscountValue = { ok: true; value: number } | { ok: false; error: string };

/** Parse the form's discount value: NPR paisa for fixed, basis points for percent. */
export function parseDiscountValueInput(discountType: string, raw: unknown): ParsedDiscountValue {
  if (discountType === "fixed") {
    const parsed = parseNprToPaisa(raw);
    return parsed.ok ? { ok: true, value: parsed.paisa } : { ok: false, error: parsed.error };
  }
  if (discountType === "percent") {
    const text = String(raw ?? "").trim();
    if (!/^\d+(?:\.\d{1,2})?$/.test(text)) {
      return { ok: false, error: "Enter a percentage with up to 2 decimal places." };
    }
    const [whole, fraction = ""] = text.split(".");
    const bps = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
    if (!Number.isSafeInteger(bps) || bps <= 0) {
      return { ok: false, error: "Percentage must be greater than zero." };
    }
    if (bps > PERCENT_BPS) {
      return { ok: false, error: "Percentage discount cannot exceed 100%." };
    }
    return { ok: true, value: bps };
  }
  return { ok: false, error: "Select a valid discount type." };
}

/** Optional maximum discount cap in NPR (converted to paisa). */
export function parseMaxDiscountInput(raw: unknown): ParsedDiscountValue | { ok: true; value: null } {
  if (raw == null || String(raw).trim() === "") return { ok: true, value: null };
  const parsed = parseNprToPaisa(raw);
  return parsed.ok ? { ok: true, value: parsed.paisa } : { ok: false, error: parsed.error };
}
