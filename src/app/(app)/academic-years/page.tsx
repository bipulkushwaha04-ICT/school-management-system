import { eq, and, sql, desc, isNull } from "drizzle-orm";
import { db } from "@/db";
import { academicYears, enrollments, examinations, students } from "@/db/schema";
import { requireRole, logAudit } from "@/lib/auth";
import { currentSchoolId } from "@/lib/tenant";
import { flashTo } from "@/actions/auth";
import { PageHead, Badge, FormModal, ModalCancel, Field, ConfirmButton, Icon, Empty } from "@/components/ui";
import { getWriteBlockReason } from "@/lib/subscriptions";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { BsDateInput } from "@/components/BsDateInput";
import { DualDate } from "@/components/DualDate";
import { isValidDateString } from "@/lib/date-validation";

export const dynamic = "force-dynamic";

function parseYearDates(formData: FormData): { ok: true; startAd: string | null; endAd: string | null } | { ok: false; error: string } {
  const startRaw = String(formData.get("startAd") ?? "").trim();
  const endRaw = String(formData.get("endAd") ?? "").trim();
  const startAd = startRaw || null;
  const endAd = endRaw || null;
  if (startAd && !isValidDateString(startAd)) return { ok: false, error: "Enter a valid academic year start date." };
  if (endAd && !isValidDateString(endAd)) return { ok: false, error: "Enter a valid academic year end date." };
  if ((startAd && !endAd) || (!startAd && endAd)) {
    return { ok: false, error: "Enter both the start and end date, or leave both empty." };
  }
  if (startAd && endAd && startAd > endAd) {
    return { ok: false, error: "The academic year end date cannot be before its start date." };
  }
  return { ok: true, startAd, endAd };
}

export async function addYear(formData: FormData) {
  "use server";
  const user = await requireRole("admin");
  const schoolId = await currentSchoolId();
  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) return await flashTo("/academic-years", blocked, true);
  const name = String(formData.get("name") ?? "").trim();
  if (!name) await flashTo("/academic-years", "Year name is required (e.g. 2083/2084).", true);
  const dates = parseYearDates(formData);
  if (!dates.ok) return await flashTo("/academic-years", dates.error, true);
  const exists = await db.select().from(academicYears).where(and(eq(academicYears.name, name), eq(academicYears.schoolId, schoolId))).limit(1);
  if (exists.length > 0) await flashTo("/academic-years", `${name} already exists.`, true);
  await db.insert(academicYears).values({
    name,
    status: "archived",
    schoolId,
    startAd: dates.startAd,
    endAd: dates.endAd,
  });
  await logAudit(user.id, "Created academic year", "year", undefined, name);
  await flashTo("/academic-years", `${name} created (archived until activated).`);
}

export async function updateYearDates(formData: FormData) {
  "use server";
  const user = await requireRole("admin");
  const schoolId = await currentSchoolId();
  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) return await flashTo("/academic-years", blocked, true);
  const id = Number(formData.get("id"));
  if (!Number.isSafeInteger(id) || id <= 0) await flashTo("/academic-years", "Invalid academic year.", true);
  const [row] = await db.select().from(academicYears).where(and(eq(academicYears.id, id), eq(academicYears.schoolId, schoolId))).limit(1);
  if (!row) await flashTo("/academic-years", "Academic year not found.", true);
  const dates = parseYearDates(formData);
  if (!dates.ok) return await flashTo("/academic-years", dates.error, true);
  await db
    .update(academicYears)
    .set({ startAd: dates.startAd, endAd: dates.endAd })
    .where(and(eq(academicYears.id, id), eq(academicYears.schoolId, schoolId)));
  await logAudit(
    user.id,
    "Updated academic year dates",
    "year",
    id,
    `${row.name}: ${dates.startAd ?? "—"} to ${dates.endAd ?? "—"} (AD)`,
  );
  await flashTo("/academic-years", `${row.name} dates updated.`);
}

export async function setActiveYear(formData: FormData) {
  "use server";
  const user = await requireRole("admin");
  const schoolId = await currentSchoolId();
  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) return await flashTo("/academic-years", blocked, true);
  const id = Number(formData.get("id"));
  if (!Number.isSafeInteger(id) || id <= 0) await flashTo("/academic-years", "Invalid academic year.", true);
  const [row] = await db.select().from(academicYears).where(and(eq(academicYears.id, id), eq(academicYears.schoolId, schoolId))).limit(1);
  if (!row) await flashTo("/academic-years", "Academic year not found.", true);
  await db.update(academicYears).set({ status: "archived" }).where(and(sql`status = 'active'`, eq(academicYears.schoolId, schoolId)));
  await db.update(academicYears).set({ status: "active" }).where(and(eq(academicYears.id, id), eq(academicYears.schoolId, schoolId)));
  await logAudit(user.id, "Set active academic year", "year", id, row?.name);
  await flashTo("/academic-years", `${row?.name} is now the active academic year.`);
}

export async function archiveYear(formData: FormData) {
  "use server";
  const user = await requireRole("admin");
  const schoolId = await currentSchoolId();
  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) return await flashTo("/academic-years", blocked, true);
  const id = Number(formData.get("id"));
  if (!Number.isSafeInteger(id) || id <= 0) await flashTo("/academic-years", "Invalid academic year.", true);
  const [row] = await db.select().from(academicYears).where(and(eq(academicYears.id, id), eq(academicYears.schoolId, schoolId))).limit(1);
  if (!row) await flashTo("/academic-years", "Academic year not found.", true);
  const count = await db.select({ c: sql<number>`count(*)::int` }).from(enrollments).where(and(eq(enrollments.academicYearId, id), eq(enrollments.schoolId, schoolId)));
  if (row.status === "active") {
    await flashTo("/academic-years", "Archive the current active year only after promoting students to the next year.", true);
    return;
  }
  await db.update(academicYears).set({ status: "archived" }).where(and(eq(academicYears.id, id), eq(academicYears.schoolId, schoolId)));
  await logAudit(user.id, "Archived academic year", "year", id, `${row.name} (${count[0].c} enrolments preserved)`);
  await flashTo("/academic-years", `${row.name} archived. All ${count[0].c} records preserved for history.`);
}

export default async function AcademicYearsPage() {
  await requireRole("admin");
  const schoolId = await currentSchoolId();
  const bsEnabled = await isFeatureEnabled("nepal_bs_calendar", schoolId);
  const [yearsList, enrRows, examRows] = await Promise.all([
    db.select().from(academicYears).where(eq(academicYears.schoolId, schoolId)).orderBy(desc(academicYears.id)),
    db
      .select({ yearId: enrollments.academicYearId, status: enrollments.status, studentId: enrollments.studentId })
      .from(enrollments)
      .innerJoin(students, and(eq(students.id, enrollments.studentId), eq(students.schoolId, schoolId), isNull(students.deletedAt)))
      .where(eq(enrollments.schoolId, schoolId)),
    db.select({ yearId: examinations.academicYearId }).from(examinations).where(eq(examinations.schoolId, schoolId)),
  ]);
  const years = yearsList.map((y) => ({
    y,
    students: new Set(
      enrRows
        .filter((e) => e.yearId === y.id && e.status === "active")
        .map((e) => e.studentId),
    ).size,
    exams: examRows.filter((e) => e.yearId === y.id).length,
  }));

  return (
    <>
      <PageHead title="Academic Years" sub="Manage fiscal years — historical data is never deleted">
        <FormModal title="Create academic year" icon="plus" label="New year">
          <form action={addYear} className="space-y-4">
            <Field label="Year (Nepali fiscal) *">
              <input name="name" placeholder="e.g. 2083/2084" required className="inp" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-3">
                <span className="lbl">Start date (optional)</span>
                <BsDateInput name="startAd" bsEnabled={bsEnabled} ariaLabel="Academic year start date" />
              </div>
              <div className="grid gap-3">
                <span className="lbl">End date (optional)</span>
                <BsDateInput name="endAd" bsEnabled={bsEnabled} ariaLabel="Academic year end date" />
              </div>
            </div>
            <p className="text-xs text-muted">The year is created as archived. Activate it when you are ready, and it will replace the current active year.</p>
            <div className="flex justify-end gap-2">
              <ModalCancel />
              <button className="btn-primary"><Icon name="check" className="w-4 h-4" /> Create</button>
            </div>
          </form>
        </FormModal>
      </PageHead>

      <div className="card overflow-hidden">
        {years.length === 0 ? (
          <Empty icon="calendar" title="No academic years yet" sub="Create your first academic year." />
        ) : (
          <div className="overflow-x-auto"><table className="tbl">
            <thead>
              <tr><th>Year</th><th>Period (AD)</th><th>Status</th><th>Active students</th><th>Examinations</th><th>Created</th><th className="text-right">Actions</th></tr>
            </thead>
            <tbody>
              {years.map(({ y, students, exams }) => (
                <tr key={y.id} className={y.status === "active" ? "bg-forest-mist/40" : ""}>
                  <td className="font-bold">{y.name}</td>
                  <td className="text-xs text-inksoft">
                    {y.startAd && y.endAd ? (
                      <DualDate date={y.startAd} bsEnabled={bsEnabled} />
                    ) : null}
                    {y.startAd && y.endAd ? <span className="mx-1">→</span> : null}
                    {y.startAd && y.endAd ? <DualDate date={y.endAd} bsEnabled={bsEnabled} /> : "—"}
                  </td>
                  <td>
                    {y.status === "active" ? <Badge tone="green">Active</Badge> : <Badge tone="gray">Archived</Badge>}
                  </td>
                  <td>{students}</td>
                  <td>{exams}</td>
                  <td className="text-muted text-xs">{new Date(y.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</td>
                  <td className="text-right whitespace-nowrap">
                    <FormModal title={`Academic year dates — ${y.name}`} btnClass="btn-ghost btn-sm" icon="calendar" label="Dates">
                      <form action={updateYearDates} className="grid gap-3.5">
                        <input type="hidden" name="id" value={y.id} />
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="grid gap-3">
                            <span className="lbl">Start date</span>
                            <BsDateInput name="startAd" bsEnabled={bsEnabled} defaultValue={y.startAd} ariaLabel="Start date" />
                          </div>
                          <div className="grid gap-3">
                            <span className="lbl">End date</span>
                            <BsDateInput name="endAd" bsEnabled={bsEnabled} defaultValue={y.endAd} ariaLabel="End date" />
                          </div>
                        </div>
                        <p className="text-xs text-muted">Dates are stored as AD and displayed in BS and AD when the BS calendar feature is enabled.</p>
                        <div className="flex justify-end gap-2">
                          <ModalCancel />
                          <button className="btn-primary btn-sm" type="submit">Save dates</button>
                        </div>
                      </form>
                    </FormModal>
                    {y.status !== "active" && (
                      <>
                        <form action={setActiveYear} className="inline">
                          <input type="hidden" name="id" value={y.id} />
                          <button className="btn-primary btn-sm mr-1"><Icon name="check" className="w-3.5 h-3.5" /> Set active</button>
                        </form>
                      </>
                    )}
                    {y.status !== "active" && students > 0 && (
                      <ConfirmButton action={archiveYear} icon="database" label="Archive" title="Archive" className="btn-ghost btn-sm" message={`Archive ${y.name}? Its ${students} enrolments and all results will remain available as history.`} confirmText="Archive" fields={[{ name: "id", value: String(y.id) }]} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </div>

      <div className="card p-4 mt-3.5 flex items-start gap-3 border-saffron/40 bg-saffron-soft/50">
        <Icon name="shield" className="w-4.5 h-4.5 text-saffron-dark shrink-0 mt-0.5" />
        <p className="text-sm text-inksoft">
          <span className="font-bold">History is protected.</span> Switching or archiving a year never removes enrolments, attendance,
          or results — historical records stay linked to each academic year and remain visible in student academic history and reports.
        </p>
      </div>
    </>
  );
}
