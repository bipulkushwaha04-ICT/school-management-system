import Link from "next/link";
import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { schools, users } from "@/db/schema";
import {
  PLATFORM_OWNER_USER_ID,
  requirePlatformAdmin,
} from "@/lib/platform-auth";
import {
  assignSchoolAdmin,
  createSchool,
  createSchoolAdmin,
  resetSchoolAdminPassword,
  setSchoolApproval,
  setSchoolStatus,
  updateSchool,
} from "@/actions/platform-schools";
import { deleteSchool } from "@/actions/delete-school";
import { getPlatformSchoolDeletionPageData } from "@/lib/platform-school-deletion";
import { Badge, Empty, Field, FormModal, Icon, ModalCancel, PageHead } from "@/components/ui";

export const dynamic = "force-dynamic";

function tone(value: string) {
  if (value === "active" || value === "approved") return "green";
  if (value === "suspended" || value === "rejected") return "red";
  if (value === "pending") return "amber";
  return "gray";
}

function SchoolFields({ school }: { school?: typeof schools.$inferSelect }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="School name"><input name="name" required defaultValue={school?.name} className="inp" /></Field>
      <Field label="School code"><input name="code" required defaultValue={school?.code} placeholder="SJJS-002" className="inp" /></Field>
      <Field label="Name in Nepali"><input name="nameNp" defaultValue={school?.nameNp ?? ""} className="inp" /></Field>
      <Field label="Registration number"><input name="registrationNo" defaultValue={school?.registrationNo ?? ""} className="inp" /></Field>
      <Field label="Province"><input name="province" defaultValue={school?.province ?? ""} className="inp" /></Field>
      <Field label="District"><input name="district" defaultValue={school?.district ?? ""} className="inp" /></Field>
      <Field label="Municipality"><input name="municipality" defaultValue={school?.municipality ?? ""} className="inp" /></Field>
      <Field label="Ward number"><input name="wardNo" defaultValue={school?.wardNo ?? ""} className="inp" /></Field>
      <Field label="Address" className="sm:col-span-2"><input name="address" defaultValue={school?.address ?? ""} className="inp" /></Field>
      <Field label="Contact email"><input name="contactEmail" type="email" defaultValue={school?.contactEmail ?? ""} className="inp" /></Field>
      <Field label="Phone"><input name="phone" defaultValue={school?.phone ?? ""} className="inp" /></Field>
      <Field label="Principal name"><input name="principalName" defaultValue={school?.principalName ?? ""} className="inp" /></Field>
      <Field label="Logo URL" className="sm:col-span-2"><input name="logoUrl" defaultValue={school?.logoUrl ?? ""} className="inp" placeholder="/images/emblem.png" /></Field>
    </div>
  );
}

export default async function PlatformSchoolsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = String(sp.q ?? "").trim().toLowerCase();
  const status = String(sp.status ?? "all");

  const platformAdmin = await requirePlatformAdmin();

  const [allSchools, eligibleAdmins, deletionData] = await Promise.all([
    db.select().from(schools).orderBy(desc(schools.createdAt)),
    db.select({ id: users.id, name: users.name, email: users.email, schoolId: users.schoolId })
      .from(users)
      .where(and(eq(users.role, "admin"), eq(users.isActive, true), ne(users.id, PLATFORM_OWNER_USER_ID))),
    getPlatformSchoolDeletionPageData(platformAdmin.id),
  ]);

  const filtered = allSchools.filter((school) => {
    const matchesQuery =
      !q ||
      school.name.toLowerCase().includes(q) ||
      school.code.toLowerCase().includes(q) ||
      (school.district ?? "").toLowerCase().includes(q);
    const matchesStatus = status === "all" || school.status === status;
    return matchesQuery && matchesStatus;
  });

  return (
    <div className="space-y-6">
      <PageHead
        title="Schools"
        sub="Register, approve and manage every tenant on the platform."
      >
        <FormModal title="Register a school" icon="plus" label="Register school">
          <form action={createSchool} className="space-y-4">
            <SchoolFields />
            <div className="flex justify-end gap-2 pt-2">
              <ModalCancel />
              <button className="btn-primary btn-sm" type="submit">Register school</button>
            </div>
          </form>
        </FormModal>
      </PageHead>

      <form className="card grid gap-2.5 p-3.5 sm:grid-cols-[1fr_180px_auto]" method="get">
        <div className="relative">
          <Icon name="search" className="pointer-events-none absolute left-3 top-2.5 w-4 h-4 text-muted" />
          <input name="q" defaultValue={String(sp.q ?? "")} placeholder="Search name, code or district" className="inp pl-9" />
        </div>
        <select name="status" defaultValue={status} className="inp">
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="suspended">Suspended</option>
        </select>
        <button className="btn-ghost btn-sm" type="submit">Filter</button>
      </form>

      <section className="card overflow-hidden">
        {filtered.length === 0 ? (
          <Empty icon="cap" title="No schools found" sub="Register your first tenant or change the filters." />
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl min-w-[980px]">
              <thead>
                <tr>
                  <th>School</th>
                  <th>Code</th>
                  <th>Location</th>
                  <th>Status</th>
                  <th>Approval</th>
                  <th>Registered</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((school) => {
                  const admin = eligibleAdmins.find((u) => u.schoolId === school.id);
                  const nextStatus = school.status === "active" ? "suspended" : "active";
                  const statusLabel =
                    school.status === "active"
                      ? "Suspend"
                      : school.status === "suspended"
                        ? "Reactivate"
                        : "Activate";
                  const deletionCounts = deletionData.countsBySchool[school.id] ?? {};
                  const deletionTotal = Object.values(deletionCounts).reduce(
                    (total, count) => total + count,
                    0,
                  );
                  const canDelete =
                    school.id !== 1 &&
                    school.id !== deletionData.ownerSchoolId &&
                    school.status !== "active";

                  return (
                    <tr key={school.id}>
                      <td>
                        <Link href={`/superadmin/schools/${school.id}`} className="font-semibold text-forest hover:underline">
                          {school.name}
                        </Link>
                        <div className="text-xs text-muted">{school.contactEmail ?? "No contact email"}</div>
                      </td>
                      <td className="font-mono text-xs">{school.code}</td>
                      <td className="text-xs text-inksoft">
                        {[school.municipality, school.district, school.province].filter(Boolean).join(", ") || "—"}
                      </td>
                      <td><Badge tone={tone(school.status)}>{school.status}</Badge></td>
                      <td><Badge tone={tone(school.approvalStatus)}>{school.approvalStatus}</Badge></td>
                      <td className="whitespace-nowrap text-xs text-inksoft">
                        {new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(school.createdAt)}
                      </td>
                      <td>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <form action={setSchoolApproval}>
                            <input type="hidden" name="id" value={school.id} />
                            <input type="hidden" name="approval" value={school.approvalStatus === "approved" ? "pending" : "approved"} />
                            <button className="btn-ghost btn-sm" type="submit">
                              {school.approvalStatus === "approved" ? "Unapprove" : "Approve"}
                            </button>
                          </form>
                          <form action={setSchoolStatus}>
                            <input type="hidden" name="id" value={school.id} />
                            <input type="hidden" name="status" value={nextStatus} />
                            <button className="btn-ghost btn-sm" type="submit">
                              {statusLabel}
                            </button>
                          </form>
                          <FormModal title={`Edit ${school.name}`} icon="edit" label="Edit" wide btnClass="btn-ghost btn-sm">
                            <form action={updateSchool} className="space-y-4">
                              <input type="hidden" name="id" value={school.id} />
                              <SchoolFields school={school} />
                              <div className="flex justify-end gap-2 pt-2">
                                <ModalCancel />
                                <button className="btn-primary btn-sm" type="submit">Save changes</button>
                              </div>
                            </form>
                          </FormModal>
                          <FormModal title={`Create school login · ${school.name}`} icon="users" label="Create login" btnClass="btn-ghost btn-sm">
                            <form action={createSchoolAdmin} className="space-y-4">
                              <input type="hidden" name="schoolId" value={school.id} />
                              <Field label="Administrator name *">
                                <input name="name" required maxLength={120} className="inp" placeholder="e.g. Ram Sharma" />
                              </Field>
                              <Field label="Email / login username *">
                                <input name="email" type="email" required maxLength={254} className="inp" placeholder="admin@school.edu.np" />
                              </Field>
                              <Field label="Password *">
                                <input name="password" type="password" required minLength={8} maxLength={256} autoComplete="new-password" className="inp" />
                              </Field>
                              <Field label="Confirm password *">
                                <input name="confirm" type="password" required minLength={8} maxLength={256} autoComplete="new-password" className="inp" />
                              </Field>
                              <p className="text-xs text-muted">
                                Login uses the email address as the username. Sign in works only after the school is approved and active.
                              </p>
                              <div className="flex justify-end gap-2">
                                <ModalCancel />
                                <button className="btn-primary btn-sm" type="submit">Create login</button>
                              </div>
                            </form>
                          </FormModal>
                          {admin && (
                            <FormModal title={`Reset school login · ${school.name}`} icon="lock" label="Reset password" btnClass="btn-ghost btn-sm">
                              <form action={resetSchoolAdminPassword} className="space-y-4">
                                <input type="hidden" name="schoolId" value={school.id} />
                                <input type="hidden" name="userId" value={admin.id} />
                                <p className="text-xs text-muted">New password for {admin.email}. All active sessions will be revoked.</p>
                                <Field label="New password *">
                                  <input name="password" type="password" required minLength={8} maxLength={256} autoComplete="new-password" className="inp" />
                                </Field>
                                <Field label="Confirm password *">
                                  <input name="confirm" type="password" required minLength={8} maxLength={256} autoComplete="new-password" className="inp" />
                                </Field>
                                <div className="flex justify-end gap-2">
                                  <ModalCancel />
                                  <button className="btn-primary btn-sm" type="submit">Reset password</button>
                                </div>
                              </form>
                            </FormModal>
                          )}
                          <FormModal title={`Assign administrator · ${school.name}`} icon="shield" label={admin ? "Reassign admin" : "Assign admin"} btnClass="btn-ghost btn-sm">
                            <form action={assignSchoolAdmin} className="space-y-4">
                              <input type="hidden" name="schoolId" value={school.id} />
                              <Field label="User">
                                <select name="userId" required className="inp" defaultValue="">
                                  <option value="" disabled>Select a user</option>
                                  {eligibleAdmins.map((user) => (
                                    <option key={user.id} value={user.id}>{user.name} · {user.email}</option>
                                  ))}
                                </select>
                              </Field>
                              <p className="text-xs text-muted">The user becomes a school admin for this tenant. Their active sessions are revoked.</p>
                              <div className="flex justify-end gap-2">
                                <ModalCancel />
                                <button className="btn-primary btn-sm" type="submit">Assign</button>
                              </div>
                            </form>
                          </FormModal>

                          {canDelete && (
                            <FormModal
                              title={`Permanently delete ${school.name}`}
                              icon="trash"
                              label="Delete"
                              btnClass="btn-ghost btn-sm text-red-600"
                              wide
                            >
                              <form action={deleteSchool} className="space-y-4">
                                <input type="hidden" name="id" value={school.id} />

                                <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
                                  <p className="font-semibold">
                                    Permanent and irreversible deletion
                                  </p>
                                  <p className="mt-1">
                                    This removes this school and its associated records.
                                    Global settings, subscription plans, and platform audit
                                    history are preserved.
                                  </p>
                                </div>

                                <div className="rounded-lg border p-3 space-y-2">
                                  <div className="flex items-center justify-between gap-3">
                                    <p className="font-semibold text-sm">Deletion preview</p>
                                    <span className="text-sm font-semibold">
                                      {deletionTotal.toLocaleString()} records
                                    </span>
                                  </div>

                                  {Object.entries(deletionCounts)
                                    .filter(([, count]) => count > 0)
                                    .sort(([a], [b]) => a.localeCompare(b))
                                    .map(([table, count]) => (
                                      <div
                                        key={table}
                                        className="flex justify-between gap-3 border-b last:border-0 py-1 text-sm"
                                      >
                                        <span className="text-muted">
                                          {table.replaceAll("_", " ")}
                                        </span>
                                        <span className="font-medium tabular-nums">
                                          {count.toLocaleString()}
                                        </span>
                                      </div>
                                    ))}

                                  {deletionTotal === 0 && (
                                    <p className="text-sm text-muted">
                                      No associated records were found in the preview.
                                    </p>
                                  )}

                                  <p className="text-xs text-muted pt-2">
                                    These counts are a preview. The server checks the
                                    current records and relationships again before deletion.
                                  </p>
                                </div>

                                <Field label={`Type the exact school name: ${school.name}`}>
                                  <input
                                    name="confirmName"
                                    required
                                    autoComplete="off"
                                    className="inp"
                                    placeholder="Enter the exact school name"
                                  />
                                </Field>

                                <label className="flex items-start gap-2 text-sm">
                                  <input
                                    type="checkbox"
                                    name="confirmDelete"
                                    value="yes"
                                    required
                                    className="mt-1"
                                  />
                                  <span>
                                    I understand that this permanently deletes the school
                                    and its associated records.
                                  </span>
                                </label>

                                <div className="flex justify-end gap-2 pt-2">
                                  <ModalCancel />
                                  <button
                                    className="btn-sm rounded-lg bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700"
                                    type="submit"
                                  >
                                    Permanently delete school
                                  </button>
                                </div>
                              </form>
                            </FormModal>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
