"use server";

import { and, eq, isNull, ne } from "drizzle-orm";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { db } from "@/db";
import { users, sessions, students, schools } from "@/db/schema";
import { createSession, destroySession, getSessionUser, hashPassword, logAudit, verifyPassword } from "@/lib/auth";
import { isPlatformAdminUser } from "@/lib/platform-identity";
import { consumeRateLimit, getClientIp, resetRateLimit } from "@/lib/rate-limit";
import { safeNextPath } from "@/lib/safe-redirect";

const DUMMY_HASH = hashPassword("timing-equaliser-not-a-real-password");

export async function flashTo(path: string, msg?: string, err = false) {
  if (!msg) redirect(path);
  const separator = path.includes("?") ? "&" : "?";
  redirect(`${path}${separator}${err ? "flashErr" : "flash"}=${encodeURIComponent(msg)}`);
}

export async function login(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const fail = (msg: string) =>
    redirect(
      `/login?err=${encodeURIComponent(msg)}&email=${encodeURIComponent(email.slice(0, 254))}`,
    );
  if (!email || !password || password.length > 256) fail("Enter your email and password.");

  const ip = await getClientIp();
  const [ipLimit, emailLimit, rows] = await Promise.all([
    consumeRateLimit(`login:ip:${ip}`, 30, 15 * 60_000),
    consumeRateLimit(`login:email:${email}`, 10, 15 * 60_000),
    db.select().from(users).where(eq(users.email, email)).limit(1),
  ]);
  if (!ipLimit.allowed) {
    await logAudit(null, "Login rate limited", "auth", undefined, `ip=${ip}`);
    fail("Too many sign-in attempts. Please wait a few minutes and try again.");
  }
  if (!emailLimit.allowed) {
    await logAudit(null, "Login rate limited", "auth", undefined, `ip=${ip}`);
    fail("Too many sign-in attempts. Please wait a few minutes and try again.");
  }

  const user = rows[0];
  // Always run the hash check so response time doesn't reveal which emails exist.
  const passwordOk = verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !user.isActive || !passwordOk) {
    await logAudit(null, "Failed login", "auth", undefined, `email=${email.slice(0, 254)} ip=${ip}`);
    fail("Invalid email or password. Please try again.");
  }

  const isPlatformOwner = isPlatformAdminUser({
    id: user.id,
    email: user.email,
    role: user.role,
  });

  // The platform owner must still be able to sign in when their own school is
  // suspended or pending, otherwise a bad school status can lock out the only
  // account able to reactivate it.
  if (!isPlatformOwner) {
    const [[school], activeStudentRows] = await Promise.all([
      db
        .select({ status: schools.status, approvalStatus: schools.approvalStatus })
        .from(schools)
        .where(eq(schools.id, user.schoolId))
        .limit(1),
      user.studentId
        ? db
            .select({ id: students.id })
            .from(students)
            .where(and(eq(students.id, user.studentId), isNull(students.deletedAt)))
            .limit(1)
        : Promise.resolve([]),
    ]);
    if (school?.status !== "active" || school.approvalStatus !== "approved") {
      fail("Your school's account is not active. Please contact the platform administrator.");
    }
    if (user.studentId && activeStudentRows.length === 0) {
      fail("Invalid email or password. Please try again.");
    }
  }
  await Promise.all([
    db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id)),
    createSession(user.id),
    resetRateLimit(`login:email:${email}`).catch(() => undefined),
    logAudit(user.id, "Login", "user", user.id, `${user.name} signed in`, user.schoolId),
  ]);

  const requestedNext = String(formData.get("next") ?? "");
  const safeNext = safeNextPath(requestedNext);

  redirect(safeNext ?? "/dashboard");
}

export async function logout() {
  await destroySession();
  redirect("/");
}

export async function changePassword(formData: FormData) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const back = isPlatformAdminUser(user) ? "/superadmin/profile" : "/profile";
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (next.length < 8 || next.length > 256) {
    await flashTo(back, "New password must be between 8 and 256 characters.", true);
  }

  if (next !== confirm) {
    await flashTo(back, "New passwords do not match.", true);
  }

  if (current === next) {
    await flashTo(back, "Your new password must be different from your current password.", true);
  }

  const rows = await db
    .select()
    .from(users)
    .where(eq(users.id, user.id))
    .limit(1);

  const account = rows[0];

  if (!account || !verifyPassword(current, account.passwordHash)) {
    await flashTo(back, "Current password is incorrect.", true);
  }

  await db
    .update(users)
    .set({ passwordHash: hashPassword(next) })
    .where(eq(users.id, user.id));

  // Preserve this device's session and delete all other sessions.
  const jar = await cookies();
  const currentToken = jar.get("sms_session")?.value;

  if (currentToken) {
    await db
      .delete(sessions)
      .where(
        and(
          eq(sessions.userId, user.id),
          ne(sessions.token, currentToken)
        )
      );
  }

  await logAudit(user.id, "Password changed", "user", user.id);

  await flashTo(
    back,
    "Password updated successfully. Other devices have been signed out."
  );
}

