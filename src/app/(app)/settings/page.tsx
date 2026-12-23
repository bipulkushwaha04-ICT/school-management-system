
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { settings as settingsTable, gradingScale, schools } from "@/db/schema";
import { requireRole, logAudit } from "@/lib/auth";
import { flashTo } from "@/actions/auth";
import { DEFAULT_SCALE, getSchool, settingKey, validateGradingScale, type ScaleRow } from "@/lib/grading";
import { currentSchoolId } from "@/lib/tenant";
import { PageHead, Icon, Field, Badge } from "@/components/ui";
import { RestoreForm } from "./RestoreForm";
import { LogoManager } from "./LogoManager";
import { getWriteBlockReason } from "@/lib/subscriptions";

export const dynamic = "force-dynamic";

async function upsertSetting(schoolId: number, key: string, value: string) {
  const scopedKey = settingKey(schoolId, key);
  await db
    .insert(settingsTable)
    .values({ key: scopedKey, value })
    .onConflictDoUpdate({ target: settingsTable.key, set: { value } });
}

const MAX_TEXT = 200;

export async function saveSchoolSettings(formData: FormData) {
  "use server";

  const user = await requireRole("admin");
  const schoolId = await currentSchoolId();
  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) return await flashTo("/settings", blocked, true);

  const read = (name: string) => String(formData.get(name) ?? "").trim().slice(0, MAX_TEXT);
  const name = read("name");
  const email = read("email");
  const minAttendanceRaw = read("minAttendance");
  const minAttendance = minAttendanceRaw === "" ? null : Number(minAttendanceRaw);

  if (!name) {
    await flashTo("/settings", "School name is required.", true);
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    await flashTo("/settings", "Enter a valid school email address.", true);
  }
  if (minAttendance !== null && (!Number.isFinite(minAttendance) || minAttendance < 0 || minAttendance > 100)) {
    await flashTo("/settings", "Minimum attendance must be between 0 and 100.", true);
  }

  const map: [string, string][] = [
    ["school_name", name],
    ["school_name_np", read("nameNp")],
    ["school_address", read("address")],
    ["school_contact", read("contact")],
    ["school_email", email],
    ["school_website", read("website")],
    ["principal_name", read("principal")],
    ["min_attendance", minAttendance === null ? "" : String(minAttendance)],
  ];

  // Saving an emptied field clears it, so stale values never linger.
  for (const [k, v] of map) await upsertSetting(schoolId, k, v);

  // Keep the tenant record (used by the platform console) in step.
  await db
    .update(schools)
    .set({
      name,
      nameNp: read("nameNp") || null,
      address: read("address") || null,
      phone: read("contact") || null,
      contactEmail: email || null,
      principalName: read("principal") || null,
      updatedAt: new Date(),
    })
    .where(eq(schools.id, schoolId));

  await logAudit(user.id, "Updated school settings", "settings");
  await flashTo("/settings", "School settings saved.");
}

export async function saveGradingScale(formData: FormData) {
  "use server";

  const user = await requireRole("admin");
  const schoolId = await currentSchoolId();
  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) return await flashTo("/settings", blocked, true);

  const count = Number(formData.get("rowCount"));
  if (!Number.isInteger(count) || count < 1 || count > 30) {
    await flashTo("/settings", "The grading scale is invalid. Reload the page and try again.", true);
    return;
  }

  type CandidateRow = ScaleRow & { sortOrder: number };
  const rows: CandidateRow[] = [];
  for (let index = 0; index < count; index++) {
    const grade = String(formData.get(`grade_${index}`) ?? "").trim().slice(0, 3);
    const minPct = Number(formData.get(`minPct_${index}`));
    const maxPct = Number(formData.get(`maxPct_${index}`));
    const points10 = Number(formData.get(`points10_${index}`));
    const isFail = formData.get(`isFail_${index}`) === "on";
    rows.push({ grade, minPct, maxPct, points10, isFail, sortOrder: index + 1 });
  }

  const validation = validateGradingScale(rows);
  if (!validation.ok) {
    await flashTo("/settings", validation.error, true);
    return;
  }

  const values = rows.map((row) => ({
    grade: row.grade,
    minPct: row.minPct,
    maxPct: row.maxPct,
    points10: row.points10,
    isFail: row.isFail,
    sortOrder: row.sortOrder,
    schoolId,
  }));

  // Replace the school's scale atomically so the validated rows are exactly
  // what every result, marksheet and legend will read.
  await db.batch([
    db.delete(gradingScale).where(eq(gradingScale.schoolId, schoolId)),
    db.insert(gradingScale).values(values),
  ] as any);

  await logAudit(
    user.id,
    "Updated grading scale",
    "gradingScale",
    undefined,
    `${rows.length} grade bands saved`,
  );

  await flashTo(
    "/settings",
    "Grading scale updated. New results will use the revised rules.",
  );
}

export default async function SettingsPage() {
  await requireRole("admin");
  const schoolId = await currentSchoolId();

  const school = await getSchool(schoolId);
  const savedScale = await db
    .select()
    .from(gradingScale)
    .where(eq(gradingScale.schoolId, schoolId))
    .orderBy(gradingScale.sortOrder);
  // Schools without their own scale see (and can edit) the default one.
  const scale = savedScale.length > 0
    ? savedScale
    : DEFAULT_SCALE.map((r, i) => ({ ...r, id: 0, sortOrder: i + 1 }));

  return (
    <>
      <PageHead
        title="School Settings"
        sub="School profile, logo & branding, grading rules and data safety"
      />

      <LogoManager schoolName={school.name} initialLogoUrl={school.logoUrl} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <div className="card p-5 min-w-0">
          <h3 className="font-bold text-sm text-ink mb-4">
            School information
          </h3>

          <form action={saveSchoolSettings} className="space-y-3.5">
            <Field label="School name (English)">
              <input name="name" defaultValue={school.name} className="inp" />
            </Field>

            <Field label="School name (Nepali)">
              <input
                name="nameNp"
                defaultValue={school.nameNp}
                className="inp font-deva"
              />
            </Field>

            <Field label="Address">
              <input
                name="address"
                defaultValue={school.address}
                className="inp"
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Contact number">
                <input
                  name="contact"
                  defaultValue={school.contact}
                  className="inp"
                />
              </Field>

              <Field label="Email">
                <input
                  name="email"
                  defaultValue={school.email}
                  className="inp"
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Website">
                <input
                  name="website"
                  defaultValue={school.website}
                  className="inp"
                />
              </Field>

              <Field label="Head teacher name">
                <input
                  name="principal"
                  defaultValue={school.principalName}
                  className="inp"
                />
              </Field>
            </div>

            <Field label="Minimum attendance % for promotion">
              <input
                name="minAttendance"
                type="number"
                min="50"
                max="100"
                defaultValue={school.minAttendance}
                className="inp"
              />
            </Field>

            <button className="btn-primary">
              <Icon name="check" className="w-4 h-4" />
              Save settings
            </button>
          </form>
        </div>

        <div className="space-y-3.5 min-w-0">
          <div className="card overflow-hidden">
            <div className="px-5 pt-4 pb-3">
              <h3 className="font-bold text-sm text-ink">
                Nepal government grading scale
              </h3>

              <p className="text-xs text-muted mt-0.5">
                Edit the bands and save the whole scale. Bands must be contiguous,
                non-overlapping and cover 0–100%; the failing band must start at 0%.
              </p>
            </div>

            <form action={saveGradingScale}>
              <input type="hidden" name="rowCount" value={scale.length} />
              <div className="overflow-x-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Grade</th>
                      <th>Min %</th>
                      <th>Max %</th>
                      <th>Points (×10)</th>
                      <th className="text-center">Fail</th>
                    </tr>
                  </thead>

                  <tbody>
                    {scale.map((g, index) => (
                      <tr key={`${g.id}-${g.grade}-${index}`}>
                        <td>
                          <input
                            name={`grade_${index}`}
                            defaultValue={g.grade}
                            maxLength={3}
                            className="inp w-16 text-center font-bold"
                            aria-label={`Grade ${index + 1}`}
                          />
                        </td>
                        <td>
                          <input
                            name={`minPct_${index}`}
                            type="number"
                            min="0"
                            max="100"
                            defaultValue={g.minPct}
                            className="inp w-20 text-center"
                            aria-label={`Minimum percent for ${g.grade}`}
                          />
                        </td>
                        <td>
                          <input
                            name={`maxPct_${index}`}
                            type="number"
                            min="0"
                            max="100"
                            defaultValue={g.maxPct}
                            className="inp w-20 text-center"
                            aria-label={`Maximum percent for ${g.grade}`}
                          />
                        </td>
                        <td>
                          <input
                            name={`points10_${index}`}
                            type="number"
                            step="1"
                            min="0"
                            max="40"
                            defaultValue={g.points10}
                            className="inp w-20 text-center"
                            title="Grade point × 10"
                            aria-label={`Grade points for ${g.grade}`}
                          />
                        </td>
                        <td className="text-center">
                          <input
                            type="checkbox"
                            name={`isFail_${index}`}
                            defaultChecked={g.isFail}
                            className="accent-danger w-4 h-4"
                            aria-label={`${g.grade} is a failing grade`}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3.5">
                <p className="text-[11px] text-muted">
                  Fail bands must have 0 grade points. Existing stored marks are not changed.
                </p>
                <button className="btn-primary" type="submit">
                  <Icon name="check" className="w-4 h-4" /> Save grading scale
                </button>
              </div>
            </form>
          </div>

          <div className="card p-5">
            <h3 className="font-bold text-sm text-ink mb-1">
              Data backup & restore
            </h3>

            <p className="text-xs text-muted mb-3">
              Download a complete JSON backup of every table, or restore from
              a previously downloaded backup. Restoring replaces all current
              data — take a fresh backup first.
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <a href="/api/data?op=backup" className="btn-primary">
                <Icon name="download" className="w-4 h-4" />
                Download backup
              </a>

              <RestoreForm />

              <Badge tone="gray">PostgreSQL · drizzle</Badge>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
