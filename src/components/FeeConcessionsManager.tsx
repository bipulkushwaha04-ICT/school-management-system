import {
  approveFeeConcession,
  cancelFeeConcession,
  createFeeConcession,
  rejectFeeConcession,
} from "@/actions/fee-concessions";
import { Badge, ConfirmButton, Empty, Field, FormModal, Icon, ModalCancel } from "@/components/ui";
import { BsDateInput } from "@/components/BsDateInput";

type StudentOpt = { id: number; name: string; admissionNo: string };
type CategoryOpt = { id: number; name: string };
type StructureOpt = { id: number; category: string; className: string; yearName: string; amountPaisa: number; isActive: boolean };
type YearOpt = { id: number; name: string };
type ConcessionRow = {
  id: number;
  title: string;
  reason: string;
  notes: string | null;
  discountType: string;
  discountValue: number;
  maxDiscountPaisa: number | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: string;
  studentId: number | null;
  feeCategoryId: number | null;
  feeStructureId: number | null;
  academicYearId: number | null;
  cancelReason: string | null;
  createdAt: Date;
};

function money(paisa: number) {
  return `Rs. ${(Number(paisa || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function discountLabel(c: Pick<ConcessionRow, "discountType" | "discountValue" | "maxDiscountPaisa">) {
  if (c.discountType === "percent") {
    return `${(c.discountValue / 100).toFixed(2)}%${c.maxDiscountPaisa ? ` (max ${money(c.maxDiscountPaisa)})` : ""}`;
  }
  return money(c.discountValue);
}

function statusTone(status: string) {
  if (status === "approved") return "green";
  if (status === "pending") return "amber";
  if (status === "rejected" || status === "cancelled") return "red";
  return "gray";
}

function ConcessionFields({
  students,
  categories,
  structures,
  years,
  bsEnabled,
}: {
  students: StudentOpt[];
  categories: CategoryOpt[];
  structures: StructureOpt[];
  years: YearOpt[];
  bsEnabled: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Title *" className="sm:col-span-2">
        <input name="title" required minLength={2} maxLength={120} className="inp" placeholder="e.g. Staff child concession" />
      </Field>
      <Field label="Student (optional)">
        <select name="studentId" className="inp" defaultValue="">
          <option value="">Any student (category-based)</option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>{s.name} ({s.admissionNo})</option>
          ))}
        </select>
      </Field>
      <Field label="Fee category (optional)">
        <select name="feeCategoryId" className="inp" defaultValue="">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </Field>
      <Field label="Fee structure (optional)">
        <select name="feeStructureId" className="inp" defaultValue="">
          <option value="">Any structure</option>
          {structures.map((s) => (
            <option key={s.id} value={s.id}>{s.className} · {s.category} · {s.yearName} · {money(s.amountPaisa)}</option>
          ))}
        </select>
      </Field>
      <Field label="Academic year (optional)">
        <select name="academicYearId" className="inp" defaultValue="">
          <option value="">Any year</option>
          {years.map((y) => (
            <option key={y.id} value={y.id}>{y.name}</option>
          ))}
        </select>
      </Field>
      <Field label="Discount type *">
        <select name="discountType" className="inp" defaultValue="fixed">
          <option value="fixed">Fixed amount (NPR)</option>
          <option value="percent">Percentage (%)</option>
        </select>
      </Field>
      <Field label="Discount value *">
        <input name="discountValue" required className="inp" placeholder="e.g. 1000 or 25" inputMode="decimal" />
      </Field>
      <Field label="Maximum discount cap (NPR, optional)">
        <input name="maxDiscount" className="inp" placeholder="Optional cap for percentage" inputMode="decimal" />
      </Field>
      <div className="grid gap-3">
        <span className="lbl">Effective from *</span>
        <BsDateInput name="effectiveFrom" bsEnabled={bsEnabled} required ariaLabel="Effective from" />
      </div>
      <div className="grid gap-3">
        <span className="lbl">Effective to (optional)</span>
        <BsDateInput name="effectiveTo" bsEnabled={bsEnabled} ariaLabel="Effective to" />
      </div>
      <Field label="Reason *" className="sm:col-span-2">
        <input name="reason" required minLength={3} maxLength={300} className="inp" placeholder="Why this concession is approved" />
      </Field>
      <Field label="Supporting notes (optional)" className="sm:col-span-2">
        <textarea name="notes" rows={2} maxLength={1000} className="inp" />
      </Field>
      <p className="text-xs text-muted sm:col-span-2">
        Non-stackable: only one concession applies to an invoice item. Student-specific concessions take priority
        over category-based ones; ambiguous matches block invoice creation. Approved concessions apply only to
        invoices issued after approval and never change existing invoices.
      </p>
    </div>
  );
}

export function FeeConcessionsManager({
  concessions,
  students,
  categories,
  structures,
  years,
  bsEnabled,
}: {
  concessions: ConcessionRow[];
  students: StudentOpt[];
  categories: CategoryOpt[];
  structures: StructureOpt[];
  years: YearOpt[];
  bsEnabled: boolean;
}) {
  const studentName = new Map(students.map((s) => [s.id, s.name]));
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));
  const structureLabel = new Map(structures.map((s) => [s.id, `${s.className} · ${s.category} · ${s.yearName}`]));
  const yearName = new Map(years.map((y) => [y.id, y.name]));

  return (
    <section className="card overflow-hidden mb-5">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5 pb-3">
        <div>
          <h2 className="font-bold">Fee concessions &amp; scholarships</h2>
          <p className="text-xs text-muted">
            Fixed or percentage concessions with approval. Only approved concessions apply to new invoices.
          </p>
        </div>
        <FormModal title="New fee concession" icon="plus" label="New concession" wide>
          <form action={createFeeConcession} className="space-y-4">
            <ConcessionFields students={students} categories={categories} structures={structures} years={years} bsEnabled={bsEnabled} />
            <div className="flex justify-end gap-2">
              <ModalCancel />
              <button className="btn-primary btn-sm" type="submit">
                <Icon name="check" className="w-4 h-4" /> Create concession
              </button>
            </div>
          </form>
        </FormModal>
      </div>

      {concessions.length === 0 ? (
        <Empty icon="file" title="No fee concessions yet" sub="Create a concession; it stays pending until an administrator approves it." />
      ) : (
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Concession</th>
                <th>Applies to</th>
                <th>Discount</th>
                <th>Effective</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {concessions.map((c) => {
                const targets: string[] = [];
                if (c.studentId) targets.push(`Student: ${studentName.get(c.studentId) ?? `#${c.studentId}`}`);
                if (c.feeCategoryId) targets.push(`Category: ${categoryName.get(c.feeCategoryId) ?? `#${c.feeCategoryId}`}`);
                if (c.feeStructureId) targets.push(`Structure: ${structureLabel.get(c.feeStructureId) ?? `#${c.feeStructureId}`}`);
                if (c.academicYearId) targets.push(`Year: ${yearName.get(c.academicYearId) ?? `#${c.academicYearId}`}`);
                return (
                  <tr key={c.id} className={c.status === "cancelled" || c.status === "rejected" ? "opacity-70" : ""}>
                    <td>
                      <div className="font-semibold">{c.title}</div>
                      <div className="text-xs text-muted">{c.reason}</div>
                    </td>
                    <td className="text-xs text-inksoft">{targets.join(" · ") || "—"}</td>
                    <td className="font-bold">{discountLabel(c)}</td>
                    <td className="text-xs text-inksoft">
                      {c.effectiveFrom} → {c.effectiveTo ?? "open"}
                    </td>
                    <td>
                      <Badge tone={statusTone(c.status)}>{c.status}</Badge>
                      {c.cancelReason ? <div className="mt-1 max-w-[160px] text-[10px] text-muted">{c.cancelReason}</div> : null}
                    </td>
                    <td className="text-right whitespace-nowrap">
                      {c.status === "pending" && (
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <form action={approveFeeConcession} className="inline">
                            <input type="hidden" name="id" value={c.id} />
                            <button className="btn-primary btn-sm" type="submit">Approve</button>
                          </form>
                          <ConfirmButton
                            action={rejectFeeConcession}
                            label="Reject"
                            className="btn-ghost btn-sm"
                            icon="x"
                            message={`Reject concession "${c.title}"?`}
                            confirmText="Reject"
                            fields={[{ name: "id", value: String(c.id) }]}
                          />
                        </div>
                      )}
                      {(c.status === "pending" || c.status === "approved") && (
                        <div className="mt-1.5">
                          <FormModal title={`Cancel ${c.title}`} icon="trash" label="Cancel" btnClass="btn-ghost btn-sm">
                            <form action={cancelFeeConcession} className="grid gap-3.5">
                              <input type="hidden" name="id" value={c.id} />
                              <p className="text-xs leading-5 text-muted">
                                Cancelling stops this concession from applying to future invoices. Existing invoices are unchanged.
                              </p>
                              <Field label="Reason for cancelling *">
                                <input name="reason" required minLength={3} maxLength={300} className="inp" />
                              </Field>
                              <div className="flex justify-end gap-2">
                                <ModalCancel />
                                <button className="btn-danger btn-sm" type="submit">Cancel concession</button>
                              </div>
                            </form>
                          </FormModal>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
