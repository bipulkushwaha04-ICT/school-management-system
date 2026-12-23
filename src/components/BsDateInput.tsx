"use client";

import { useMemo, useState } from "react";
import {
  adToBs,
  bsToAd,
  getBsMonthLength,
  BS_MONTHS_EN,
  BS_MIN_YEAR,
  BS_MAX_YEAR,
} from "@/lib/bs-date";

type BsDateInputProps = {
  name: string;
  defaultValue?: string | null;
  bsEnabled: boolean;
  required?: boolean;
  min?: string;
  max?: string;
  className?: string;
  id?: string;
  ariaLabel?: string;
};

function parseAd(value: string | null | undefined): string {
  const raw = String(value ?? "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : "";
}

/**
 * Date input that renders a BS picker (with hidden AD value) when the
 * `nepal_bs_calendar` feature is enabled, or the existing native AD input
 * when disabled. Server actions always receive canonical AD `YYYY-MM-DD`.
 */
export function BsDateInput({
  name,
  defaultValue,
  bsEnabled,
  required = false,
  min,
  max,
  className = "inp",
  id,
  ariaLabel,
}: BsDateInputProps) {
  if (!bsEnabled) {
    return (
      <input
        id={id}
        type="date"
        name={name}
        defaultValue={parseAd(defaultValue)}
        required={required}
        min={min}
        max={max}
        className={className}
        aria-label={ariaLabel}
      />
    );
  }
  return (
    <BsPicker
      name={name}
      defaultValue={parseAd(defaultValue)}
      required={required}
      min={min}
      max={max}
      className={className}
      id={id}
      ariaLabel={ariaLabel}
    />
  );
}

function BsPicker({
  name,
  defaultValue,
  required,
  min,
  max,
  className,
  id,
  ariaLabel,
}: {
  name: string;
  defaultValue: string;
  required: boolean;
  min?: string;
  max?: string;
  className: string;
  id?: string;
  ariaLabel?: string;
}) {
  const initial = useMemo(() => {
    if (!defaultValue) return null;
    const converted = adToBs(defaultValue);
    return converted.ok ? converted.value : null;
  }, [defaultValue]);

  const [year, setYear] = useState(initial ? String(initial.year) : "");
  const [month, setMonth] = useState(initial ? String(initial.month) : "");
  const [day, setDay] = useState(initial ? String(initial.day) : "");
  const [touched, setTouched] = useState(false);

  const monthLength = useMemo(() => {
    const y = Number(year);
    const m = Number(month);
    if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) return 32;
    if (y < BS_MIN_YEAR || y > BS_MAX_YEAR) return 32;
    return getBsMonthLength(y, m);
  }, [year, month]);

  // Clamp the selected day to the selected BS month's length without an effect.
  const clampedDay = useMemo(() => {
    const d = Number(day);
    if (!Number.isInteger(d) || d < 1) return day;
    return d > monthLength ? String(monthLength) : day;
  }, [day, monthLength]);

  const result = useMemo(() => {
    if (!year || !month || !clampedDay) {
      return { ad: "", error: "" };
    }
    const converted = bsToAd({ year: Number(year), month: Number(month), day: Number(clampedDay) });
    if (!converted.ok) return { ad: "", error: converted.error };
    if (min && converted.value < min) {
      return { ad: converted.value, error: `Date cannot be before ${min} AD.` };
    }
    if (max && converted.value > max) {
      return { ad: converted.value, error: `Date cannot be after ${max} AD.` };
    }
    return { ad: converted.value, error: "" };
  }, [year, month, clampedDay, min, max]);

  const error = touched ? result.error : result.error ? result.error : "";
  const years = useMemo(() => {
    const list: number[] = [];
    for (let y = BS_MAX_YEAR; y >= BS_MIN_YEAR; y--) list.push(y);
    return list;
  }, []);
  const days = useMemo(() => Array.from({ length: monthLength }, (_, i) => i + 1), [monthLength]);

  return (
    <div className="min-w-0">
      <input type="hidden" name={name} value={result.ad} />
      <div className="grid grid-cols-3 gap-1.5">
        <select
          id={id}
          value={year}
          onChange={(e) => {
            setTouched(true);
            setYear(e.target.value);
          }}
          required={required}
          className={className}
          aria-label={`${ariaLabel ?? name} BS year`}
        >
          <option value="">BS year</option>
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <select
          value={month}
          onChange={(e) => {
            setTouched(true);
            setMonth(e.target.value);
          }}
          required={required}
          className={className}
          aria-label={`${ariaLabel ?? name} BS month`}
        >
          <option value="">Month</option>
          {BS_MONTHS_EN.map((label, index) => (
            <option key={label} value={index + 1}>{index + 1} — {label}</option>
          ))}
        </select>
        <select
          value={clampedDay}
          onChange={(e) => {
            setTouched(true);
            setDay(e.target.value);
          }}
          required={required}
          className={className}
          aria-label={`${ariaLabel ?? name} BS day`}
        >
          <option value="">Day</option>
          {days.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
      </div>
      {result.ad && !result.error ? (
        <p className="mt-1 text-[11px] text-muted">AD: {result.ad}</p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-1 text-[11px] font-semibold text-danger">{error}</p>
      ) : null}
    </div>
  );
}
