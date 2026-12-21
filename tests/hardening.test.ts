import assert from "node:assert/strict";
import test from "node:test";

process.env.DATABASE_URL ??= "postgresql://test:test@localhost/test";

const {
  isValidDateString,
  todayInTimeZone,
  dateYearsBefore,
} = await import("../src/lib/date-validation");
const { parseNprToPaisa, MAX_FEE_PAISA } = await import("../src/lib/money");
const { containsCredentialPattern, redactCredentials } = await import("../src/lib/contact-safety");
const { isCrossOriginMutation } = await import("../src/lib/request-security");
const {
  gradeFor,
  validateGradingScale,
  DEFAULT_SCALE,
} = await import("../src/lib/grading");
const {
  safeSchoolLogoUrl,
  isAllowedSchoolLogoUrl,
} = await import("../src/lib/school-logo");

const UUID = "123e4567-e89b-12d3-a456-426614174000";

test("date validation rejects impossible calendar dates", () => {
  assert.equal(isValidDateString("2026-12-21"), true);
  assert.equal(isValidDateString("2026-02-28"), true);
  assert.equal(isValidDateString("2024-02-29"), true);
  assert.equal(isValidDateString("2026-02-29"), false);
  assert.equal(isValidDateString("2026-02-31"), false);
  assert.equal(isValidDateString("2026-13-01"), false);
  assert.equal(isValidDateString("21-12-2026"), false);
  assert.equal(isValidDateString(""), false);
  assert.equal(isValidDateString(null), false);
  assert.equal(dateYearsBefore("2026-12-21", 120), "1906-12-21");
  assert.equal(todayInTimeZone(new Date("2026-12-21T18:30:00Z"), "Asia/Kathmandu"), "2026-12-22");
});

test("money parser handles decimals, bounds, negatives, zero and invalid input", () => {
  assert.deepEqual(parseNprToPaisa("100"), { ok: true, paisa: 10000 });
  assert.deepEqual(parseNprToPaisa("10000.75"), { ok: true, paisa: 1000075 });
  assert.deepEqual(parseNprToPaisa("0.01"), { ok: true, paisa: 1 });
  assert.deepEqual(parseNprToPaisa("10,000.50"), { ok: true, paisa: 1000050 });
  assert.deepEqual(parseNprToPaisa("10000000"), { ok: true, paisa: MAX_FEE_PAISA });
  for (const [value, pattern] of [
    ["0", /greater than zero/i],
    ["-5", /negative/i],
    ["abc", /valid amount/i],
    ["", /Enter an amount/i],
    ["10.999", /2 decimal/i],
    ["10000000.01", /too large/i],
    ["999999999999", /too large/i],
    ["1e5", /valid amount/i],
  ] as const) {
    const result = parseNprToPaisa(value);
    assert.equal(result.ok, false, `${value} should be rejected`);
    if (!result.ok) assert.match(result.error, pattern);
  }
});

test("credential redaction detects and removes password-like secrets", () => {
  const sample = "bipulkushwaha04@gmail.com\r\nPassword :- ExamplePass123";
  assert.equal(containsCredentialPattern(sample), true);
  const redacted = redactCredentials(sample);
  assert.equal(redacted.found, true);
  assert.equal(redacted.text.includes("ExamplePass123"), false);
  assert.match(redacted.text, /Password :- \[REDACTED\]/);

  const token = redactCredentials("token=abc.def.ghi\nplease help");
  assert.equal(token.found, true);
  assert.equal(token.text.includes("abc.def.ghi"), false);

  const normal = "Please reset my password. I cannot log in.";
  assert.equal(containsCredentialPattern(normal), false);
  assert.equal(redactCredentials(normal).found, false);
  assert.equal(redactCredentials(normal).text, normal);
});

test("cross-origin mutation guard blocks browser CSRF but allows same-origin and non-browser calls", () => {
  const same = new Request("https://app.example/dashboard", {
    method: "POST",
    headers: { host: "app.example", origin: "https://app.example" },
  });
  assert.equal(isCrossOriginMutation(same), false);

  const cross = new Request("https://app.example/dashboard", {
    method: "POST",
    headers: { host: "app.example", origin: "https://evil.example" },
  });
  assert.equal(isCrossOriginMutation(cross), true);

  const crossFetch = new Request("https://app.example/dashboard", {
    method: "POST",
    headers: { host: "app.example", "sec-fetch-site": "cross-site" },
  });
  assert.equal(isCrossOriginMutation(crossFetch), true);

  const nullOrigin = new Request("https://app.example/dashboard", {
    method: "POST",
    headers: { host: "app.example", origin: "null" },
  });
  assert.equal(isCrossOriginMutation(nullOrigin), true);

  const getCross = new Request("https://app.example/dashboard", {
    method: "GET",
    headers: { host: "app.example", origin: "https://evil.example" },
  });
  assert.equal(isCrossOriginMutation(getCross), false);

  const nonBrowser = new Request("https://app.example/dashboard", { method: "POST" });
  assert.equal(isCrossOriginMutation(nonBrowser), false);

  const forwarded = new Request("https://app.example/dashboard", {
    method: "POST",
    headers: {
      host: "internal.local",
      "x-forwarded-host": "app.example",
      origin: "https://app.example",
    },
  });
  assert.equal(isCrossOriginMutation(forwarded), false);
});

test("grading scale validation rejects overlaps, gaps and invalid fail bands", () => {
  assert.deepEqual(validateGradingScale(DEFAULT_SCALE), { ok: true });

  const schoolScale = [
    { grade: "A+", minPct: 90, maxPct: 100, points10: 40, isFail: false },
    { grade: "A", minPct: 80, maxPct: 89, points10: 36, isFail: false },
    { grade: "B+", minPct: 70, maxPct: 79, points10: 32, isFail: false },
    { grade: "B", minPct: 60, maxPct: 69, points10: 28, isFail: false },
    { grade: "C+", minPct: 50, maxPct: 59, points10: 24, isFail: false },
    { grade: "C", minPct: 40, maxPct: 49, points10: 20, isFail: false },
    { grade: "D", minPct: 35, maxPct: 39, points10: 16, isFail: false },
    { grade: "NG", minPct: 0, maxPct: 34, points10: 0, isFail: true },
  ];
  assert.deepEqual(validateGradingScale(schoolScale), { ok: true });

  const overlap = schoolScale.map((row) =>
    row.grade === "NG" ? { ...row, minPct: 30, maxPct: 40 } : row,
  );
  const overlapResult = validateGradingScale(overlap);
  assert.equal(overlapResult.ok, false);
  if (!overlapResult.ok) assert.match(overlapResult.error, /overlaps/i);

  const gap = schoolScale.map((row) =>
    row.grade === "D" ? { ...row, minPct: 36, maxPct: 39 } : row,
  );
  const gapResult = validateGradingScale(gap);
  assert.equal(gapResult.ok, false);
  if (!gapResult.ok) assert.match(gapResult.error, /gap/i);

  const noFail = schoolScale.map((row) => ({ ...row, isFail: false }));
  const noFailResult = validateGradingScale(noFail);
  assert.equal(noFailResult.ok, false);
  if (!noFailResult.ok) assert.match(noFailResult.error, /failing band/i);

  const failNotLowest = schoolScale.map((row) =>
    row.grade === "D" ? { ...row, isFail: true, points10: 0 } : row,
  );
  const failNotLowestResult = validateGradingScale(failNotLowest);
  assert.equal(failNotLowestResult.ok, false);

  const failWithPoints = schoolScale.map((row) =>
    row.grade === "NG" ? { ...row, points10: 10 } : row,
  );
  const failWithPointsResult = validateGradingScale(failWithPoints);
  assert.equal(failWithPointsResult.ok, false);
});

test("gradeFor resolves overlapping legacy bands conservatively to fail", () => {
  const overlap = [
    { grade: "D", minPct: 35, maxPct: 39, points10: 16, isFail: false },
    { grade: "NG", minPct: 30, maxPct: 40, points10: 0, isFail: true },
  ];
  assert.deepEqual(gradeFor(36, overlap), { grade: "NG", points10: 0, fail: true });
});

test("logo URL allowlist is school-scoped and blocks external pages", () => {
  const local = `/api/school-logo/7/${UUID}.png`;
  const blob = `https://store.public.blob.vercel-storage.com/school-logos/school-7/${UUID}.png`;
  assert.equal(safeSchoolLogoUrl(local), local);
  assert.equal(safeSchoolLogoUrl(blob), blob);
  assert.equal(safeSchoolLogoUrl("https://www.facebook.com/share/1CcKuJY8Ui/"), null);
  assert.equal(isAllowedSchoolLogoUrl(local, 7), true);
  assert.equal(isAllowedSchoolLogoUrl(local, 8), false);
  assert.equal(isAllowedSchoolLogoUrl(blob, 7), true);
  assert.equal(isAllowedSchoolLogoUrl(blob, 8), false);
  assert.equal(isAllowedSchoolLogoUrl("https://www.facebook.com/share/1CcKuJY8Ui/", 1), false);
});
