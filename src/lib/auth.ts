import "server-only";
import { isPlatformAdminUser } from "./platform-identity";
import crypto from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { users, sessions, auditLogs, students, schools } from "@/db/schema";

const COOKIE = "sms_session";
const SESSION_DAYS = 7;

/* ------------------------------ Password hash ----------------------------- */

export { hashPassword, verifyPassword } from "./password";

/* -------------------------------- Sessions -------------------------------- */

export async function createSession(userId: number): Promise<void> {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await db.insert(sessions).values({ token, userId, expiresAt });
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.FORCE_INSECURE_COOKIES !== "1",
    expires: expiresAt,
    path: "/",
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.token, token));
  jar.delete(COOKIE);
}

export async function getSessionUser() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const rows = await db
    .select({
      id: users.id,
      schoolId: users.schoolId,
      name: users.name,
      email: users.email,
      role: users.role,
      studentId: users.studentId,
      teacherId: users.teacherId,
      token: sessions.token,
      expiresAt: sessions.expiresAt,
      schoolStatus: schools.status,
      schoolApprovalStatus: schools.approvalStatus,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .innerJoin(schools, eq(schools.id, users.schoolId))
    .leftJoin(students, and(eq(students.id, users.studentId), eq(students.schoolId, users.schoolId)))
    .where(
      and(
        eq(sessions.token, token),
        eq(users.isActive, true),
        or(isNull(users.studentId), isNull(students.deletedAt)),
      ),
    )
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if (new Date(row.expiresAt).getTime() < Date.now()) {
    await db.delete(sessions).where(eq(sessions.token, row.token));
    return null;
  }
  const isPlatformOwner = isPlatformAdminUser({
    id: row.id,
    email: row.email,
    role: row.role,
  });
  if (!isPlatformOwner && (row.schoolStatus !== "active" || row.schoolApprovalStatus !== "approved")) {
    return null;
  }
  return {
    id: row.id,
    schoolId: row.schoolId,
    name: row.name,
    email: row.email,
    role: row.role,
    studentId: row.studentId,
    teacherId: row.teacherId,
  };
}

/** Must be used in a server component / action. Redirects to / when logged out. */
export async function requireUser() {
  const user = await getSessionUser();

  if (!user) redirect("/login");

  if (isPlatformAdminUser(user)) {
    redirect("/superadmin");
  }

  return user;
}

export async function requireUserOrThrow() {
  const user = await getSessionUser();

  if (!user) {
    throw new Response("Unauthorized", { status: 401 });
  }

  if (isPlatformAdminUser(user)) {
    throw new Response("Forbidden", { status: 403 });
  }

  return user;
}
export async function requireRole(...roles: string[]) {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect("/dashboard");
  return user;
}

/* --------------------------------- Audit ---------------------------------- */

export async function logAudit(
  userId: number | null,
  action: string,
  entity?: string,
  entityId?: string | number,
  details?: string,
  schoolIdOverride?: number,
) {
  try {
    let schoolId = schoolIdOverride ?? 1;

    if (schoolIdOverride === undefined && userId) {
      const [u] = await db
        .select({ schoolId: users.schoolId })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      schoolId = u?.schoolId ?? 1;
    }

    await db.insert(auditLogs).values({
      schoolId,
      userId,
      action,
      entity: entity ?? null,
      entityId:
        entityId !== undefined && entityId !== null
          ? String(entityId)
          : null,
      details: details ?? null,
    });
  } catch (error) {
    console.error("Audit log write failed:", error);
  }
}