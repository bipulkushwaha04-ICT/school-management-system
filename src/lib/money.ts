/**
 * Money parsing/formatting for NPR amounts stored as integer paisa.
 * All fee/payment amounts must go through parseNprToPaisa() so precision,
 * bounds and negative/zero/invalid values are handled consistently.
 */

/** Business maximum per fee/payment: NPR 10,000,000 (1,000,000,000 paisa). */
export const MAX_FEE_PAISA = 1_000_000_000;
export const MAX_FEE_NPR = MAX_FEE_PAISA / 100;

export type ParsedMoney =
  | { ok: true; paisa: number }
  | { ok: false; error: string };

const NUMBER_RE = /^\d+(?:\.\d+)?$/;

export function parseNprToPaisa(raw: unknown): ParsedMoney {
  const text = String(raw ?? "").trim().replace(/,/g, "");
  if (!text) return { ok: false, error: "Enter an amount." };
  if (/^-/.test(text)) return { ok: false, error: "Amount cannot be negative." };
  if (!NUMBER_RE.test(text)) {
    return {
      ok: false,
      error: "Enter a valid amount (numbers only, up to 2 decimal places).",
    };
  }

  const [whole, fraction = ""] = text.split(".");
  if (fraction.length > 2) {
    return {
      ok: false,
      error: "Enter an amount with at most 2 decimal places.",
    };
  }

  const wholeNumber = Number(whole);
  const paise = Number(fraction.padEnd(2, "0") || "0");
  if (!Number.isFinite(wholeNumber) || !Number.isSafeInteger(wholeNumber)) {
    return { ok: false, error: "Amount is too large." };
  }

  const paisa = wholeNumber * 100 + paise;
  if (!Number.isSafeInteger(paisa)) {
    return { ok: false, error: "Amount is too large." };
  }
  if (paisa <= 0) {
    return { ok: false, error: "Amount must be greater than zero." };
  }
  if (paisa > MAX_FEE_PAISA) {
    return {
      ok: false,
      error: `Amount is too large. Maximum is NPR ${MAX_FEE_NPR.toLocaleString("en-IN")}.`,
    };
  }

  return { ok: true, paisa };
}

export function formatPaisa(paisa: number | string): string {
  return `Rs. ${(Number(paisa || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
