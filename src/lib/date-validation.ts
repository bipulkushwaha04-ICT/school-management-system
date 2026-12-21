/**
 * Strict calendar-date helpers shared by server actions and display code.
 * Dates are stored as YYYY-MM-DD strings; we validate real calendar days
 * (e.g. 2026-02-31 is rejected) and use Nepal time by default for "today".
 */

export const SCHOOL_TIME_ZONE =
  process.env.SCHOOL_TIMEZONE?.trim() || "Asia/Kathmandu";

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidDateString(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function todayInTimeZone(
  now: Date = new Date(),
  timeZone: string = SCHOOL_TIME_ZONE,
): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const year = get("year");
  const month = get("month");
  const day = get("day");
  if (year && month && day) return `${year}-${month}-${day}`;
  return dateStrUtc(now);
}

function dateStrUtc(d: Date): string {
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** ISO date strings sort lexicographically; returns a negative/zero/positive number. */
export function compareDateStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Returns YYYY-MM-DD for `date` shifted back by whole years (UTC-safe). */
export function dateYearsBefore(date: string, years: number): string {
  if (!isValidDateString(date)) return date;
  const [y, m, d] = date.split("-").map(Number);
  const targetYear = y - years;
  const target = new Date(Date.UTC(targetYear, m - 1, d));
  return dateStrUtc(target);
}

export function isFutureDate(date: string, today: string = todayInTimeZone()): boolean {
  return compareDateStrings(date, today) > 0;
}
