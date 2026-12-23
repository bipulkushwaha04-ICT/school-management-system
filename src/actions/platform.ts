"use server";

import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  platformSettings,
  schoolSubscriptions,
  schools,
  sessions,
  subscriptionPlans,
  users,
} from "@/db/schema";
import { flashTo } from "@/actions/auth";
import { logAudit } from "@/lib/auth";
import { requirePlatformAdmin, PLATFORM_OWNER_USER_ID } from "@/lib/platform-auth";
import { hashPassword } from "@/lib/password";

const text = (value: FormDataEntryValue | null) =>
  String(value ?? "").trim() || null;

export async function setUserActive(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const id = Number(formData.get("id"));
  const active = formData.get("active") === "true";
  if (!Number.isSafeInteger(id) || id <= 0 || id === PLATFORM_OWNER_USER_ID) {
    await flashTo("/superadmin/users", "That account cannot be changed here.", true);
  }
  const [target] = await db.select({ id: users.id }).from(users).where(eq(users.id, id)).limit(1);
  if (!target) await flashTo("/superadmin/users", "Account not found.", true);
  await db.update(users).set({ isActive: active }).where(eq(users.id, id));
  if (!active) await db.delete(sessions).where(eq(sessions.userId, id));
  await logAudit(admin.id, active ? "Account activated" : "Account deactivated", "user", id);
  await flashTo("/superadmin/users", active ? "Account activated." : "Account deactivated and sessions revoked.");
}

export async function revokeUserSessions(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const id = Number(formData.get("id"));
  if (!Number.isSafeInteger(id) || id <= 0) await flashTo("/superadmin/users", "Invalid account.", true);
  const [target] = await db.select({ id: users.id }).from(users).where(eq(users.id, id)).limit(1);
  if (!target) await flashTo("/superadmin/users", "Account not found.", true);
  await db.delete(sessions).where(eq(sessions.userId, id));
  await logAudit(admin.id, "Sessions revoked", "user", id);
  await flashTo("/superadmin/users", "All active sessions for this account were revoked.");
}

export async function createSchoolAdmin(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const name = text(formData.get("name"));
  const email = text(formData.get("email"))?.toLowerCase();
  const password = String(formData.get("password") ?? "");
  const schoolId = Number(formData.get("schoolId"));
  if (!name || !email || email.length > 254 || !Number.isInteger(schoolId) || schoolId <= 0 || password.length < 8 || password.length > 256) {
    await flashTo("/superadmin/users", "Name, school, email and a password of at least 8 characters are required.", true);
  }
  const [school] = await db.select({ id: schools.id }).from(schools).where(eq(schools.id, schoolId)).limit(1);
  if (!school) await flashTo("/superadmin/users", "Selected school was not found.", true);
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email!)).limit(1);
  if (existing) await flashTo("/superadmin/users", "That email is already registered.", true);

  await db.insert(users).values({
    schoolId,
    name: name!,
    email: email!,
    passwordHash: hashPassword(password),
    role: "admin",
    isActive: true,
  });
  await logAudit(admin.id, "School administrator created", "user", undefined, `${name!} · school ${schoolId}`);
  await flashTo("/superadmin/users", "School administrator created.");
}

export async function savePlan(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const rawId = text(formData.get("id"));
  const id = rawId ? Number(rawId) : null;
  if (rawId && (!Number.isInteger(id) || id! <= 0)) {
    await flashTo("/superadmin/plans", "Invalid plan record.", true);
  }
  const name = text(formData.get("name"));
  const slug = text(formData.get("slug"))?.toLowerCase().replace(/[^a-z0-9-]/g, "-");
  if (!name || !slug) await flashTo("/superadmin/plans", "Plan name and slug are required.", true);
  if (id) {
    const [existing] = await db.select({ id: subscriptionPlans.id }).from(subscriptionPlans).where(eq(subscriptionPlans.id, id)).limit(1);
    if (!existing) await flashTo("/superadmin/plans", "Plan was not found.", true);
  }

  const monthly = Math.max(0, Math.round(Number(formData.get("monthlyNpr")) || 0) * 100);
  const annual = Math.max(0, Math.round(Number(formData.get("annualNpr")) || 0) * 100);
  const limitRaw = text(formData.get("studentLimit"));
  const studentLimit = limitRaw ? Number(limitRaw) : null;
  if (studentLimit !== null && (!Number.isInteger(studentLimit) || studentLimit <= 0)) {
    await flashTo("/superadmin/plans", "Student limit must be a positive whole number or left blank.", true);
  }
  const sortOrder = Number(formData.get("sortOrder") || 0);
  if (!Number.isInteger(sortOrder)) {
    await flashTo("/superadmin/plans", "Sort order must be a whole number.", true);
  }
  const values = {
    name: name!,
    slug: slug!,
    description: text(formData.get("description")),
    monthlyPaisa: monthly,
    annualPaisa: annual,
    studentLimit,
    features: text(formData.get("features")),
    isActive: formData.get("isActive") === "on",
    sortOrder,
    updatedAt: new Date(),
  };

  const conflict = await db.select({ id: subscriptionPlans.id }).from(subscriptionPlans)
    .where(id ? and(eq(subscriptionPlans.slug, slug!), ne(subscriptionPlans.id, id)) : eq(subscriptionPlans.slug, slug!)).limit(1);
  if (conflict.length) await flashTo("/superadmin/plans", "That plan slug already exists.", true);

  if (id) await db.update(subscriptionPlans).set(values).where(eq(subscriptionPlans.id, id));
  else await db.insert(subscriptionPlans).values(values);
  await logAudit(admin.id, id ? "Plan updated" : "Plan created", "plan", id || undefined, name!);
  await flashTo("/superadmin/plans", id ? "Plan saved." : "Plan created.");
}

export async function togglePlan(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const id = Number(formData.get("id"));
  const isActive = formData.get("isActive") === "true";
  if (!Number.isSafeInteger(id) || id <= 0) await flashTo("/superadmin/plans", "Invalid plan.", true);
  const [existing] = await db.select({ id: subscriptionPlans.id }).from(subscriptionPlans).where(eq(subscriptionPlans.id, id)).limit(1);
  if (!existing) await flashTo("/superadmin/plans", "Plan not found.", true);
  await db.update(subscriptionPlans).set({ isActive, updatedAt: new Date() }).where(eq(subscriptionPlans.id, id));
  await logAudit(admin.id, isActive ? "Plan activated" : "Plan deactivated", "plan", id);
  await flashTo("/superadmin/plans", isActive ? "Plan activated." : "Plan deactivated.");
}

export async function assignSubscription(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const schoolId = Number(formData.get("schoolId"));
  const planId = Number(formData.get("planId"));
  const status = String(formData.get("status") ?? "active");
  if (
    !Number.isInteger(schoolId) || schoolId <= 0 ||
    !Number.isInteger(planId) || planId <= 0 ||
    !["active", "trial", "suspended", "expired"].includes(status)
  ) {
    await flashTo("/superadmin/subscriptions", "Select a school, plan and valid status.", true);
  }
  const [school] = await db.select({ id: schools.id }).from(schools).where(eq(schools.id, schoolId)).limit(1);
  const [plan] = await db.select({ id: subscriptionPlans.id }).from(subscriptionPlans).where(eq(subscriptionPlans.id, planId)).limit(1);
  if (!school || !plan) await flashTo("/superadmin/subscriptions", "Selected school or plan was not found.", true);
  const dateValue = (key: string) => {
    const raw = text(formData.get(key));
    if (!raw) return { ok: true, value: null as Date | null };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return { ok: false, value: null as Date | null };
    const parsed = new Date(`${raw}T23:59:59+05:45`);
    return Number.isNaN(parsed.getTime())
      ? { ok: false, value: null as Date | null }
      : { ok: true, value: parsed };
  };
  const expiresAt = dateValue("expiresAt");
  const trialEndsAt = dateValue("trialEndsAt");
  if (!expiresAt.ok || !trialEndsAt.ok) {
    await flashTo("/superadmin/subscriptions", "Enter valid subscription dates.", true);
  }
  const values = {
    schoolId,
    planId,
    status,
    expiresAt: expiresAt.value,
    trialEndsAt: trialEndsAt.value,
    updatedById: admin.id,
    updatedAt: new Date(),
  };
  const [existing] = await db.select({ id: schoolSubscriptions.id }).from(schoolSubscriptions).where(eq(schoolSubscriptions.schoolId, schoolId)).limit(1);
  if (existing) await db.update(schoolSubscriptions).set(values).where(eq(schoolSubscriptions.id, existing.id));
  else await db.insert(schoolSubscriptions).values(values);
  await logAudit(admin.id, "Subscription assigned", "school", schoolId, `plan ${planId} · ${status}`);
  await flashTo("/superadmin/subscriptions", "Subscription saved.");
}

export async function savePlatformSettings(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const keys = [
    "platform_name", "platform_email", "platform_contact", "default_currency",
    "registration_enabled", "school_approval_required", "maintenance_mode", "email_configured",
    "nepal_bs_calendar", "fee_concessions", "subscription_enforcement",
    "subscription_grace_days", "subscription_warning_days",
  ];
  const booleanKeys = new Set([
    "registration_enabled",
    "school_approval_required",
    "maintenance_mode",
    "email_configured",
    "nepal_bs_calendar",
    "fee_concessions",
    "subscription_enforcement",
  ]);
  const numberLimits: Record<string, [number, number]> = {
    subscription_grace_days: [0, 90],
    subscription_warning_days: [0, 90],
  };
  for (const [key, [min, max]] of Object.entries(numberLimits)) {
    const raw = String(formData.get(key) ?? "").trim();
    if (raw === "") continue;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < min || n > max) {
      await flashTo(
        "/superadmin/settings",
        `${key === "subscription_grace_days" ? "Grace days" : "Warning days"} must be a whole number between ${min} and ${max}.`,
        true,
      );
    }
  }
  for (const key of keys) {
    const isBoolean = booleanKeys.has(key);
    let value: string;
    if (isBoolean) {
      value = String(formData.get(key) === "on");
    } else if (key in numberLimits) {
      const raw = String(formData.get(key) ?? "").trim();
      value = raw === "" ? "" : String(Math.floor(Number(raw)));
    } else {
      value = text(formData.get(key)) ?? "";
    }
    await db.insert(platformSettings).values({ key, value })
      .onConflictDoUpdate({ target: platformSettings.key, set: { value, updatedAt: new Date() } });
  }
  await logAudit(
    admin.id,
    "Platform settings updated",
    "settings",
    undefined,
    `flags: bs=${formData.get("nepal_bs_calendar") === "on"}, concessions=${formData.get("fee_concessions") === "on"}, enforcement=${formData.get("subscription_enforcement") === "on"}`,
  );
  await flashTo("/superadmin/settings", "Platform settings saved.");
}

/** Platform Super Admin override: exemption from subscription enforcement. */
export async function setSubscriptionOverride(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const schoolId = Number(formData.get("schoolId"));
  if (!Number.isInteger(schoolId) || schoolId <= 0) {
    await flashTo("/superadmin/subscriptions", "Invalid school.", true);
  }
  const [school] = await db.select({ id: schools.id }).from(schools).where(eq(schools.id, schoolId)).limit(1);
  if (!school) await flashTo("/superadmin/subscriptions", "School not found.", true);
  const [existing] = await db
    .select({ id: schoolSubscriptions.id })
    .from(schoolSubscriptions)
    .where(eq(schoolSubscriptions.schoolId, schoolId))
    .limit(1);
  if (!existing) await flashTo("/superadmin/subscriptions", "Assign a subscription plan before setting an override.", true);

  const exempt = formData.get("enforcementExempt") === "on";
  const reason = text(formData.get("exemptReason"));
  const rawUntil = text(formData.get("exemptUntil"));
  if (exempt && (!reason || reason.length < 3)) {
    await flashTo("/superadmin/subscriptions", "Enter a reason for the enforcement exemption.", true);
  }
  let exemptUntil: Date | null = null;
  if (rawUntil) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawUntil)) {
      await flashTo("/superadmin/subscriptions", "Enter a valid exemption end date.", true);
    }
    const parsed = new Date(`${rawUntil}T23:59:59+05:45`);
    if (Number.isNaN(parsed.getTime())) {
      await flashTo("/superadmin/subscriptions", "Enter a valid exemption end date.", true);
    }
    exemptUntil = parsed;
  }

  await db
    .update(schoolSubscriptions)
    .set({
      enforcementExempt: exempt,
      exemptReason: exempt ? reason : null,
      exemptUntil: exempt ? exemptUntil : null,
      updatedById: admin.id,
      updatedAt: new Date(),
    })
    .where(eq(schoolSubscriptions.schoolId, schoolId));

  await logAudit(
    admin.id,
    "Subscription override updated",
    "school",
    schoolId,
    exempt
      ? `exempt=true reason=${reason}${rawUntil ? ` until=${rawUntil}` : ""}`
      : "exempt=false (override cleared)",
  );
  await flashTo(
    "/superadmin/subscriptions",
    exempt ? "Subscription enforcement exemption saved." : "Subscription enforcement exemption cleared.",
  );
}
