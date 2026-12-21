/** Rejects cross-site browser POSTs to cookie-authenticated API routes. */
export function isSameOriginRequest(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser client (curl/server) or same-origin GET
  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || req.headers.get("host");
  if (!host) return false;
  try {
    const parsed = new URL(origin);
    return (parsed.protocol === "https:" || parsed.protocol === "http:") && parsed.host === host;
  } catch {
    return false;
  }
}

/**
 * Detects cross-origin browser mutations (server actions, forms, fetch POSTs)
 * so the proxy can return a clean 403 instead of letting Next.js throw a 500.
 * Non-browser requests without Origin are allowed (CSRF is a browser threat).
 */
export function isCrossOriginMutation(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return false;

  const fetchSite = req.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite === "cross-site") return true;

  const origin = req.headers.get("origin");
  if (!origin) return false;
  if (origin === "null") return true;

  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || req.headers.get("host");
  if (!host) return true;
  try {
    const parsed = new URL(origin);
    return !(
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      parsed.host === host
    );
  } catch {
    return true;
  }
}
