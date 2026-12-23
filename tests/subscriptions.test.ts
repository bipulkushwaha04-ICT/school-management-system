import assert from "node:assert/strict";
import test from "node:test";

process.env.DATABASE_URL ??= "postgresql://test:test@localhost/test";

const {
  getEffectiveSubscriptionState,
  countNonDeletedStudentsInPayload,
  studentLimitMessage,
} = await import("../src/lib/subscriptions");

const NOW = new Date("2026-12-22T12:00:00Z");

test("active and trial subscriptions with no end date stay writable", () => {
  const active = getEffectiveSubscriptionState({ status: "active", expiresAt: null }, NOW);
  assert.equal(active.state, "active");
  assert.equal(active.isWritable, true);
  assert.equal(active.daysRemaining, null);

  const trial = getEffectiveSubscriptionState({ status: "trial", trialEndsAt: null, expiresAt: null }, NOW);
  assert.equal(trial.state, "trial");
  assert.equal(trial.isWritable, true);
});

test("warning window and expiry/grace transitions follow the approved policy", () => {
  const beforeExpiry = getEffectiveSubscriptionState(
    { status: "active", expiresAt: "2027-01-05T12:00:00Z" },
    NOW,
    7,
  );
  assert.equal(beforeExpiry.state, "active");
  assert.equal(beforeExpiry.isWritable, true);
  assert.equal(beforeExpiry.daysRemaining, 14);

  const expiredJustNow = getEffectiveSubscriptionState(
    { status: "active", expiresAt: "2026-12-22T11:00:00Z" },
    NOW,
    7,
  );
  assert.equal(expiredJustNow.state, "grace");
  assert.equal(expiredJustNow.isWritable, true);
  assert.equal(expiredJustNow.isGrace, true);
  assert.equal(expiredJustNow.graceDaysRemaining, 7);

  const lastGraceDay = getEffectiveSubscriptionState(
    { status: "active", expiresAt: "2026-12-15T12:00:00Z" },
    NOW,
    7,
  );
  assert.equal(lastGraceDay.state, "grace");
  assert.equal(lastGraceDay.isWritable, true);

  const afterGrace = getEffectiveSubscriptionState(
    { status: "active", expiresAt: "2026-12-15T11:59:59Z" },
    NOW,
    7,
  );
  assert.equal(afterGrace.state, "expired");
  assert.equal(afterGrace.isWritable, false);
  assert.equal(afterGrace.isExpired, true);
});

test("explicit grace_until overrides the default grace days", () => {
  const custom = getEffectiveSubscriptionState(
    { status: "active", expiresAt: "2026-12-01T00:00:00Z", graceUntil: "2026-12-31T00:00:00Z" },
    NOW,
    7,
  );
  assert.equal(custom.state, "grace");
  assert.equal(custom.isWritable, true);
  assert.equal(custom.graceEndsAt?.toISOString(), "2026-12-31T00:00:00.000Z");
});

test("suspended, pending and expired statuses are read-only; exempt overrides them", () => {
  assert.equal(getEffectiveSubscriptionState({ status: "suspended", expiresAt: null }, NOW).isWritable, false);
  assert.equal(getEffectiveSubscriptionState({ status: "suspended", expiresAt: null }, NOW).state, "suspended");

  const pending = getEffectiveSubscriptionState(
    { status: "active", startsAt: "2027-01-01T00:00:00Z", expiresAt: "2027-12-31T00:00:00Z" },
    NOW,
  );
  assert.equal(pending.state, "pending");
  assert.equal(pending.isWritable, false);

  const explicitExpired = getEffectiveSubscriptionState(
    { status: "expired", expiresAt: "2027-12-31T00:00:00Z" },
    NOW,
  );
  assert.equal(explicitExpired.state, "expired");
  assert.equal(explicitExpired.isWritable, false);

  const exempt = getEffectiveSubscriptionState(
    { status: "expired", expiresAt: "2025-01-01T00:00:00Z", enforcementExempt: true, exemptUntil: "2027-01-01T00:00:00Z" },
    NOW,
  );
  assert.equal(exempt.state, "exempt");
  assert.equal(exempt.isWritable, true);
  assert.equal(exempt.isExempt, true);

  const expiredExemption = getEffectiveSubscriptionState(
    { status: "expired", expiresAt: "2025-01-01T00:00:00Z", enforcementExempt: true, exemptUntil: "2026-01-01T00:00:00Z" },
    NOW,
  );
  assert.equal(expiredExemption.state, "expired");
  assert.equal(expiredExemption.isWritable, false);
});

test("trial uses trialEndsAt when present and falls back to expiresAt", () => {
  const trialEnds = getEffectiveSubscriptionState(
    { status: "trial", trialEndsAt: "2027-01-01T00:00:00Z", expiresAt: "2027-06-01T00:00:00Z" },
    NOW,
  );
  assert.equal(trialEnds.state, "trial");
  assert.equal(trialEnds.effectiveEnd?.toISOString(), "2027-01-01T00:00:00.000Z");

  const trialFallback = getEffectiveSubscriptionState(
    { status: "trial", trialEndsAt: null, expiresAt: "2027-06-01T00:00:00Z" },
    NOW,
  );
  assert.equal(trialFallback.effectiveEnd?.toISOString(), "2027-06-01T00:00:00.000Z");
});

test("backup payload student counting ignores soft-deleted rows", () => {
  assert.equal(
    countNonDeletedStudentsInPayload([
      { id: 1, deletedAt: null },
      { id: 2, deleted_at: "2026-12-01T00:00:00.000Z" },
      { id: 3 },
      { id: 4, deletedAt: "2026-12-01T00:00:00.000Z" },
    ]),
    2,
  );
  assert.equal(countNonDeletedStudentsInPayload(null), 0);
  assert.match(studentLimitMessage(50, 50, "Free"), /50\/50 on Free/);
});

test("feature flags default off, parse strictly, and tenant overrides use scoped keys", async () => {
  const { parseBooleanSetting, tenantFlagKey, FEATURE_FLAG_KEYS } = await import("../src/lib/feature-flags");
  assert.deepEqual([...FEATURE_FLAG_KEYS].sort(), ["fee_concessions", "nepal_bs_calendar", "subscription_enforcement"]);
  assert.equal(parseBooleanSetting(null), false);
  assert.equal(parseBooleanSetting("on"), false);
  assert.equal(parseBooleanSetting("true"), true);
  assert.equal(parseBooleanSetting("false", true), false);
  assert.equal(tenantFlagKey(1, "fee_concessions"), "flag_fee_concessions");
  assert.equal(tenantFlagKey(7, "nepal_bs_calendar"), "s7:flag_nepal_bs_calendar");
});

test("read-only states block every write reason with a clear message", () => {
  const expired = getEffectiveSubscriptionState(
    { status: "active", expiresAt: "2026-12-01T00:00:00Z" },
    NOW,
    7,
  );
  assert.equal(expired.isWritable, false);
  assert.equal(expired.state, "expired");
  assert.equal(expired.graceDaysRemaining, 0);

  const exempt = getEffectiveSubscriptionState(
    {
      status: "suspended",
      enforcementExempt: true,
      exemptUntil: "2027-01-01T00:00:00Z",
      studentLimit: 50,
      planName: "Free",
    },
    NOW,
  );
  assert.equal(exempt.isWritable, true);
  assert.equal(exempt.state, "exempt");

  const lapsedExemption = getEffectiveSubscriptionState(
    { status: "expired", enforcementExempt: true, exemptUntil: "2026-12-01T00:00:00Z" },
    NOW,
  );
  assert.equal(lapsedExemption.isWritable, false);
});
