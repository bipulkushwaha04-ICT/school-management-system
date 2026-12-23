import { eq } from "drizzle-orm";
import { db } from "@/db";
import { platformSettings, settings as settingsTable } from "@/db/schema";

export const FEATURE_FLAG_KEYS = [
  "nepal_bs_calendar",
  "fee_concessions",
  "subscription_enforcement",
] as const;

export type FeatureFlagKey = (typeof FEATURE_FLAG_KEYS)[number];

/** Flags default to off until a platform admin enables them. */
const GLOBAL_DEFAULTS: Record<FeatureFlagKey, boolean> = {
  nepal_bs_calendar: false,
  fee_concessions: false,
  subscription_enforcement: false,
};

export function parseBooleanSetting(value: string | null | undefined, fallback = false): boolean {
  if (value === "true") return true;
  if (value === "false") return false;
  return fallback;
}

/** Tenant-scoped flag override key; school 1 keeps bare keys. */
export function tenantFlagKey(schoolId: number, key: FeatureFlagKey): string {
  return schoolId === 1 ? `flag_${key}` : `s${schoolId}:flag_${key}`;
}

async function readPlatformSetting(key: string): Promise<string | null> {
  const rows = await db
    .select({ value: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, key))
    .limit(1);
  return rows[0]?.value ?? null;
}

async function readTenantFlagOverride(schoolId: number, key: FeatureFlagKey): Promise<boolean | null> {
  const rows = await db
    .select({ value: settingsTable.value })
    .from(settingsTable)
    .where(eq(settingsTable.key, tenantFlagKey(schoolId, key)))
    .limit(1);
  const value = rows[0]?.value;
  if (value === "true") return true;
  if (value === "false") return false;
  return null;
}

/**
 * Resolve a feature flag. Optional tenant override wins over the global flag;
 * missing values default to false. Read per request (never cached across tenants).
 */
export async function isFeatureEnabled(key: FeatureFlagKey, schoolId?: number): Promise<boolean> {
  if (schoolId) {
    const override = await readTenantFlagOverride(schoolId, key);
    if (override !== null) return override;
  }
  const globalValue = await readPlatformSetting(key);
  return parseBooleanSetting(globalValue, GLOBAL_DEFAULTS[key]);
}

export async function getFeatureFlags(): Promise<Record<FeatureFlagKey, boolean>> {
  const rows = await db
    .select({ key: platformSettings.key, value: platformSettings.value })
    .from(platformSettings);
  const map = new Map(rows.map((row) => [row.key, row.value]));
  const out = {} as Record<FeatureFlagKey, boolean>;
  for (const key of FEATURE_FLAG_KEYS) {
    out[key] = parseBooleanSetting(map.get(key), GLOBAL_DEFAULTS[key]);
  }
  return out;
}

export async function getPlatformNumberSetting(key: string, fallback: number): Promise<number> {
  const raw = await readPlatformSetting(key);
  if (raw == null || raw.trim() === "") return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}
