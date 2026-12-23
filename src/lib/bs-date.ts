import { adToBs as libAdToBs, bsToAd as libBsToAd } from "@sbmdkl/nepali-date-converter";
import { isValidDateString, todayInTimeZone } from "./date-validation";

/**
 * Central Bikram Sambat (BS) <-> Gregorian (AD) conversion service.
 *
 * - AD (`YYYY-MM-DD`) is always the canonical stored value.
 * - Uses @sbmdkl/nepali-date-converter (MIT) whose verified data covers
 *   1978-01-01 BS through 2099-12-31 BS (1921-04-13 AD through 2043-04-14 AD).
 * - Every conversion validates both sides and checks a round-trip so an
 *   invalid or out-of-range date can never silently return a wrong value.
 */

export const BS_MIN_YEAR = 1978;
export const BS_MAX_YEAR = 2099;
export const BS_MIN_AD = "1921-04-13";
export const BS_MAX_AD = "2043-04-14";
/** Library's own adToBs implementation stops here; beyond this we use a verified inverse search. */
const LIB_AD_MAX = "2040-12-31";

export type BsDate = { year: number; month: number; day: number };
export type BsResult<T> = { ok: true; value: T } | { ok: false; error: string };

export const BS_MONTHS_EN = [
  "Baisakh",
  "Jestha",
  "Asar",
  "Shrawan",
  "Bhadra",
  "Aswin",
  "Kartik",
  "Mangsir",
  "Poush",
  "Magh",
  "Falgun",
  "Chaitra",
] as const;

export const BS_MONTHS_NE = [
  "बैशाख",
  "जेठ",
  "असार",
  "साउन",
  "भदौ",
  "असोज",
  "कार्तिक",
  "मंसिर",
  "पुष",
  "माघ",
  "फाल्गुन",
  "चैत",
] as const;

export const BS_WEEKDAYS_EN = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export const BS_WEEKDAYS_NE = [
  "आइतबार",
  "सोमबार",
  "मङ्गलबार",
  "बुधबार",
  "बिहिबार",
  "शुक्रबार",
  "शनिबार",
] as const;

const AD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const BS_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function toNepaliDigits(value: string | number): string {
  const map = ["०", "१", "२", "३", "४", "५", "६", "७", "८", "९"];
  return String(value).replace(/\d/g, (digit) => map[Number(digit)]);
}

function inAdRange(ad: string): boolean {
  return ad >= BS_MIN_AD && ad <= BS_MAX_AD;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function utcDayNumber(ad: string): number {
  const [y, m, d] = ad.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

function bsMonthStartAd(year: number, month: number): string {
  return String(libBsToAd(`${String(year).padStart(4, "0")}-${pad2(month)}-01`)).trim();
}

/** Raw AD -> BS conversion (validates round-trip separately in adToBs). */
function adToBsRaw(ad: string): string {
  if (ad <= LIB_AD_MAX) return String(libAdToBs(ad)).trim();
  // The library data reaches 2099 BS, but its adToBs guard stops at 2040 AD.
  // Find the BS year/month whose first day is <= ad, then compute the day offset.
  let lo = BS_MIN_YEAR;
  let hi = BS_MAX_YEAR;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (bsMonthStartAd(mid, 1) <= ad) lo = mid;
    else hi = mid - 1;
  }
  const year = lo;
  let month = 1;
  for (let m = 12; m >= 1; m--) {
    if (bsMonthStartAd(year, m) <= ad) {
      month = m;
      break;
    }
  }
  const start = bsMonthStartAd(year, month);
  const day = utcDayNumber(ad) - utcDayNumber(start) + 1;
  return `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`;
}

function formatBsString(bs: BsDate): string {
  return `${String(bs.year).padStart(4, "0")}-${String(bs.month).padStart(2, "0")}-${String(bs.day).padStart(2, "0")}`;
}

function parseBsString(value: string): BsDate | null {
  const match = BS_RE.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  return { year, month, day };
}

export function normalizeBsDate(input: BsDate | string): BsDate | null {
  if (typeof input === "string") return parseBsString(input);
  const { year, month, day } = input;
  if (![year, month, day].every((n) => Number.isInteger(n))) return null;
  return { year, month, day };
}

/** Convert an AD date (`YYYY-MM-DD`) to BS. Never returns an approximate date. */
export function adToBs(ad: string): BsResult<BsDate> {
  const value = String(ad ?? "").trim();
  if (!AD_RE.test(value) || !isValidDateString(value)) {
    return { ok: false, error: "Enter a valid AD date (YYYY-MM-DD)." };
  }
  if (!inAdRange(value)) {
    return {
      ok: false,
      error: `AD date must be between ${BS_MIN_AD} and ${BS_MAX_AD} for BS conversion.`,
    };
  }
  try {
    const bsText = adToBsRaw(value);
    const bs = parseBsString(bsText);
    if (!bs || bs.year < BS_MIN_YEAR || bs.year > BS_MAX_YEAR) {
      return { ok: false, error: "AD date is outside the supported BS conversion range." };
    }
    // Guard against any silent mismatch.
    const back = String(libBsToAd(bsText)).trim();
    if (back !== value) {
      return { ok: false, error: "Date conversion could not be verified." };
    }
    return { ok: true, value: bs };
  } catch {
    return { ok: false, error: "AD date is outside the supported BS conversion range." };
  }
}

/** Convert a BS date to AD (`YYYY-MM-DD`). Validates real BS month lengths. */
export function bsToAd(input: BsDate | string): BsResult<string> {
  const bs = normalizeBsDate(input);
  if (!bs) return { ok: false, error: "Enter a valid BS date (YYYY-MM-DD)." };
  if (bs.year < BS_MIN_YEAR || bs.year > BS_MAX_YEAR) {
    return { ok: false, error: `BS year must be between ${BS_MIN_YEAR} and ${BS_MAX_YEAR}.` };
  }
  if (bs.month < 1 || bs.month > 12) {
    return { ok: false, error: "BS month must be between 1 and 12." };
  }
  if (bs.day < 1 || bs.day > 32) {
    return { ok: false, error: "Enter a valid BS day." };
  }
  const bsText = formatBsString(bs);
  try {
    const adText = String(libBsToAd(bsText)).trim();
    if (!AD_RE.test(adText) || !isValidDateString(adText) || !inAdRange(adText)) {
      return { ok: false, error: "BS date is outside the supported conversion range." };
    }
    // Invalid BS days (e.g. day 32 in a 30-day month) do not round-trip.
    const roundTrip = adToBsRaw(adText);
    if (roundTrip !== bsText) {
      return { ok: false, error: "That day does not exist in the selected BS month." };
    }
    return { ok: true, value: adText };
  } catch {
    return { ok: false, error: "BS date is outside the supported conversion range." };
  }
}

export function isValidBsDate(input: BsDate | string): boolean {
  return bsToAd(input).ok;
}

const monthLengthCache = new Map<string, number>();

/** Number of days in a BS month (29-32), derived from verified conversions. */
export function getBsMonthLength(year: number, month: number): number {
  const key = `${year}-${month}`;
  const cached = monthLengthCache.get(key);
  if (cached) return cached;
  for (let day = 32; day >= 28; day--) {
    if (bsToAd({ year, month, day }).ok) {
      monthLengthCache.set(key, day);
      return day;
    }
  }
  return 30;
}

export type BsFormatOptions = {
  pattern?: string;
  nepaliDigits?: boolean;
  language?: "en" | "ne";
};

/**
 * Format an AD date as BS. Returns `null` when the date cannot be converted
 * (invalid/out-of-range) so callers can fall back to the AD value safely.
 */
export function formatBs(ad: string, options: BsFormatOptions = {}): string | null {
  const converted = adToBs(ad);
  if (!converted.ok) return null;
  const { year, month, day } = converted.value;
  const pattern = options.pattern ?? "YYYY-MM-DD";
  const language = options.language ?? "en";
  const monthNames = language === "ne" ? BS_MONTHS_NE : BS_MONTHS_EN;
  const shortMonths = language === "ne"
    ? BS_MONTHS_NE.map((name) => name.slice(0, 3))
    : ["Bai", "Jes", "Asa", "Shr", "Bha", "Asw", "Kar", "Man", "Pou", "Mag", "Fal", "Cha"];

  // Weekday comes from the AD calendar date (date-only, no timezone shift).
  const [y, m, d] = ad.split("-").map(Number);
  const weekdayIndex = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const weekdayNames = language === "ne" ? BS_WEEKDAYS_NE : BS_WEEKDAYS_EN;

  let out = pattern
    .replace(/YYYY/g, String(year).padStart(4, "0"))
    .replace(/MMMM/g, monthNames[month - 1] ?? "")
    .replace(/MMM/g, shortMonths[month - 1] ?? "")
    .replace(/MM/g, String(month).padStart(2, "0"))
    .replace(/DD/g, String(day).padStart(2, "0"))
    .replace(/ddd/g, weekdayNames[weekdayIndex] ?? "")
    .replace(/\bM\b/g, String(month))
    .replace(/\bD\b/g, String(day));

  if (options.nepaliDigits) out = toNepaliDigits(out);
  return out;
}

/**
 * Dual date label, e.g. `2083-09-07 BS (2026-12-22 AD)`.
 * If conversion is not possible, returns the AD label only.
 */
export function formatDual(ad: string | Date | null | undefined): string {
  if (!ad) return "—";
  const adText = typeof ad === "string"
    ? ad.slice(0, 10)
    : `${ad.getFullYear()}-${String(ad.getMonth() + 1).padStart(2, "0")}-${String(ad.getDate()).padStart(2, "0")}`;
  const bs = formatBs(adText);
  return bs ? `${bs} BS (${adText} AD)` : adText;
}

export function bsToday(): BsDate | null {
  const converted = adToBs(todayInTimeZone());
  return converted.ok ? converted.value : null;
}
