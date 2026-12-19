import "server-only";
import { sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { extractClientIp } from "@/lib/client-ip";

export { extractClientIp };

export async function getClientIp(): Promise<string> {
  return extractClientIp(await headers());
}

export type RateLimitResult = {
  allowed: boolean;
  count: number;
  limit: number;
  retryAfterSeconds: number;
};

/**
 * Atomic fixed-window counter backed by PostgreSQL. Works across serverless
 * instances, unlike an in-memory map. Keys are caller-controlled prefixes only.
 */
export async function consumeRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitResult> {
  const safeKey = key.slice(0, 200);
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowMs);
  const result = await db.execute(sql`
    INSERT INTO rate_limits ("key", "count", "reset_at")
    VALUES (${safeKey}, 1, ${resetAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN rate_limits."reset_at" <= ${now} THEN 1
        ELSE rate_limits."count" + 1
      END,
      "reset_at" = CASE
        WHEN rate_limits."reset_at" <= ${now} THEN ${resetAt}
        ELSE rate_limits."reset_at"
      END
    RETURNING "count", "reset_at"
  `);
  const row = ((result as unknown as { rows?: Record<string, unknown>[] }).rows ?? [])[0] as
    | { count?: number | string; reset_at?: string | Date }
    | undefined;
  const count = Number(row?.count ?? 1);
  const resetTime = row?.reset_at ? new Date(row.reset_at).getTime() : resetAt.getTime();
  return {
    allowed: count <= limit,
    count,
    limit,
    retryAfterSeconds: Math.max(1, Math.ceil((resetTime - now.getTime()) / 1000)),
  };
}

export async function resetRateLimit(key: string): Promise<void> {
  const safeKey = key.slice(0, 200);
  await db.execute(sql`DELETE FROM rate_limits WHERE "key" = ${safeKey}`);
}
