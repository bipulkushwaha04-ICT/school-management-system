/** Best-effort client IP from Vercel/proxy headers. */
export function extractClientIp(h: Headers): string {
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  return (h.get("x-real-ip") ?? "unknown").trim().slice(0, 64);
}
