"use server";

import { and, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import { schools, sessions, users } from "@/db/schema";
import { flashTo } from "@/actions/auth";
import { logAudit } from "@/lib/auth";
import {
  PLATFORM_OWNER_USER_ID,
  requirePlatformAdmin,
} from "@/lib/platform-auth";

const text = (value: FormDataEntryValue | null) =>
  String(value ?? "").trim() || null;

async function uniqueCode(code: string, exceptId?: number) {
  const conditions = exceptId
    ? and(eq(schools.code, code), ne(schools.id, exceptId))
    : eq(schools.code, code);

  const rows = await db
    .select({ id: schools.id })
    .from(schools)
    .where(conditions)
    .limit(1);

  return rows.length === 0;
}

async function getSchool(id: number) {
  const [school] = await db
    .select({ id: schools.id, approvalStatus: schools.approvalStatus })
    .from(schools)
    .where(eq(schools.id, id))
    .limit(1);

  return school;
}

async function revokeSchoolSessions(schoolId: number) {
  const schoolUsers = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.schoolId, schoolId));

  if (schoolUsers.length > 0) {
    await db.delete(sessions).where(
      inArray(sessions.userId, schoolUsers.map((u) => u.id)),
    );
  }
}

export async function createSchool(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const name = text(formData.get("name"));
  const code = text(formData.get("code"))?.toUpperCase();

  if (!name || !code) {
    await flashTo("/superadmin/schools", "School name and code are required.", true);
  }

  if (!(await uniqueCode(code!))) {
    await flashTo("/superadmin/schools", "That school code is already in use.", true);
  }

  const [created] = await db
    .insert(schools)
    .values({
      name: name!,
      nameNp: text(formData.get("nameNp")),
      code: code!,
      registrationNo: text(formData.get("registrationNo")),
      address: text(formData.get("address")),
      province: text(formData.get("province")),
      district: text(formData.get("district")),
      municipality: text(formData.get("municipality")),
      wardNo: text(formData.get("wardNo")),
      contactEmail: text(formData.get("contactEmail")),
      phone: text(formData.get("phone")),
      principalName: text(formData.get("principalName")),
      logoUrl: text(formData.get("logoUrl")),
      status: "inactive",
      approvalStatus: "pending",
    })
    .returning({ id: schools.id });

  await logAudit(admin.id, "School created", "school", created.id, name!, created.id);
  await flashTo("/superadmin/schools", "School registered. Approve it and activate it separately.");
}

export async function updateSchool(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const id = Number(formData.get("id"));
  const name = text(formData.get("name"));
  const code = text(formData.get("code"))?.toUpperCase();

  if (!Number.isSafeInteger(id) || id <= 0 || !name || !code) {
    await flashTo("/superadmin/schools", "Valid school ID, name and code are required.", true);
  }

  if (!(await getSchool(id))) {
    await flashTo("/superadmin/schools", "School not found.", true);
  }

  if (!(await uniqueCode(code!, id))) {
    await flashTo("/superadmin/schools", "That school code is already in use.", true);
  }

  await db
    .update(schools)
    .set({
      name: name!,
      nameNp: text(formData.get("nameNp")),
      code: code!,
      registrationNo: text(formData.get("registrationNo")),
      address: text(formData.get("address")),
      province: text(formData.get("province")),
      district: text(formData.get("district")),
      municipality: text(formData.get("municipality")),
      wardNo: text(formData.get("wardNo")),
      contactEmail: text(formData.get("contactEmail")),
      phone: text(formData.get("phone")),
      principalName: text(formData.get("principalName")),
      logoUrl: text(formData.get("logoUrl")),
      updatedAt: new Date(),
    })
    .where(eq(schools.id, id));

  await logAudit(admin.id, "School updated", "school", id, name!, id);
  await flashTo("/superadmin/schools", "School details saved.");
}

export async function setSchoolStatus(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const id = Number(formData.get("id"));
  const status = String(formData.get("status") ?? "");

  if (
    !Number.isSafeInteger(id) ||
    id <= 0 ||
    !["active", "inactive", "suspended"].includes(status)
  ) {
    await flashTo("/superadmin/schools", "Invalid school status.", true);
  }

  const school = await getSchool(id);

  if (!school) {
    await flashTo("/superadmin/schools", "School not found.", true);
  }

  if (status === "active" && school.approvalStatus !== "approved") {
    await flashTo(
      "/superadmin/schools",
      "Only an approved school can be activated. Approve it first.",
      true,
    );
  }

  await db
    .update(schools)
    .set({ status, updatedAt: new Date() })
    .where(eq(schools.id, id));

  if (status !== "active") await revokeSchoolSessions(id);

  await logAudit(
    admin.id,
    `School operational status changed to ${status}`,
    "school",
    id,
    undefined,
    id,
  );

  await flashTo(
    "/superadmin/schools",
    `School operational status changed to ${status}.${status === "active" ? "" : " All school sessions were revoked."}`,
  );
}

export async function setSchoolApproval(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const id = Number(formData.get("id"));
  const approval = String(formData.get("approval") ?? "");

  if (
    !Number.isSafeInteger(id) ||
    id <= 0 ||
    !["pending", "approved", "rejected"].includes(approval)
  ) {
    await flashTo("/superadmin/schools", "Invalid approval decision.", true);
  }

  if (!(await getSchool(id))) {
    await flashTo("/superadmin/schools", "School not found.", true);
  }

  // Deliberately update approval only. Do not change operational status.
  await db
    .update(schools)
    .set({ approvalStatus: approval, updatedAt: new Date() })
    .where(eq(schools.id, id));

  if (approval !== "approved") await revokeSchoolSessions(id);

  await logAudit(
    admin.id,
    `School approval changed to ${approval}`,
    "school",
    id,
    undefined,
    id,
  );

  await flashTo(
    "/superadmin/schools",
    `School approval changed to ${approval}. Operational status was not changed.${approval === "approved" ? "" : " All school sessions were revoked."}`,
  );
}

export async function assignSchoolAdmin(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const schoolId = Number(formData.get("schoolId"));
  const userId = Number(formData.get("userId"));

  if (
    !Number.isSafeInteger(schoolId) ||
    schoolId <= 0 ||
    !Number.isSafeInteger(userId) ||
    userId <= 0
  ) {
    await flashTo("/superadmin/schools", "Select a valid school and administrator.", true);
  }

  const school = await getSchool(schoolId);

  if (!school) {
    await flashTo("/superadmin/schools", "The selected destination school does not exist.", true);
  }

  const [targetUser] = await db
    .select({
      id: users.id,
      email: users.email,
      role: users.role,
      isActive: users.isActive,
      schoolId: users.schoolId,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!targetUser) {
    await flashTo("/superadmin/schools", "User not found.", true);
  }

  if (targetUser.id === PLATFORM_OWNER_USER_ID || targetUser.id === admin.id) {
    await flashTo("/superadmin/schools", "The platform owner account cannot be reassigned.", true);
  }

  if (targetUser.role !== "admin") {
    await flashTo(
      "/superadmin/schools",
      "Only existing administrators can be reassigned. Teachers and students cannot be promoted here.",
      true,
    );
  }

  if (!targetUser.isActive) {
    await flashTo(
      "/superadmin/schools",
      "This administrator account is inactive. Activate it before reassignment.",
      true,
    );
  }

  if (targetUser.schoolId === schoolId) {
    await flashTo("/superadmin/schools", "This administrator is already assigned to this school.", true);
  }

  // Neon HTTP batch: execute the user update and session revocation together.
  const [movedUsers] = await db.batch([
    db
      .update(users)
      .set({ schoolId })
      .where(
        and(
          eq(users.id, userId),
          eq(users.role, "admin"),
          eq(users.isActive, true),
          ne(users.id, PLATFORM_OWNER_USER_ID),
        ),
      )
      .returning({ id: users.id }),

    db.delete(sessions).where(eq(sessions.userId, userId)),
  ]);

  if (!movedUsers.length) {
    await flashTo(
      "/superadmin/schools",
      "Administrator reassignment was not completed. Refresh and try again.",
      true,
    );
  }

  await logAudit(
    admin.id,
    "School administrator reassigned",
    "user",
    userId,
    `Moved administrator ${targetUser.email} from school ${targetUser.schoolId} to school ${schoolId}. Existing sessions revoked.`,
    schoolId,
  );

  await flashTo("/superadmin/schools", "Administrator reassigned successfully. They must sign in again.");
}
