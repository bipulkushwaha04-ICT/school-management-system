import type { PoolConfig } from "pg";

/**
 * `pg` warns when sslmode is left in the URL because future versions change
 * how `prefer`, `require` and `verify-ca` are interpreted. Strip it from the
 * connection string and translate it into an explicit `ssl` option instead.
 *
 * The current pg behaviour treats prefer/require/verify-ca as verify-full, so
 * keeping `rejectUnauthorized: true` preserves the existing security level.
 */
export function pgPoolConfig(
  connectionString: string | undefined = process.env.DATABASE_URL,
): PoolConfig {
  if (!connectionString) return {};

  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    return { connectionString };
  }

  const sslmode = url.searchParams.get("sslmode")?.toLowerCase();
  if (!sslmode) return { connectionString };

  url.searchParams.delete("sslmode");

  const ssl =
    sslmode === "disable"
      ? false
      : sslmode === "no-verify"
        ? { rejectUnauthorized: false }
        : { rejectUnauthorized: true };

  return { connectionString: url.toString(), ssl };
}
