import { and, eq, isNull, sql } from "drizzle-orm";
import type { PoolClient } from "pg";
import { db } from "@/db";
import {
  planEntitlements,
  schoolSubscriptions,
  schools,
  students,
  subscriptionPlans,
} from "@/db/schema";
import { isFeatureEnabled, getPlatformNumberSetting, tenantFlagKey, type FeatureFlagKey } from "./feature-flags";
import { isPlatformAdminUser } from "./platform-identity";

export const DEFAULT_GRACE_DAYS = 7;
export const DEFAULT_WARNING_DAYS = 14;
const DAY_MS = 86_400_000;

export type SubscriptionEffectiveState =
  | "active"
  | "trial"
  | "grace"
  | "expired"
  | "suspended"
  | "exempt"
  | "pending"
  | "none";

export type SubscriptionStateInput = {
  status: string;
  startsAt?: Date | string | null;
  expiresAt?: Date | string | null;
  trialEndsAt?: Date | string | null;
  graceUntil?: Date | string | null;
  enforcementExempt?: boolean | null;
  exemptUntil?: Date | string | null;
  studentLimit?: number | null;
  planName?: string | null;
  planSlug?: string | null;
};

export type EffectiveSubscription = {
  state: SubscriptionEffectiveState;
  isWritable: boolean;
  isExpired: boolean;
  isGrace: boolean;
  isSuspended: boolean;
  isExempt: boolean;
  isPending: boolean;
  effectiveEnd: Date | null;
  graceEndsAt: Date | null;
  daysRemaining: number | null;
  graceDaysRemaining: number | null;
  studentLimit: number | null;
  planName: string | null;
  planSlug: string | null;
};

function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function ceilDays(ms: number): number {
  return Math.ceil(ms / DAY_MS);
}

/**
 * Pure subscription state resolver. Used by UI, guards, and unit tests.
 * Grace keeps full access with warnings; after grace the workspace is read-only.
 */
export function getEffectiveSubscriptionState(
  input: SubscriptionStateInput,
  now: Date = new Date(),
  graceDays: number = DEFAULT_GRACE_DAYS,
): EffectiveSubscription {
  const nowMs = now.getTime();
  const startsAt = toDate(input.startsAt);
  const expiresAt = toDate(input.expiresAt);
  const trialEndsAt = toDate(input.trialEndsAt);
  const graceUntil = toDate(input.graceUntil);
  const exemptUntil = toDate(input.exemptUntil);
  const base = {
    studentLimit: input.studentLimit ?? null,
    planName: input.planName ?? null,
    planSlug: input.planSlug ?? null,
  };

  // Platform Super Admin override (explicit, audited when set).
  if (input.enforcementExempt && (!exemptUntil || nowMs <= exemptUntil.getTime())) {
    return {
      ...base,
      state: "exempt",
      isWritable: true,
      isExpired: false,
      isGrace: false,
      isSuspended: false,
      isExempt: true,
      isPending: false,
      effectiveEnd: exemptUntil,
      graceEndsAt: null,
      daysRemaining: exemptUntil ? ceilDays(exemptUntil.getTime() - nowMs) : null,
      graceDaysRemaining: null,
    };
  }

  // Subscription period has not started yet.
  if (startsAt && nowMs < startsAt.getTime()) {
    return {
      ...base,
      state: "pending",
      isWritable: false,
      isExpired: false,
      isGrace: false,
      isSuspended: false,
      isExempt: false,
      isPending: true,
      effectiveEnd: startsAt,
      graceEndsAt: null,
      daysRemaining: ceilDays(startsAt.getTime() - nowMs),
      graceDaysRemaining: null,
    };
  }

  const status = String(input.status || "").toLowerCase();

  if (status === "suspended") {
    return {
      ...base,
      state: "suspended",
      isWritable: false,
      isExpired: false,
      isGrace: false,
      isSuspended: true,
      isExempt: false,
      isPending: false,
      effectiveEnd: expiresAt,
      graceEndsAt: null,
      daysRemaining: null,
      graceDaysRemaining: null,
    };
  }

  if (status === "expired") {
    return {
      ...base,
      state: "expired",
      isWritable: false,
      isExpired: true,
      isGrace: false,
      isSuspended: false,
      isExempt: false,
      isPending: false,
      effectiveEnd: expiresAt,
      graceEndsAt: null,
      daysRemaining: null,
      graceDaysRemaining: null,
    };
  }

  if (status !== "active" && status !== "trial") {
    return {
      ...base,
      state: "expired",
      isWritable: false,
      isExpired: true,
      isGrace: false,
      isSuspended: false,
      isExempt: false,
      isPending: false,
      effectiveEnd: null,
      graceEndsAt: null,
      daysRemaining: null,
      graceDaysRemaining: null,
    };
  }

  const effectiveEnd = status === "trial" ? (trialEndsAt ?? expiresAt) : expiresAt;

  // No end date = open-ended active/trial subscription.
  if (!effectiveEnd) {
    return {
      ...base,
      state: status,
      isWritable: true,
      isExpired: false,
      isGrace: false,
      isSuspended: false,
      isExempt: false,
      isPending: false,
      effectiveEnd: null,
      graceEndsAt: null,
      daysRemaining: null,
      graceDaysRemaining: null,
    };
  }

  const endMs = effectiveEnd.getTime();
  if (nowMs <= endMs) {
    const graceEnd = graceUntil ?? new Date(endMs + Math.max(0, graceDays) * DAY_MS);
    return {
      ...base,
      state: status,
      isWritable: true,
      isExpired: false,
      isGrace: false,
      isSuspended: false,
      isExempt: false,
      isPending: false,
      effectiveEnd,
      graceEndsAt: graceEnd,
      daysRemaining: ceilDays(endMs - nowMs),
      graceDaysRemaining: null,
    };
  }

  const graceEnd = graceUntil ?? new Date(endMs + Math.max(0, graceDays) * DAY_MS);
  if (nowMs <= graceEnd.getTime()) {
    return {
      ...base,
      state: "grace",
      isWritable: true,
      isExpired: false,
      isGrace: true,
      isSuspended: false,
      isExempt: false,
      isPending: false,
      effectiveEnd,
      graceEndsAt: graceEnd,
      daysRemaining: ceilDays(endMs - nowMs),
      graceDaysRemaining: ceilDays(graceEnd.getTime() - nowMs),
    };
  }

  return {
    ...base,
    state: "expired",
    isWritable: false,
    isExpired: true,
    isGrace: false,
    isSuspended: false,
    isExempt: false,
    isPending: false,
    effectiveEnd,
    graceEndsAt: graceEnd,
    daysRemaining: ceilDays(endMs - nowMs),
    graceDaysRemaining: 0,
  };
}

export type SubscriptionSummary = EffectiveSubscription & {
  schoolId: number;
  studentCount: number;
  isExpiringSoon: boolean;
  warningDays: number;
  graceDays: number;
  hasSubscription: boolean;
};

export async function getSubscriptionSummary(schoolId: number, now: Date = new Date()): Promise<SubscriptionSummary> {
  const [graceDays, warningDays, rows, countRows] = await Promise.all([
    getPlatformNumberSetting("subscription_grace_days", DEFAULT_GRACE_DAYS),
    getPlatformNumberSetting("subscription_warning_days", DEFAULT_WARNING_DAYS),
    db
      .select({ sub: schoolSubscriptions, plan: subscriptionPlans })
      .from(schoolSubscriptions)
      .leftJoin(subscriptionPlans, eq(subscriptionPlans.id, schoolSubscriptions.planId))
      .where(eq(schoolSubscriptions.schoolId, schoolId))
      .limit(1),
    db
      .select({ c: sql<number>`count(*)::int` })
      .from(students)
      .where(and(eq(students.schoolId, schoolId), isNull(students.deletedAt))),
  ]);

  const row = rows[0];
  const studentCount = countRows[0]?.c ?? 0;
  if (!row) {
    return {
      schoolId,
      state: "none",
      isWritable: false,
      isExpired: false,
      isGrace: false,
      isSuspended: false,
      isExempt: false,
      isPending: false,
      effectiveEnd: null,
      graceEndsAt: null,
      daysRemaining: null,
      graceDaysRemaining: null,
      studentLimit: null,
      planName: null,
      planSlug: null,
      studentCount,
      isExpiringSoon: false,
      warningDays,
      graceDays,
      hasSubscription: false,
    };
  }

  const effective = getEffectiveSubscriptionState(
    {
      status: row.sub.status,
      startsAt: row.sub.startsAt,
      expiresAt: row.sub.expiresAt,
      trialEndsAt: row.sub.trialEndsAt,
      graceUntil: row.sub.graceUntil,
      enforcementExempt: row.sub.enforcementExempt,
      exemptUntil: row.sub.exemptUntil,
      studentLimit: row.plan?.studentLimit ?? null,
      planName: row.plan?.name ?? null,
      planSlug: row.plan?.slug ?? null,
    },
    now,
    graceDays,
  );

  return {
    ...effective,
    schoolId,
    studentCount,
    isExpiringSoon:
      (effective.state === "active" || effective.state === "trial") &&
      effective.daysRemaining != null &&
      effective.daysRemaining >= 0 &&
      effective.daysRemaining <= warningDays,
    warningDays,
    graceDays,
    hasSubscription: true,
  };
}

/**
 * Returns a user-facing reason when the school workspace is read-only,
 * otherwise null. Always bypassed when the enforcement flag is off or for the
 * platform owner.
 */
export async function getWriteBlockReason(
  schoolId: number,
  user?: { id: number; email: string; role: string } | null,
): Promise<string | null> {
  if (!(await isFeatureEnabled("subscription_enforcement", schoolId))) return null;
  if (user && isPlatformAdminUser(user)) return null;
  const summary = await getSubscriptionSummary(schoolId);
  if (summary.isWritable) return null;
  if (summary.state === "suspended") {
    return "Your school's subscription is suspended. The workspace is read-only until the platform administrator reactivates it. Existing records remain safe.";
  }
  if (summary.state === "pending") {
    return "Your school's subscription has not started yet. The workspace is read-only until the plan start date.";
  }
  if (summary.state === "none") {
    return "No active subscription plan is assigned to your school. The workspace is read-only until the platform administrator assigns a plan. Existing records remain safe.";
  }
  return "Your school's subscription has expired. The workspace is read-only until the plan is renewed. Existing records remain safe and viewable.";
}

export type StudentLimitState = {
  allowed: boolean;
  count: number;
  limit: number | null;
  planName: string | null;
  message: string | null;
};

export function studentLimitMessage(count: number, limit: number, planName: string | null): string {
  return `Student limit reached (${count}/${limit}${planName ? ` on ${planName}` : ""}). Upgrade the plan or archive a student before adding another.`;
}

/** Server-side student-limit check (counts non-deleted students only). */
export async function getStudentLimitState(schoolId: number): Promise<StudentLimitState> {
  if (!(await isFeatureEnabled("subscription_enforcement", schoolId))) {
    return { allowed: true, count: 0, limit: null, planName: null, message: null };
  }
  const [rows, countRows] = await Promise.all([
    db
      .select({ limit: subscriptionPlans.studentLimit, planName: subscriptionPlans.name })
      .from(schoolSubscriptions)
      .innerJoin(subscriptionPlans, eq(subscriptionPlans.id, schoolSubscriptions.planId))
      .where(eq(schoolSubscriptions.schoolId, schoolId))
      .limit(1),
    db
      .select({ c: sql<number>`count(*)::int` })
      .from(students)
      .where(and(eq(students.schoolId, schoolId), isNull(students.deletedAt))),
  ]);
  const plan = rows[0];
  const count = countRows[0]?.c ?? 0;
  if (!plan) {
    return {
      allowed: false,
      count,
      limit: null,
      planName: null,
      message: "No active subscription plan is assigned to your school. Contact the platform administrator.",
    };
  }
  const limit = plan.limit ?? null;
  const allowed = limit == null || count < limit;
  return {
    allowed,
    count,
    limit,
    planName: plan.planName ?? null,
    message: allowed || limit == null ? null : studentLimitMessage(count, limit, plan.planName ?? null),
  };
}

/** Acquire a per-school transaction-scoped lock for student count + insert. */
export async function acquireStudentLock(client: PoolClient, schoolId: number): Promise<void> {
  await client.query("SELECT pg_advisory_xact_lock(hashtext($1)::bigint)", [`school_students:${schoolId}`]);
}

/**
 * Transaction-scoped feature-flag read. Mirrors `isFeatureEnabled` (tenant
 * override wins over the platform flag) but uses the caller's client so the
 * check participates in the same transaction and snapshot as the guarded write.
 */
export async function isFeatureEnabledWithClient(
  client: PoolClient,
  key: FeatureFlagKey,
  schoolId?: number,
): Promise<boolean> {
  if (schoolId) {
    const override = await client.query<{ value: string | null }>(
      "SELECT value FROM settings WHERE key = $1 LIMIT 1",
      [tenantFlagKey(schoolId, key)],
    );
    const overrideValue = override.rows[0]?.value;
    if (overrideValue === "true") return true;
    if (overrideValue === "false") return false;
  }
  const global = await client.query<{ value: string | null }>(
    "SELECT value FROM platform_settings WHERE key = $1 LIMIT 1",
    [key],
  );
  return global.rows[0]?.value === "true";
}

async function getPlanLimitWithClient(
  client: PoolClient,
  schoolId: number,
): Promise<{ studentLimit: number | null; planName: string | null; hasPlan: boolean }> {
  const planResult = await client.query<{ student_limit: number | null; name: string | null }>(
    `SELECT p.student_limit, p.name
       FROM school_subscriptions s
       JOIN subscription_plans p ON p.id = s.plan_id
      WHERE s.school_id = $1
      LIMIT 1`,
    [schoolId],
  );
  const plan = planResult.rows[0];
  if (!plan) return { studentLimit: null, planName: null, hasPlan: false };
  return { studentLimit: plan.student_limit, planName: plan.name, hasPlan: true };
}

/**
 * Must be called inside a transaction after acquireStudentLock(). Re-checks the
 * limit atomically so concurrent requests cannot bypass it.
 */
export async function assertStudentLimitInTransaction(
  client: PoolClient,
  schoolId: number,
): Promise<string | null> {
  if (!(await isFeatureEnabledWithClient(client, "subscription_enforcement", schoolId))) return null;
  const plan = await getPlanLimitWithClient(client, schoolId);
  if (!plan.hasPlan) {
    return "No active subscription plan is assigned to your school. Contact the platform administrator.";
  }
  if (plan.studentLimit == null) return null;
  const countResult = await client.query<{ c: number }>(
    "SELECT count(*)::int AS c FROM students WHERE school_id = $1 AND deleted_at IS NULL",
    [schoolId],
  );
  const count = Number(countResult.rows[0]?.c ?? 0);
  if (count >= plan.studentLimit) {
    return studentLimitMessage(count, plan.studentLimit, plan.planName);
  }
  return null;
}

/**
 * Restore variant: a restore replaces the whole tenant student list, so the
 * incoming non-deleted student count is checked against the plan limit while
 * holding the same per-school advisory lock as student creation.
 */
export async function assertIncomingStudentLimitInTransaction(
  client: PoolClient,
  schoolId: number,
  incomingCount: number,
): Promise<string | null> {
  if (!(await isFeatureEnabledWithClient(client, "subscription_enforcement", schoolId))) return null;
  const plan = await getPlanLimitWithClient(client, schoolId);
  if (!plan.hasPlan) {
    return "No active subscription plan is assigned to your school. Contact the platform administrator.";
  }
  if (plan.studentLimit == null) return null;
  if (incomingCount > plan.studentLimit) {
    return `This backup contains ${incomingCount} active students, which exceeds your plan limit of ${plan.studentLimit}${plan.planName ? ` on ${plan.planName}` : ""}. Nothing was changed.`;
  }
  return null;
}

export type StudentLimitInfo = { limit: number | null; planName: string | null };

export async function getStudentLimitForSchool(schoolId: number): Promise<StudentLimitInfo> {
  const rows = await db
    .select({ limit: subscriptionPlans.studentLimit, planName: subscriptionPlans.name })
    .from(schoolSubscriptions)
    .innerJoin(subscriptionPlans, eq(subscriptionPlans.id, schoolSubscriptions.planId))
    .where(eq(schoolSubscriptions.schoolId, schoolId))
    .limit(1);
  const row = rows[0];
  return { limit: row?.limit ?? null, planName: row?.planName ?? null };
}

/** Count non-deleted students in a backup payload (supports camelCase and snake_case rows). */
export function countNonDeletedStudentsInPayload(rows: unknown): number {
  if (!Array.isArray(rows)) return 0;
  return rows.filter((raw) => {
    if (!raw || typeof raw !== "object") return false;
    const row = raw as Record<string, unknown>;
    const deleted = "deletedAt" in row ? row.deletedAt : row.deleted_at;
    return deleted == null || deleted === "";
  }).length;
}

/** Release 1 default entitlement policy when no explicit plan_entitlements row exists. */
const DEFAULT_PLAN_FEATURES: Record<string, boolean> = {
  nepal_bs_calendar: true,
  fee_concessions: true,
};

/**
 * Feature availability: rollout flag + plan entitlement. Missing entitlement
 * rows fall back to Release 1 defaults (both new features available on all
 * existing plans, including Free).
 */
export async function hasFeature(
  schoolId: number,
  featureKey: FeatureFlagKey,
): Promise<boolean> {
  if (!(await isFeatureEnabled(featureKey, schoolId))) return false;
  const rows = await db
    .select({ planId: schoolSubscriptions.planId })
    .from(schoolSubscriptions)
    .where(eq(schoolSubscriptions.schoolId, schoolId))
    .limit(1);
  const planId = rows[0]?.planId;
  if (!planId) return DEFAULT_PLAN_FEATURES[featureKey] ?? false;
  const entitlements = await db
    .select({ enabled: planEntitlements.enabled })
    .from(planEntitlements)
    .where(and(eq(planEntitlements.planId, planId), eq(planEntitlements.featureKey, featureKey)))
    .limit(1);
  if (entitlements[0]) return entitlements[0].enabled;
  return DEFAULT_PLAN_FEATURES[featureKey] ?? false;
}

/** True when the school row exists and belongs to the expected tenant. */
export async function schoolExists(schoolId: number): Promise<boolean> {
  const rows = await db.select({ id: schools.id }).from(schools).where(eq(schools.id, schoolId)).limit(1);
  return rows.length === 1;
}
