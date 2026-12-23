import assert from "node:assert/strict";
import test from "node:test";

process.env.DATABASE_URL ??= "postgresql://test:test@localhost/test";

const {
  calculateInvoiceConcession,
  computeDiscountPaisa,
  validateConcessionDraft,
} = await import("../src/lib/fee-concessions");

const baseConcession = {
  id: 1,
  title: "Merit scholarship",
  discountType: "fixed",
  discountValue: 10_000,
  maxDiscountPaisa: null,
  effectiveFrom: "2026-01-01",
  effectiveTo: null,
  status: "approved",
  studentId: 5,
  feeCategoryId: null,
  feeStructureId: null,
  academicYearId: null,
};

const target = {
  studentId: 5,
  feeCategoryId: 2,
  feeStructureId: 10,
  academicYearId: 3,
  issueDate: "2026-12-22",
};

test("fixed and percentage discounts use integer paisa with floor rounding and caps", () => {
  assert.deepEqual(computeDiscountPaisa({ ...baseConcession, discountType: "fixed", discountValue: 10_000 }, 50_000), {
    ok: true,
    discountPaisa: 10_000,
  });
  assert.deepEqual(computeDiscountPaisa({ ...baseConcession, discountType: "percent", discountValue: 1500 }, 100_000), {
    ok: true,
    discountPaisa: 15_000,
  });
  // 3.33% of 999 paisa = 33.2667 -> floored to 33 (never over-discount).
  assert.deepEqual(computeDiscountPaisa({ ...baseConcession, discountType: "percent", discountValue: 333 }, 999), {
    ok: true,
    discountPaisa: 33,
  });
  // Cap applies to percentage discounts.
  assert.deepEqual(
    computeDiscountPaisa(
      { ...baseConcession, discountType: "percent", discountValue: 5000, maxDiscountPaisa: 10_000 },
      100_000,
    ),
    { ok: true, discountPaisa: 10_000 },
  );
  // Fixed discount never exceeds the fee.
  assert.deepEqual(computeDiscountPaisa({ ...baseConcession, discountValue: 999_999 }, 50_000), {
    ok: true,
    discountPaisa: 50_000,
  });
  // 100% discount is allowed, 100.01% is rejected.
  assert.deepEqual(computeDiscountPaisa({ ...baseConcession, discountType: "percent", discountValue: 10_000 }, 50_000), {
    ok: true,
    discountPaisa: 50_000,
  });
  assert.equal(
    computeDiscountPaisa({ ...baseConcession, discountType: "percent", discountValue: 10_001 }, 50_000).ok,
    false,
  );
  assert.equal(computeDiscountPaisa({ ...baseConcession, discountValue: 0 }, 50_000).ok, false);
});

test("student-specific concession takes priority over category-based concession", () => {
  const categoryConcession = {
    ...baseConcession,
    id: 2,
    title: "Category discount",
    discountType: "percent",
    discountValue: 500,
    studentId: null,
    feeCategoryId: 2,
  };
  const result = calculateInvoiceConcession([categoryConcession, baseConcession], target, 50_000);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.concession?.id, 1);
    assert.equal(result.discountPaisa, 10_000);
    assert.equal(result.totalPaisa, 40_000);
  }
});

test("non-stackable policy: one concession only, and ambiguous matches are rejected", () => {
  const secondStudent = { ...baseConcession, id: 3, title: "Sibling discount" };
  const ambiguousStudent = calculateInvoiceConcession([baseConcession, secondStudent], target, 50_000);
  assert.equal(ambiguousStudent.ok, false);
  if (!ambiguousStudent.ok) assert.match(ambiguousStudent.error, /Multiple student-specific concessions/i);

  const cat1 = { ...baseConcession, id: 4, title: "Category A", studentId: null, feeCategoryId: 2 };
  const cat2 = { ...baseConcession, id: 5, title: "Category B", studentId: null, feeCategoryId: 2 };
  const ambiguousCategory = calculateInvoiceConcession([cat1, cat2], target, 50_000);
  assert.equal(ambiguousCategory.ok, false);
  if (!ambiguousCategory.ok) assert.match(ambiguousCategory.error, /Multiple category concessions/i);

  // No stacking: student + category both match, only student discount is applied.
  const single = calculateInvoiceConcession(
    [{ ...baseConcession, discountValue: 5_000 }, cat1],
    target,
    50_000,
  );
  assert.equal(single.ok, true);
  if (single.ok) {
    assert.equal(single.discountPaisa, 5_000);
    assert.equal(single.totalPaisa, 45_000);
  }
});

test("eligibility respects status, effective dates and optional scopes", () => {
  assert.deepEqual(calculateInvoiceConcession([], target, 50_000), {
    ok: true,
    concession: null,
    discountPaisa: 0,
    totalPaisa: 50_000,
  });
  const pending = calculateInvoiceConcession([{ ...baseConcession, status: "pending" }], target, 50_000);
  assert.equal(pending.ok, true);
  if (pending.ok) assert.equal(pending.discountPaisa, 0);

  const future = calculateInvoiceConcession([{ ...baseConcession, effectiveFrom: "2026-12-23" }], target, 50_000);
  assert.equal(future.ok, true);
  if (future.ok) assert.equal(future.discountPaisa, 0);

  const ended = calculateInvoiceConcession([{ ...baseConcession, effectiveTo: "2026-12-21" }], target, 50_000);
  assert.equal(ended.ok, true);
  if (ended.ok) assert.equal(ended.discountPaisa, 0);

  const onBoundary = calculateInvoiceConcession(
    [{ ...baseConcession, effectiveFrom: "2026-12-22", effectiveTo: "2026-12-22" }],
    target,
    50_000,
  );
  assert.equal(onBoundary.ok, true);
  if (onBoundary.ok) assert.equal(onBoundary.discountPaisa, 10_000);

  const wrongYear = calculateInvoiceConcession([{ ...baseConcession, academicYearId: 99 }], target, 50_000);
  assert.equal(wrongYear.ok, true);
  if (wrongYear.ok) assert.equal(wrongYear.discountPaisa, 0);

  const wrongStructure = calculateInvoiceConcession([{ ...baseConcession, feeStructureId: 99 }], target, 50_000);
  assert.equal(wrongStructure.ok, true);
  if (wrongStructure.ok) assert.equal(wrongStructure.discountPaisa, 0);
});

test("concession draft validation rejects bad input", () => {
  const valid = validateConcessionDraft({
    title: "Staff child concession",
    reason: "Approved by school management",
    discountType: "percent",
    discountValue: 2500,
    maxDiscountPaisa: 500_000,
    effectiveFrom: "2026-04-01",
    effectiveTo: "2027-03-31",
    studentId: 5,
    feeCategoryId: 2,
    feeStructureId: "",
    academicYearId: 3,
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.studentId, 5);
    assert.equal(valid.value.feeCategoryId, 2);
    assert.equal(valid.value.feeStructureId, null);
  }

  const badCases: Record<string, unknown>[] = [
    { title: "x", reason: "Valid reason", discountType: "fixed", discountValue: 100, effectiveFrom: "2026-01-01", studentId: 1 },
    { title: "Valid title", reason: "Valid reason", discountType: "percent", discountValue: 10001, effectiveFrom: "2026-01-01", studentId: 1 },
    { title: "Valid title", reason: "Valid reason", discountType: "fixed", discountValue: 0, effectiveFrom: "2026-01-01", studentId: 1 },
    { title: "Valid title", reason: "Valid reason", discountType: "fixed", discountValue: 100, effectiveFrom: "2026-01-01" },
    { title: "Valid title", reason: "Valid reason", discountType: "fixed", discountValue: 100, effectiveFrom: "2026-02-30", studentId: 1 },
    { title: "Valid title", reason: "Valid reason", discountType: "fixed", discountValue: 100, effectiveFrom: "2026-05-01", effectiveTo: "2026-04-01", studentId: 1 },
    { title: "Valid title", reason: "Valid reason", discountType: "fixed", discountValue: 100, effectiveFrom: "2026-01-01", studentId: -1 },
    { title: "Valid title", reason: "Valid reason", discountType: "other", discountValue: 100, effectiveFrom: "2026-01-01", studentId: 1 },
  ];
  for (const input of badCases) {
    assert.equal(validateConcessionDraft(input as any).ok, false, JSON.stringify(input));
  }
});

test("discount input parsing converts NPR to paisa and percentages to basis points", async () => {
  const { parseDiscountValueInput, parseMaxDiscountInput } = await import("../src/lib/fee-concessions");
  assert.deepEqual(parseDiscountValueInput("fixed", "1500.50"), { ok: true, value: 150050 });
  assert.deepEqual(parseDiscountValueInput("percent", "12.5"), { ok: true, value: 1250 });
  assert.deepEqual(parseDiscountValueInput("percent", "100"), { ok: true, value: 10000 });
  assert.equal(parseDiscountValueInput("percent", "100.01").ok, false);
  assert.equal(parseDiscountValueInput("percent", "12.345").ok, false);
  assert.equal(parseDiscountValueInput("percent", "0").ok, false);
  assert.equal(parseDiscountValueInput("fixed", "-5").ok, false);
  assert.equal(parseDiscountValueInput("other", "10").ok, false);
  assert.deepEqual(parseMaxDiscountInput(""), { ok: true, value: null });
  assert.deepEqual(parseMaxDiscountInput("250"), { ok: true, value: 25000 });
  assert.equal(parseMaxDiscountInput("-1").ok, false);
});

test("discount never exceeds the fee amount or the configured cap", () => {
  const half = computeDiscountPaisa(
    { ...baseConcession, discountType: "percent", discountValue: 5000, maxDiscountPaisa: null },
    1001,
  );
  assert.deepEqual(half, { ok: true, discountPaisa: 500 });

  const capped = computeDiscountPaisa(
    { ...baseConcession, discountType: "percent", discountValue: 10000, maxDiscountPaisa: 300 },
    1000,
  );
  assert.deepEqual(capped, { ok: true, discountPaisa: 300 });

  const tooBigFixed = computeDiscountPaisa(
    { ...baseConcession, discountType: "fixed", discountValue: 5000, maxDiscountPaisa: null },
    1200,
  );
  assert.deepEqual(tooBigFixed, { ok: true, discountPaisa: 1200 });

  assert.equal(computeDiscountPaisa({ ...baseConcession, discountType: "percent", discountValue: 10001 }, 1000).ok, false);
  assert.equal(computeDiscountPaisa({ ...baseConcession, discountValue: 0 }, 1000).ok, false);
});

test("approval separation: two admins require a different approver; single admin self-approval is flagged", async () => {
  const { evaluateConcessionApproval } = await import("../src/lib/fee-concessions");
  const blocked = evaluateConcessionApproval({ activeAdminCount: 2, requestedById: 10, approverId: 10 });
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.match(blocked.error, /Another active administrator/);

  const secondAdmin = evaluateConcessionApproval({ activeAdminCount: 2, requestedById: 10, approverId: 11 });
  assert.deepEqual(secondAdmin, { ok: true, selfApproved: false });

  const soleAdmin = evaluateConcessionApproval({ activeAdminCount: 1, requestedById: 10, approverId: 10 });
  assert.deepEqual(soleAdmin, { ok: true, selfApproved: true });

  const soleAdminOther = evaluateConcessionApproval({ activeAdminCount: 1, requestedById: 99, approverId: 10 });
  assert.deepEqual(soleAdminOther, { ok: true, selfApproved: false });

  const missingRequester = evaluateConcessionApproval({ activeAdminCount: 2, requestedById: null, approverId: 10 });
  assert.deepEqual(missingRequester, { ok: true, selfApproved: false });
});
