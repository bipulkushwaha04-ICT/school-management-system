import { and, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  academicYears,
  classes,
  enrollments,
  feeCategories,
  feeStructures,
  feeInvoices,
  feeInvoiceItems,
  feeInvoiceConcessions,
  feePayments,
  feeConcessions,
  students,
  parentChildren,
} from "@/db/schema";
import { requireUser, requireRole, logAudit } from "@/lib/auth";
import { flashTo } from "@/actions/auth";
import { PageHead, Badge, Field, Empty, FormModal, ModalCancel, ConfirmButton } from "@/components/ui";
import { redirect } from "next/navigation";
import { feePaymentPool } from "@/lib/fee-payment-pool";
import { randomUUID } from "node:crypto";
import { todayStr } from "@/lib/grading";
import { currentSchoolId } from "@/lib/tenant";
import { MAX_FEE_PAISA, parseNprToPaisa } from "@/lib/money";
import { isValidDateString } from "@/lib/date-validation";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { hasFeature, getWriteBlockReason } from "@/lib/subscriptions";
import { calculateInvoiceConcession, type ConcessionRecord } from "@/lib/fee-concessions";
import { BsDateInput } from "@/components/BsDateInput";
import { DualDate } from "@/components/DualDate";
import { FeeConcessionsManager } from "@/components/FeeConcessionsManager";

export const dynamic = "force-dynamic";

function money(paisa: number) {
  return `Rs. ${(Number(paisa || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function invoiceTone(status: string) {
  if (status === "void") return "red";
  if (status === "paid") return "green";
  if (status === "partial") return "amber";
  return "gray";
}

function invoiceLabel(status: string) {
  if (status === "void") return "Void";
  if (status === "paid") return "Paid";
  if (status === "partial") return "Partial";
  return "Issued";
}

export async function addFeeCategory(formData: FormData) {
  "use server";
  const user = await requireRole("admin");
  const schoolId = await currentSchoolId();
  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) await flashTo("/fees", blocked, true);
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();

  if (!name) await flashTo("/fees", "Enter a fee category name.", true);
  if (name.length > 80) await flashTo("/fees", "Fee category name must be 80 characters or fewer.", true);

  const existing = await db.select().from(feeCategories)
    .where(and(eq(feeCategories.name, name), eq(feeCategories.schoolId, schoolId))).limit(1);

  if (existing.length) await flashTo("/fees", "This fee category already exists.", true);

  await db.insert(feeCategories).values({
    schoolId,
    name,
    description: description || null,
  });

  await logAudit(user.id, "Created fee category", "fee_category", undefined, name);
  await flashTo("/fees", "Fee category created.");
}

export async function addFeeStructure(formData: FormData) {
  "use server";
  const user = await requireRole("admin");
  const schoolId = await currentSchoolId();
  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) await flashTo("/fees", blocked, true);

  const categoryId = Number(formData.get("categoryId"));
  const classId = Number(formData.get("classId"));
  const academicYearId = Number(formData.get("academicYearId"));
  const parsedAmount = parseNprToPaisa(formData.get("amount"));
  const frequency = String(formData.get("frequency") || "one_time");
  const allowedFrequencies = ["one_time", "monthly", "term", "yearly"];

  if (!allowedFrequencies.includes(frequency)) {
    await flashTo("/fees", "Invalid fee frequency.", true);
    return;
  }

  if (
    !Number.isInteger(categoryId) || categoryId <= 0 ||
    !Number.isInteger(classId) || classId <= 0 ||
    !Number.isInteger(academicYearId) || academicYearId <= 0
  ) {
    await flashTo("/fees", "Enter valid fee structure details.", true);
    return;
  }

  if (!parsedAmount.ok) {
    await flashTo("/fees", parsedAmount.error, true);
    return;
  }

  const amountPaisa = parsedAmount.paisa;
  if (amountPaisa > MAX_FEE_PAISA) {
    await flashTo("/fees", "The fee amount is too large.", true);
    return;
  }

  const [category] = await db.select().from(feeCategories)
    .where(and(eq(feeCategories.id, categoryId), eq(feeCategories.isActive, true), eq(feeCategories.schoolId, schoolId))).limit(1);
  const [schoolClass] = await db.select().from(classes)
    .where(and(eq(classes.id, classId), eq(classes.schoolId, schoolId))).limit(1);
  const [year] = await db.select().from(academicYears)
    .where(and(eq(academicYears.id, academicYearId), eq(academicYears.schoolId, schoolId))).limit(1);

  if (!category || !schoolClass || !year) {
    await flashTo("/fees", "Invalid category, class, or academic year.", true);
    return;
  }

  const [existingStructure] = await db
    .select({ id: feeStructures.id })
    .from(feeStructures)
    .where(
      and(
        eq(feeStructures.categoryId, categoryId),
        eq(feeStructures.classId, classId),
        eq(feeStructures.academicYearId, academicYearId),
        eq(feeStructures.frequency, frequency),
        eq(feeStructures.schoolId, schoolId),
      ),
    )
    .limit(1);
  if (existingStructure) {
    await flashTo("/fees", "A fee structure already exists for this category, class, academic year and frequency.", true);
    return;
  }

  await db.insert(feeStructures).values({
    schoolId,
    categoryId,
    classId,
    academicYearId,
    amountPaisa,
    frequency,
  });

  await logAudit(user.id, "Created fee structure", "fee_structure", undefined, `${category.name}: ${money(amountPaisa)}`);
  await flashTo("/fees", "Fee structure created.");
}

export async function setFeeStructureActive(formData: FormData) {
  "use server";
  const user = await requireRole("admin");
  const schoolId = await currentSchoolId();
  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) await flashTo("/fees", blocked, true);
  const id = Number(formData.get("id"));
  const active = String(formData.get("active")) === "true";

  if (!Number.isSafeInteger(id) || id <= 0) {
    await flashTo("/fees", "Invalid fee structure.", true);
    return;
  }

  const [structure] = await db
    .select({ id: feeStructures.id })
    .from(feeStructures)
    .where(and(eq(feeStructures.id, id), eq(feeStructures.schoolId, schoolId)))
    .limit(1);
  if (!structure) {
    await flashTo("/fees", "Fee structure not found.", true);
    return;
  }

  await db
    .update(feeStructures)
    .set({ isActive: active })
    .where(and(eq(feeStructures.id, id), eq(feeStructures.schoolId, schoolId)));

  await logAudit(
    user.id,
    active ? "Restored fee structure" : "Archived fee structure",
    "fee_structure",
    id,
    active ? "Re-activated for new invoices" : "Archived from new invoices",
  );
  await flashTo("/fees", active ? "Fee structure restored." : "Fee structure archived. Existing invoices are unchanged.");
}

export async function setFeeCategoryActive(formData: FormData) {
  "use server";
  const user = await requireRole("admin");
  const schoolId = await currentSchoolId();
  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) await flashTo("/fees", blocked, true);
  const id = Number(formData.get("id"));
  const active = String(formData.get("active")) === "true";

  if (!Number.isSafeInteger(id) || id <= 0) {
    await flashTo("/fees", "Invalid fee category.", true);
    return;
  }

  const [category] = await db
    .select({ id: feeCategories.id, name: feeCategories.name })
    .from(feeCategories)
    .where(and(eq(feeCategories.id, id), eq(feeCategories.schoolId, schoolId)))
    .limit(1);
  if (!category) {
    await flashTo("/fees", "Fee category not found.", true);
    return;
  }

  await db
    .update(feeCategories)
    .set({ isActive: active })
    .where(and(eq(feeCategories.id, id), eq(feeCategories.schoolId, schoolId)));

  // Archiving a category also archives its active structures so no new invoices
  // can be issued from it. Restoring the category leaves structures archived
  // until the administrator explicitly restores each one.
  if (!active) {
    await db
      .update(feeStructures)
      .set({ isActive: false })
      .where(and(eq(feeStructures.categoryId, id), eq(feeStructures.schoolId, schoolId)));
  }

  await logAudit(
    user.id,
    active ? "Restored fee category" : "Archived fee category",
    "fee_category",
    id,
    category.name,
  );
  await flashTo(
    "/fees",
    active
      ? "Fee category restored. Restore its fee structures before creating invoices."
      : "Fee category archived with its fee structures. Historical invoices are preserved.",
  );
}

export async function createFeeInvoice(formData: FormData) {
  "use server";
  const user = await requireRole("admin");
  const schoolId = await currentSchoolId();
  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) await flashTo("/fees", blocked, true);

  const studentId = Number(formData.get("studentId"));
  const structureId = Number(formData.get("structureId"));
  const dueDate = String(formData.get("dueDate") ?? "");

  if (
    !Number.isInteger(studentId) || studentId <= 0 ||
    !Number.isInteger(structureId) || structureId <= 0 ||
    !isValidDateString(dueDate)
  ) {
    await flashTo("/fees", "Enter valid invoice details.", true);
    return;
  }

  const [student] = await db.select().from(students)
    .where(and(eq(students.id, studentId), isNull(students.deletedAt), eq(students.schoolId, schoolId))).limit(1);
  const [structure] = await db.select().from(feeStructures)
    .where(and(eq(feeStructures.id, structureId), eq(feeStructures.isActive, true), eq(feeStructures.schoolId, schoolId))).limit(1);

  if (!student || !structure) {
    await flashTo("/fees", "Student or fee structure not found.", true);
    return;
  }
  if (structure.amountPaisa <= 0 || structure.amountPaisa > MAX_FEE_PAISA) {
    await flashTo("/fees", "The selected fee structure has an invalid amount. Archive it and create a valid structure.", true);
    return;
  }

  const [enrollment] = await db.select().from(enrollments)
    .where(and(
      eq(enrollments.studentId, studentId),
      eq(enrollments.classId, structure.classId),
      eq(enrollments.academicYearId, structure.academicYearId),
      eq(enrollments.status, "active"),
      eq(enrollments.schoolId, schoolId),
    )).limit(1);

  if (!enrollment) {
    await flashTo("/fees", "The student is not actively enrolled in the selected class and academic year.", true);
    return;
  }

  const today = todayStr();
  if (dueDate < today) {
    await flashTo("/fees", "The due date cannot be in the past.", true);
    return;
  }

  // Fee concessions: server-side, non-stackable selection. Only approved and
  // effective concessions apply, and the result is snapshotted on the invoice.
  let appliedConcession: ConcessionRecord | null = null;
  let discountPaisa = 0;
  let totalPaisa = structure.amountPaisa;
  if (await hasFeature(schoolId, "fee_concessions")) {
    const concessionRows = await db
      .select({
        id: feeConcessions.id,
        title: feeConcessions.title,
        discountType: feeConcessions.discountType,
        discountValue: feeConcessions.discountValue,
        maxDiscountPaisa: feeConcessions.maxDiscountPaisa,
        effectiveFrom: feeConcessions.effectiveFrom,
        effectiveTo: feeConcessions.effectiveTo,
        status: feeConcessions.status,
        studentId: feeConcessions.studentId,
        feeCategoryId: feeConcessions.feeCategoryId,
        feeStructureId: feeConcessions.feeStructureId,
        academicYearId: feeConcessions.academicYearId,
      })
      .from(feeConcessions)
      .where(and(eq(feeConcessions.schoolId, schoolId), eq(feeConcessions.status, "approved")));
    const calculation = calculateInvoiceConcession(
      concessionRows as ConcessionRecord[],
      {
        studentId,
        feeCategoryId: structure.categoryId,
        feeStructureId: structure.id,
        academicYearId: structure.academicYearId,
        issueDate: today,
      },
      structure.amountPaisa,
    );
    if (!calculation.ok) return await flashTo("/fees", calculation.error, true);
    appliedConcession = calculation.concession;
    discountPaisa = calculation.discountPaisa;
    totalPaisa = calculation.totalPaisa;
  }

  const invoiceNo = `INV-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;

  let invoiceId: number;

  const client = await feePaymentPool.connect();

  try {
    await client.query("BEGIN");

    const invoiceResult = await client.query<{ id: number }>(
      `INSERT INTO fee_invoices
        (invoice_no, student_id, enrollment_id, academic_year_id,
         issue_date, due_date, subtotal_paisa, discount_paisa,
         total_paisa, status, created_by_id, school_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING id`,
      [
        invoiceNo,
        studentId,
        enrollment.id,
        structure.academicYearId,
        today,
        dueDate,
        structure.amountPaisa,
        discountPaisa,
        totalPaisa,
        "issued",
        user.id,
        schoolId,
      ],
    );

    const invoice = invoiceResult.rows[0];

    if (!invoice) {
      throw new Error("Invoice creation failed.");
    }

    invoiceId = invoice.id;

    await client.query(
      `INSERT INTO fee_invoice_items
        (invoice_id, fee_structure_id, category_id, description,
         amount_paisa, discount_paisa, total_paisa, school_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        invoiceId,
        structure.id,
        structure.categoryId,
        "School fee",
        structure.amountPaisa,
        discountPaisa,
        totalPaisa,
        schoolId,
      ],
    );

    if (appliedConcession && discountPaisa > 0) {
      await client.query(
        `INSERT INTO fee_invoice_concessions
          (invoice_id, fee_concession_id, title, discount_type, discount_value, amount_paisa, school_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          invoiceId,
          appliedConcession.id,
          appliedConcession.title,
          appliedConcession.discountType,
          appliedConcession.discountValue,
          discountPaisa,
          schoolId,
        ],
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  await logAudit(
    user.id,
    "Created fee invoice",
    "fee_invoice",
    invoiceId,
    `${invoiceNo}${discountPaisa > 0 ? ` · concession ${appliedConcession?.title ?? ""}: -${money(discountPaisa)}` : ""}`,
  );
  await flashTo(
    "/fees",
    discountPaisa > 0
      ? `Invoice ${invoiceNo} created with concession "${appliedConcession?.title}" (${money(discountPaisa)} off).`
      : `Invoice ${invoiceNo} created.`,
  );
}

export async function collectFeePayment(formData: FormData) {
  "use server";
  const user = await requireRole("admin");
  const schoolId = await currentSchoolId();
  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) await flashTo("/fees", blocked, true);

  const invoiceId = Number(formData.get("invoiceId"));
  const parsedAmount = parseNprToPaisa(formData.get("amount"));
  const paymentMethod = String(formData.get("paymentMethod") || "cash");
  const transactionRef = String(formData.get("transactionRef") ?? "").trim();

  if (
    !Number.isInteger(invoiceId) || invoiceId <= 0 ||
    !["cash", "bank", "online", "cheque"].includes(paymentMethod)
  ) {
    await flashTo("/fees", "Enter valid payment details.", true);
    return;
  }
  if (!parsedAmount.ok) {
    await flashTo("/fees", parsedAmount.error, true);
    return;
  }

  const amountPaisa = parsedAmount.paisa;

  let receiptNo = "";
  let paymentFailure: string | null = null;
  const client = await feePaymentPool.connect();

  try {
    await client.query("BEGIN");

    const invoiceResult = await client.query<{ id: number; total_paisa: number; status: string }>(
      "SELECT id, total_paisa, status FROM fee_invoices WHERE id = $1 AND school_id = $2 FOR UPDATE",
      [invoiceId, schoolId],
    );
    const invoice = invoiceResult.rows[0];

    if (!invoice) {
      paymentFailure = "Invoice not found.";
      await client.query("ROLLBACK");
    } else if (invoice.status === "void") {
      paymentFailure = "This invoice has been voided and cannot accept payments.";
      await client.query("ROLLBACK");
    } else {
      const paidResult = await client.query<{ total: string | number }>(
        "SELECT COALESCE(SUM(amount_paisa), 0)::bigint AS total FROM fee_payments WHERE invoice_id = $1 AND school_id = $2 AND status = 'completed'",
        [invoiceId, schoolId],
      );
      const paid = Number(paidResult.rows[0]?.total ?? 0);
      const balance = Number(invoice.total_paisa) - paid;

      if (balance <= 0) {
        paymentFailure = "This invoice is already fully paid.";
        await client.query("ROLLBACK");
      } else if (amountPaisa > balance) {
        paymentFailure = `Payment exceeds the outstanding balance of ${money(balance)}.`;
        await client.query("ROLLBACK");
      } else {
        receiptNo = `RCT-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;

        await client.query(
          `INSERT INTO fee_payments
            (invoice_id, receipt_no, amount_paisa, payment_method, transaction_ref, received_by_id, school_id, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'completed')`,
          [invoiceId, receiptNo, amountPaisa, paymentMethod, transactionRef || null, user.id, schoolId],
        );

        const newPaid = paid + amountPaisa;
        await client.query(
          "UPDATE fee_invoices SET status = $1 WHERE id = $2 AND school_id = $3",
          [newPaid >= Number(invoice.total_paisa) ? "paid" : "partial", invoiceId, schoolId],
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

  if (paymentFailure) {
    await flashTo("/fees", paymentFailure, true);
    return;
  }

  await logAudit(user.id, "Collected fee payment", "fee_payment", invoiceId, `${receiptNo}: ${money(amountPaisa)}`);
  await flashTo("/fees", `Payment recorded. Receipt: ${receiptNo}`);
}

export async function voidFeeInvoice(formData: FormData) {
  "use server";
  const user = await requireRole("admin");
  const schoolId = await currentSchoolId();
  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) await flashTo("/fees", blocked, true);
  const invoiceId = Number(formData.get("invoiceId"));
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300);

  if (!Number.isSafeInteger(invoiceId) || invoiceId <= 0) {
    await flashTo("/fees", "Invalid invoice.", true);
    return;
  }
  if (reason.length < 3) {
    await flashTo("/fees", "Enter a short reason for voiding this invoice.", true);
    return;
  }

  let failure: string | null = null;
  let invoiceNo = "";
  const client = await feePaymentPool.connect();
  try {
    await client.query("BEGIN");
    const invoiceResult = await client.query<{ id: number; invoice_no: string; status: string }>(
      "SELECT id, invoice_no, status FROM fee_invoices WHERE id = $1 AND school_id = $2 FOR UPDATE",
      [invoiceId, schoolId],
    );
    const invoice = invoiceResult.rows[0];
    if (!invoice) {
      failure = "Invoice not found.";
      await client.query("ROLLBACK");
    } else if (invoice.status === "void") {
      failure = "This invoice is already voided.";
      await client.query("ROLLBACK");
    } else {
      const paymentsResult = await client.query<{ count: number; total: string | number }>(
        "SELECT count(*)::int AS count, COALESCE(SUM(amount_paisa), 0)::bigint AS total FROM fee_payments WHERE invoice_id = $1 AND school_id = $2 AND status = 'completed'",
        [invoiceId, schoolId],
      );
      if (Number(paymentsResult.rows[0]?.count ?? 0) > 0 || Number(paymentsResult.rows[0]?.total ?? 0) > 0) {
        failure = "Reverse the recorded payment(s) before voiding this invoice.";
        await client.query("ROLLBACK");
      } else {
        await client.query(
          "UPDATE fee_invoices SET status = 'void', voided_at = now(), voided_by_id = $1, void_reason = $2 WHERE id = $3 AND school_id = $4",
          [user.id, reason, invoiceId, schoolId],
        );
        await client.query("COMMIT");
        invoiceNo = invoice.invoice_no;
      }
    }
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  if (failure) {
    await flashTo("/fees", failure, true);
    return;
  }

  await logAudit(user.id, "Voided fee invoice", "fee_invoice", invoiceId, `${invoiceNo}: ${reason}`);
  await flashTo("/fees", `Invoice ${invoiceNo} voided. Its history is preserved.`);
}

export async function reverseFeePayment(formData: FormData) {
  "use server";
  const user = await requireRole("admin");
  const schoolId = await currentSchoolId();
  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) await flashTo("/fees", blocked, true);
  const paymentId = Number(formData.get("paymentId"));
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300);

  if (!Number.isSafeInteger(paymentId) || paymentId <= 0) {
    await flashTo("/fees", "Invalid payment record.", true);
    return;
  }
  if (reason.length < 3) {
    await flashTo("/fees", "Enter a short reason for reversing this payment.", true);
    return;
  }

  let failure: string | null = null;
  let receiptNo = "";
  const client = await feePaymentPool.connect();
  try {
    await client.query("BEGIN");
    const paymentResult = await client.query<{
      id: number;
      invoice_id: number;
      receipt_no: string;
      status: string;
    }>(
      "SELECT id, invoice_id, receipt_no, status FROM fee_payments WHERE id = $1 AND school_id = $2 FOR UPDATE",
      [paymentId, schoolId],
    );
    const payment = paymentResult.rows[0];
    if (!payment) {
      failure = "Payment record not found.";
      await client.query("ROLLBACK");
    } else if (payment.status === "reversed") {
      failure = "This payment was already reversed.";
      await client.query("ROLLBACK");
    } else {
      const invoiceResult = await client.query<{ id: number; total_paisa: number; status: string }>(
        "SELECT id, total_paisa, status FROM fee_invoices WHERE id = $1 AND school_id = $2 FOR UPDATE",
        [payment.invoice_id, schoolId],
      );
      const invoice = invoiceResult.rows[0];
      if (!invoice) {
        failure = "Invoice not found.";
        await client.query("ROLLBACK");
      } else {
        await client.query(
          "UPDATE fee_payments SET status = 'reversed', reversed_at = now(), reversed_by_id = $1, reversal_reason = $2 WHERE id = $3 AND school_id = $4",
          [user.id, reason, paymentId, schoolId],
        );
        const remainingResult = await client.query<{ total: string | number }>(
          "SELECT COALESCE(SUM(amount_paisa), 0)::bigint AS total FROM fee_payments WHERE invoice_id = $1 AND school_id = $2 AND status = 'completed'",
          [payment.invoice_id, schoolId],
        );
        const remaining = Number(remainingResult.rows[0]?.total ?? 0);
        const total = Number(invoice.total_paisa);
        const nextStatus =
          invoice.status === "void"
            ? "void"
            : remaining >= total
              ? "paid"
              : remaining > 0
                ? "partial"
                : "issued";
        await client.query(
          "UPDATE fee_invoices SET status = $1 WHERE id = $2 AND school_id = $3",
          [nextStatus, payment.invoice_id, schoolId],
        );
        await client.query("COMMIT");
        receiptNo = payment.receipt_no;
      }
    }
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  if (failure) {
    await flashTo("/fees", failure, true);
    return;
  }

  await logAudit(user.id, "Reversed fee payment", "fee_payment", paymentId, `${receiptNo}: ${reason}`);
  await flashTo("/fees", `Payment ${receiptNo} reversed. The invoice balance has been updated.`);
}

export default async function FeesPage() {
  const user = await requireUser();
  const schoolId = await currentSchoolId();
  const bsEnabled = await isFeatureEnabled("nepal_bs_calendar", schoolId);
  const concessionsEnabled = await hasFeature(schoolId, "fee_concessions");

  const [categories, structures, years, schoolClasses] = await Promise.all([
    db.select().from(feeCategories).where(eq(feeCategories.schoolId, schoolId)).orderBy(feeCategories.name),
    db.select({
      id: feeStructures.id,
      amountPaisa: feeStructures.amountPaisa,
      frequency: feeStructures.frequency,
      isActive: feeStructures.isActive,
      category: feeCategories.name,
      className: classes.name,
      yearName: academicYears.name,
    })
      .from(feeStructures)
      .innerJoin(feeCategories, and(eq(feeCategories.id, feeStructures.categoryId), eq(feeCategories.schoolId, schoolId)))
      .innerJoin(classes, and(eq(classes.id, feeStructures.classId), eq(classes.schoolId, schoolId)))
      .innerJoin(academicYears, and(eq(academicYears.id, feeStructures.academicYearId), eq(academicYears.schoolId, schoolId)))
      .where(eq(feeStructures.schoolId, schoolId))
      .orderBy(desc(feeStructures.id)),
    db.select().from(academicYears).where(eq(academicYears.schoolId, schoolId)).orderBy(desc(academicYears.id)),
    db.select().from(classes).where(eq(classes.schoolId, schoolId)).orderBy(classes.sortOrder),
  ]);

  const activeCategories = categories.filter((category) => category.isActive);
  const activeStructures = structures.filter((structure) => structure.isActive);

  let visibleStudentIds: number[] | null = null;

  if (user.role === "admin") {
    // Admin can see every student's invoices below.
  } else if (user.role === "student") {
    if (!user.studentId) redirect("/dashboard");
    visibleStudentIds = [user.studentId];
  } else if (user.role === "parent") {
    const children = await db.select({ studentId: parentChildren.studentId })
      .from(parentChildren)
      .innerJoin(students, and(eq(students.id, parentChildren.studentId), eq(students.schoolId, schoolId), isNull(students.deletedAt)))
      .where(and(eq(parentChildren.userId, user.id), eq(parentChildren.schoolId, schoolId)));
    visibleStudentIds = children.map((child) => child.studentId);
  } else {
    redirect("/fees/class");
  }

  const invoiceQuery = db.select({
    id: feeInvoices.id,
    invoiceNo: feeInvoices.invoiceNo,
    studentId: feeInvoices.studentId,
    studentName: students.name,
    studentDeletedAt: students.deletedAt,
    yearName: academicYears.name,
    issueDate: feeInvoices.issueDate,
    dueDate: feeInvoices.dueDate,
    discountPaisa: feeInvoices.discountPaisa,
    totalPaisa: feeInvoices.totalPaisa,
    status: feeInvoices.status,
    voidReason: feeInvoices.voidReason,
    paidPaisa: sql<number>`coalesce((select sum(${feePayments.amountPaisa}) from ${feePayments} where ${feePayments.invoiceId} = ${feeInvoices.id} and ${feePayments.schoolId} = ${schoolId} and ${feePayments.status} = 'completed'), 0)::bigint`,
  })
    .from(feeInvoices)
    .innerJoin(students, and(eq(students.id, feeInvoices.studentId), eq(students.schoolId, schoolId)))
    .innerJoin(academicYears, and(eq(academicYears.id, feeInvoices.academicYearId), eq(academicYears.schoolId, schoolId)));

  const invoices = user.role === "admin"
    ? await invoiceQuery.where(eq(feeInvoices.schoolId, schoolId)).orderBy(desc(feeInvoices.createdAt))
    : visibleStudentIds && visibleStudentIds.length > 0
      ? await invoiceQuery.where(and(
          eq(feeInvoices.schoolId, schoolId),
          inArray(feeInvoices.studentId, visibleStudentIds),
          isNull(students.deletedAt),
          ne(feeInvoices.status, "void"),
        )).orderBy(desc(feeInvoices.createdAt))
      : [];

  if (user.role !== "admin") {
    const outstanding = invoices.reduce((sum, invoice) =>
      sum + Math.max(0, invoice.totalPaisa - Number(invoice.paidPaisa)), 0);
    const paidTotal = invoices.reduce((sum, invoice) =>
      sum + Number(invoice.paidPaisa), 0);

    return (
      <>
        <PageHead title="My Fees" sub="Your invoices, payments and outstanding balance" />
        <div className="grid sm:grid-cols-3 gap-3 mb-5">
          <div className="card p-4"><p className="text-xs text-muted">Total invoiced</p><p className="text-xl font-bold">{money(invoices.reduce((s, i) => s + i.totalPaisa, 0))}</p></div>
          <div className="card p-4"><p className="text-xs text-muted">Paid</p><p className="text-xl font-bold text-forest">{money(paidTotal)}</p></div>
          <div className="card p-4"><p className="text-xs text-muted">Outstanding</p><p className="text-xl font-bold text-danger">{money(outstanding)}</p></div>
        </div>
        <div className="card overflow-hidden">
          {invoices.length === 0 ? <Empty icon="file" title="No fee invoices yet" sub="Your fee invoices will appear here when issued by the school." /> : (
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>Invoice</th><th>Academic year</th><th>Issue date</th><th>Due date</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead>
                <tbody>{invoices.map((i) => {
                  const balance = Math.max(0, i.totalPaisa - Number(i.paidPaisa));
                  return <tr key={i.id}>
                    <td className="font-bold">{i.invoiceNo}</td><td>{i.yearName}</td><td>{i.issueDate}</td><td>{i.dueDate}</td>
                    <td>{money(i.totalPaisa)}</td><td>{money(Number(i.paidPaisa))}</td><td className="font-bold">{money(balance)}</td>
                    <td><Badge tone={balance === 0 ? "green" : "amber"}>{balance === 0 ? "Paid" : Number(i.paidPaisa) > 0 ? "Partial" : "Due"}</Badge></td>
                  </tr>;
                })}</tbody>
              </table>
            </div>
          )}
        </div>
      </>
    );
  }

  const [allStudents, paymentRows, concessionRows] = await Promise.all([
    db.select({ id: students.id, name: students.name, admissionNo: students.admissionNo }).from(students).where(and(eq(students.schoolId, schoolId), isNull(students.deletedAt))).orderBy(students.name),
    db.select({
      id: feePayments.id,
      receiptNo: feePayments.receiptNo,
      invoiceId: feePayments.invoiceId,
      amountPaisa: feePayments.amountPaisa,
      method: feePayments.paymentMethod,
      paidAt: feePayments.paidAt,
      status: feePayments.status,
      reversalReason: feePayments.reversalReason,
      reversedAt: feePayments.reversedAt,
    }).from(feePayments).where(eq(feePayments.schoolId, schoolId)).orderBy(desc(feePayments.paidAt)).limit(25),
    concessionsEnabled
      ? db.select().from(feeConcessions).where(eq(feeConcessions.schoolId, schoolId)).orderBy(desc(feeConcessions.id))
      : Promise.resolve([]),
  ]);

  const activeInvoices = invoices.filter(
    (invoice) => invoice.status !== "void" && !invoice.studentDeletedAt,
  );
  const totalBilled = activeInvoices.reduce((sum, invoice) => sum + invoice.totalPaisa, 0);
  const totalPaid = activeInvoices.reduce((sum, invoice) => sum + Number(invoice.paidPaisa), 0);
  const totalDue = Math.max(0, totalBilled - totalPaid);

  return (
    <>
      <PageHead title="Fee Management" sub="Manage fee categories, class fee structures, student invoices and payments" />

      <div className="grid sm:grid-cols-3 gap-3 mb-5">
        <div className="card p-4"><p className="text-xs text-muted">Total invoiced (active students)</p><p className="text-xl font-bold">{money(totalBilled)}</p></div>
        <div className="card p-4"><p className="text-xs text-muted">Total collected (active students)</p><p className="text-xl font-bold text-forest">{money(totalPaid)}</p></div>
        <div className="card p-4"><p className="text-xs text-muted">Outstanding (active students)</p><p className="text-xl font-bold text-danger">{money(totalDue)}</p></div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4 mb-5">
        <section className="card p-5">
          <h2 className="font-bold mb-3">Add fee category</h2>
          <form action={addFeeCategory} className="space-y-3">
            <Field label="Category name"><input className="inp" name="name" placeholder="Tuition Fee" maxLength={80} required /></Field>
            <Field label="Description"><input className="inp" name="description" placeholder="Optional description" /></Field>
            <button className="btn-primary">Add category</button>
          </form>
        </section>

        <section className="card p-5">
          <h2 className="font-bold mb-3">Create class fee structure</h2>
          <form action={addFeeStructure} className="space-y-3">
            <Field label="Fee category">
              <select className="inp" name="categoryId" required defaultValue="">
                <option value="" disabled>Select category</option>
                {activeCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Class">
              <select className="inp" name="classId" required defaultValue="">
                <option value="" disabled>Select class</option>
                {schoolClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Academic year">
              <select className="inp" name="academicYearId" required defaultValue="">
                <option value="" disabled>Select year</option>
                {years.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
              </select>
            </Field>
            <Field label="Amount (NPR)">
              <input className="inp" name="amount" type="number" min="0.01" max="10000000" step="0.01" required />
            </Field>
            <Field label="Frequency">
              <select className="inp" name="frequency" defaultValue="one_time">
                <option value="one_time">One time</option>
                <option value="monthly">Monthly</option>
                <option value="term">Per term</option>
                <option value="yearly">Yearly</option>
              </select>
            </Field>
            <button className="btn-primary">Save fee structure</button>
          </form>
        </section>
      </div>

      <section className="card p-5 mb-5">
        <h2 className="font-bold mb-3">Create student invoice</h2>
        <form action={createFeeInvoice} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <Field label="Student">
            <select className="inp" name="studentId" required defaultValue="">
              <option value="" disabled>Select student</option>
              {allStudents.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.admissionNo})</option>)}
            </select>
          </Field>
          <Field label="Fee structure">
            <select className="inp" name="structureId" required defaultValue="">
              <option value="" disabled>Select fee structure</option>
              {activeStructures.map((s) => <option key={s.id} value={s.id}>{s.className} · {s.category} · {s.yearName} · {money(s.amountPaisa)}</option>)}
            </select>
          </Field>
          <div className="grid gap-3">
            <span className="lbl">Due date *</span>
            <BsDateInput name="dueDate" bsEnabled={bsEnabled} required min={todayStr()} ariaLabel="Due date" />
          </div>
          <button className="btn-primary">Create invoice</button>
        </form>
        {concessionsEnabled && (
          <p className="mt-3 text-xs text-muted">
            Approved fee concessions are applied automatically when this invoice is issued. Only one concession applies
            per invoice (student-specific concessions take priority); if multiple concessions match, the invoice is not
            created until you resolve the conflict.
          </p>
        )}
      </section>

      {concessionsEnabled && (
        <FeeConcessionsManager
          concessions={concessionRows}
          students={allStudents}
          categories={activeCategories.map((c) => ({ id: c.id, name: c.name }))}
          structures={structures}
          years={years.map((y) => ({ id: y.id, name: y.name }))}
          bsEnabled={bsEnabled}
        />
      )}

      <section className="card overflow-hidden mb-5">
        <div className="p-5 pb-2"><h2 className="font-bold">Fee categories</h2></div>
        {categories.length === 0 ? <Empty icon="file" title="No fee categories created" /> : (
          <div className="overflow-x-auto"><table className="tbl">
            <thead><tr><th>Category</th><th>Description</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
            <tbody>{categories.map((c) => (
              <tr key={c.id} className={!c.isActive ? "opacity-70" : ""}>
                <td className="font-semibold">{c.name}</td>
                <td className="text-xs text-muted">{c.description ?? "—"}</td>
                <td>{c.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="gray">Archived</Badge>}</td>
                <td className="text-right">
                  {c.isActive ? (
                    <ConfirmButton
                      action={setFeeCategoryActive}
                      icon="database"
                      label="Archive"
                      className="btn-ghost btn-sm"
                      message={`Archive fee category "${c.name}"? Its active fee structures will also be archived; historical invoices are preserved.`}
                      confirmText="Archive"
                      fields={[{ name: "id", value: String(c.id) }, { name: "active", value: "false" }]}
                    />
                  ) : (
                    <form action={setFeeCategoryActive} className="inline">
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="active" value="true" />
                      <button className="btn-ghost btn-sm">Restore</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <section className="card overflow-hidden mb-5">
        <div className="p-5 pb-2"><h2 className="font-bold">Fee structures</h2></div>
        {structures.length === 0 ? <Empty icon="file" title="No fee structures created" /> : (
          <div className="overflow-x-auto"><table className="tbl">
            <thead><tr><th>Category</th><th>Class</th><th>Academic year</th><th>Frequency</th><th>Amount</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
            <tbody>{structures.map((s) => (
              <tr key={s.id} className={!s.isActive ? "opacity-70" : ""}>
                <td className="font-semibold">{s.category}</td>
                <td>{s.className}</td>
                <td>{s.yearName}</td>
                <td>{s.frequency}</td>
                <td className="font-bold">{money(s.amountPaisa)}</td>
                <td>{s.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="gray">Archived</Badge>}</td>
                <td className="text-right">
                  {s.isActive ? (
                    <ConfirmButton
                      action={setFeeStructureActive}
                      icon="database"
                      label="Archive"
                      className="btn-ghost btn-sm"
                      message={`Archive this fee structure (${s.className} · ${s.category} · ${money(s.amountPaisa)})? Existing invoices and payments are preserved.`}
                      confirmText="Archive"
                      fields={[{ name: "id", value: String(s.id) }, { name: "active", value: "false" }]}
                    />
                  ) : (
                    <form action={setFeeStructureActive} className="inline">
                      <input type="hidden" name="id" value={s.id} />
                      <input type="hidden" name="active" value="true" />
                      <button className="btn-ghost btn-sm">Restore</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <section className="card overflow-hidden mb-5">
        <div className="p-5 pb-2"><h2 className="font-bold">Student invoices and payment collection</h2></div>
        {invoices.length === 0 ? <Empty icon="file" title="No invoices created yet" /> : (
          <div className="overflow-x-auto"><table className="tbl">
            <thead><tr><th>Invoice</th><th>Student</th><th>Year</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th><th>Collect payment / Void</th></tr></thead>
            <tbody>{invoices.map((i) => {
              const paid = Number(i.paidPaisa);
              const balance = i.status === "void" ? 0 : Math.max(0, i.totalPaisa - paid);
              return <tr key={i.id} className={i.status === "void" || i.studentDeletedAt ? "opacity-75" : ""}>
                <td className="font-bold">{i.invoiceNo}<div className="text-xs text-muted">Due <DualDate date={i.dueDate} bsEnabled={bsEnabled} /></div></td>
                <td>
                  {i.studentName}
                  {i.studentDeletedAt && <div><Badge tone="gray">Withdrawn</Badge></div>}
                </td>
                <td>{i.yearName}</td>
                <td>
                  {money(i.totalPaisa)}
                  {i.discountPaisa > 0 && <div className="text-[11px] font-semibold text-forest">Concession −{money(i.discountPaisa)}</div>}
                </td>
                <td>{money(paid)}</td>
                <td className="font-bold">{money(balance)}</td>
                <td>
                  <Badge tone={invoiceTone(i.status)}>{invoiceLabel(i.status)}</Badge>
                  {i.status === "void" && i.voidReason && <div className="mt-1 max-w-[160px] text-[10px] text-muted">{i.voidReason}</div>}
                </td>
                <td>
                  {i.status === "void" ? (
                    <span className="text-xs font-semibold text-muted">Voided — history preserved</span>
                  ) : balance > 0 ? (
                    <form action={collectFeePayment} className="flex flex-wrap gap-1.5 min-w-[230px]">
                      <input type="hidden" name="invoiceId" value={i.id} />
                      <input className="inp w-24" name="amount" type="number" min="0.01" max={(balance / 100).toFixed(2)} step="0.01" placeholder="NPR" required />
                      <select className="inp w-24" name="paymentMethod" defaultValue="cash">
                        <option value="cash">Cash</option><option value="bank">Bank</option><option value="online">Online</option><option value="cheque">Cheque</option>
                      </select>
                      <input className="inp w-32" name="transactionRef" placeholder="Ref / cheque no." />
                      <button className="btn-primary btn-sm">Collect</button>
                    </form>
                  ) : <Badge tone="green">Fully paid</Badge>}
                  {i.status !== "void" && paid === 0 && (
                    <div className="mt-1.5">
                      <FormModal title={`Void invoice ${i.invoiceNo}`} btnClass="btn-ghost btn-sm" icon="trash" label="Void">
                        <form action={voidFeeInvoice} className="grid gap-3.5">
                          <input type="hidden" name="invoiceId" value={i.id} />
                          <p className="text-xs leading-5 text-muted">Voiding keeps the invoice, items and audit history, and removes it from active fee totals.</p>
                          <Field label="Reason for voiding *">
                            <input name="reason" required minLength={3} maxLength={300} className="inp" placeholder="e.g. Issued to wrong student" />
                          </Field>
                          <div className="flex justify-end gap-2">
                            <ModalCancel />
                            <button className="btn-danger btn-sm" type="submit">Void invoice</button>
                          </div>
                        </form>
                      </FormModal>
                    </div>
                  )}
                  {i.status !== "void" && paid > 0 && (
                    <div className="mt-1 text-[10px] text-muted">Reverse payments before voiding</div>
                  )}
                </td>
              </tr>;
            })}</tbody>
          </table></div>
        )}
      </section>

      <section className="card overflow-hidden">
        <div className="p-5 pb-2"><h2 className="font-bold">Recent payments</h2></div>
        {paymentRows.length === 0 ? <Empty icon="file" title="No payments received yet" /> : (
          <div className="overflow-x-auto"><table className="tbl">
            <thead><tr><th>Receipt</th><th>Invoice ID</th><th>Amount</th><th>Method</th><th>Date</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
            <tbody>{paymentRows.map((p) => (
              <tr key={p.id} className={p.status === "reversed" ? "opacity-75" : ""}>
                <td className="font-bold">{p.receiptNo}</td>
                <td>{p.invoiceId}</td>
                <td>{money(p.amountPaisa)}</td>
                <td>{p.method}</td>
                <td>{new Date(p.paidAt).toLocaleString()}</td>
                <td>
                  {p.status === "reversed" ? <Badge tone="red">Reversed</Badge> : <Badge tone="green">Completed</Badge>}
                  {p.status === "reversed" && p.reversalReason && <div className="mt-1 max-w-[160px] text-[10px] text-muted">{p.reversalReason}</div>}
                </td>
                <td className="text-right whitespace-nowrap">
                  <a href={`/fees/receipts/${p.id}`} className="text-blue-600 hover:underline font-semibold">View / Print</a>
                  {p.status === "completed" && (
                    <div className="mt-1">
                      <FormModal title={`Reverse payment ${p.receiptNo}`} btnClass="btn-ghost btn-sm" icon="refresh" label="Reverse">
                        <form action={reverseFeePayment} className="grid gap-3.5">
                          <input type="hidden" name="paymentId" value={p.id} />
                          <p className="text-xs leading-5 text-muted">The payment record is kept and marked reversed; the invoice balance and status are recalculated. Record a refund separately if money was returned.</p>
                          <Field label="Reason for reversal *">
                            <input name="reason" required minLength={3} maxLength={300} className="inp" placeholder="e.g. Cheque bounced / refunded" />
                          </Field>
                          <div className="flex justify-end gap-2">
                            <ModalCancel />
                            <button className="btn-danger btn-sm" type="submit">Reverse payment</button>
                          </div>
                        </form>
                      </FormModal>
                    </div>
                  )}
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
