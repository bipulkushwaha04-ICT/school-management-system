import assert from "node:assert/strict";
import test from "node:test";

process.env.TZ = "Asia/Kathmandu";
process.env.DATABASE_URL ??= "postgresql://test:test@localhost/test";

const {
  adToBs,
  bsToAd,
  formatBs,
  formatDual,
  getBsMonthLength,
  isValidBsDate,
  toNepaliDigits,
  BS_MIN_YEAR,
  BS_MAX_YEAR,
} = await import("../src/lib/bs-date");

test("BS conversion matches verified anchors and the current Nepal date", () => {
  assert.deepEqual(adToBs("2026-12-22"), { ok: true, value: { year: 2083, month: 9, day: 7 } });
  assert.deepEqual(bsToAd("2083-09-07"), { ok: true, value: "2026-12-22" });
  assert.deepEqual(bsToAd("1978-01-01"), { ok: true, value: "1921-04-13" });
  assert.deepEqual(adToBs("1921-04-13"), { ok: true, value: { year: 1978, month: 1, day: 1 } });
  assert.deepEqual(bsToAd("2099-12-31"), { ok: true, value: "2043-04-14" });
});

test("BS round-trip holds across the supported year range and month boundaries", () => {
  for (let year = BS_MIN_YEAR; year <= BS_MAX_YEAR; year++) {
    for (const month of [1, 4, 8, 12]) {
      const length = getBsMonthLength(year, month);
      assert.ok(length >= 28 && length <= 32, `month length ${year}-${month}=${length}`);
      for (const day of [1, length]) {
        const bs = { year, month, day };
        const ad = bsToAd(bs);
        assert.equal(ad.ok, true, `bsToAd ${year}-${month}-${day}`);
        if (ad.ok) {
          const back = adToBs(ad.value);
          assert.deepEqual(back, { ok: true, value: bs });
        }
      }
    }
  }
});

test("BS validation rejects impossible days, malformed values and out-of-range dates", () => {
  assert.equal(getBsMonthLength(2083, 8), 29);
  assert.equal(isValidBsDate("2083-08-29"), true);
  assert.equal(isValidBsDate("2083-08-30"), false);
  assert.equal(isValidBsDate("2083-13-01"), false);
  assert.equal(isValidBsDate("2083-00-01"), false);
  assert.equal(isValidBsDate("2083-01-32"), false);
  assert.equal(isValidBsDate("not-a-date"), false);

  assert.equal(bsToAd("1977-12-30").ok, false);
  assert.equal(bsToAd("2100-01-01").ok, false);
  assert.equal(bsToAd({ year: 2083, month: 2, day: 32 }).ok, false);

  assert.equal(adToBs("1921-04-12").ok, false);
  assert.equal(adToBs("2043-04-15").ok, false);
  assert.equal(adToBs("2026-02-31").ok, false);
  assert.equal(adToBs("22-12-2026").ok, false);
  assert.equal(adToBs("").ok, false);
});

test("BS formatting produces dual labels and Nepali digits without silent fallbacks", () => {
  assert.equal(formatDual("2026-12-22"), "2083-09-07 BS (2026-12-22 AD)");
  assert.equal(formatDual("1900-01-01"), "1900-01-01");
  assert.equal(formatDual(null), "—");
  assert.equal(formatBs("2026-12-22"), "2083-09-07");
  assert.equal(formatBs("2026-12-22", { nepaliDigits: true }), "२०८३-०९-०७");
  assert.equal(formatBs("2026-12-22", { pattern: "ddd DD, MMMM YYYY" }), "Tuesday 07, Poush 2083");
  assert.equal(formatBs("1900-01-01"), null);
  assert.equal(toNepaliDigits("2083-09-07"), "२०८३-०९-०७");
});

test("AD dates beyond the library's native range use the verified inverse search", () => {
  const anchors = ["2040-12-30", "2040-12-31", "2041-01-01", "2041-01-14", "2042-04-13", "2043-04-14"];
  for (const ad of anchors) {
    const converted = adToBs(ad);
    assert.equal(converted.ok, true, `adToBs ${ad}`);
    if (converted.ok) {
      const back = bsToAd(converted.value);
      assert.deepEqual(back, { ok: true, value: ad }, `round trip ${ad}`);
      // The library's own AD->BS guard stops at 2040-12-31, so also confirm
      // the BS value maps back through the library's BS->AD path.
      assert.equal(formatBs(ad), `${String(converted.value.year).padStart(4, "0")}-${String(converted.value.month).padStart(2, "0")}-${String(converted.value.day).padStart(2, "0")}`);
    }
  }
  const farEnd = bsToAd("2097-01-01");
  assert.equal(farEnd.ok, true);
  if (farEnd.ok) assert.deepEqual(adToBs(farEnd.value), { ok: true, value: { year: 2097, month: 1, day: 1 } });
  assert.equal(bsToAd("2099-12-31").ok, true);
  assert.equal(bsToAd("2099-12-32").ok, false);
});

test("Asia/Kathmandu timezone controls the Nepal calendar day", async () => {
  const { todayInTimeZone } = await import("../src/lib/date-validation");
  // 18:15 UTC is exactly midnight in Nepal (UTC+05:45).
  assert.equal(todayInTimeZone(new Date("2026-12-22T18:14:59Z"), "Asia/Kathmandu"), "2026-12-22");
  assert.equal(todayInTimeZone(new Date("2026-12-22T18:15:00Z"), "Asia/Kathmandu"), "2026-12-23");
});
