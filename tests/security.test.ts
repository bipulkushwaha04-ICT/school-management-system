import assert from "node:assert/strict";
import test from "node:test";

const { safeNextPath } = await import("../src/lib/safe-redirect");
const { extractClientIp } = await import("../src/lib/client-ip");
const { isSameOriginRequest } = await import("../src/lib/request-security");
const { ALLOWED_UPLOAD_EXTENSIONS, uploadContentType } = await import("../src/lib/upload-policy");
const { isPlatformAdminUser } = await import("../src/lib/platform-identity");

test("safeNextPath allows internal paths only", () => {
  assert.equal(safeNextPath("/dashboard"), "/dashboard");
  assert.equal(safeNextPath("/superadmin/schools?x=1"), "/superadmin/schools?x=1");
  assert.equal(safeNextPath("https://evil.example"), null);
  assert.equal(safeNextPath("//evil.example"), null);
  assert.equal(safeNextPath("/\\evil.example"), null);
  assert.equal(safeNextPath("/path\r\nSet-Cookie: x=1"), null);
  assert.equal(safeNextPath(""), null);
  assert.equal(safeNextPath(null), null);
});

test("extractClientIp uses the first forwarded address", () => {
  assert.equal(extractClientIp(new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" })), "203.0.113.9");
  assert.equal(extractClientIp(new Headers({ "x-real-ip": "198.51.100.7" })), "198.51.100.7");
  assert.equal(extractClientIp(new Headers()), "unknown");
});

test("isSameOriginRequest rejects cross-site browser origins", () => {
  const same = new Request("https://app.example/api/upload", {
    method: "POST",
    headers: { host: "app.example", origin: "https://app.example" },
  });
  assert.equal(isSameOriginRequest(same), true);

  const cross = new Request("https://app.example/api/upload", {
    method: "POST",
    headers: { host: "app.example", origin: "https://evil.example" },
  });
  assert.equal(isSameOriginRequest(cross), false);

  const nonBrowser = new Request("https://app.example/api/upload", { method: "POST" });
  assert.equal(isSameOriginRequest(nonBrowser), true);
});

test("upload policy rejects active content types", () => {
  assert.equal(ALLOWED_UPLOAD_EXTENSIONS.includes(".svg"), false);
  assert.equal(ALLOWED_UPLOAD_EXTENSIONS.includes(".html"), false);
  assert.equal(ALLOWED_UPLOAD_EXTENSIONS.includes(".js"), false);
  assert.equal(uploadContentType(".pdf"), "application/pdf");
  assert.equal(uploadContentType(".png"), "image/png");
  assert.equal(uploadContentType(".txt"), "text/plain; charset=utf-8");
  assert.equal(uploadContentType(".exe"), "application/octet-stream");
});

test("platform owner requires id 1, admin role, and configured email", () => {
  const previous = process.env.SUPERADMIN_EMAIL;
  process.env.SUPERADMIN_EMAIL = "owner@example.com";
  try {
    assert.equal(isPlatformAdminUser({ id: 1, email: "owner@example.com", role: "admin" }), true);
    assert.equal(isPlatformAdminUser({ id: 1, email: "OWNER@example.com", role: "admin" }), true);
    assert.equal(isPlatformAdminUser({ id: 2, email: "owner@example.com", role: "admin" }), false);
    assert.equal(isPlatformAdminUser({ id: 1, email: "owner@example.com", role: "teacher" }), false);
    assert.equal(isPlatformAdminUser({ id: 1, email: "other@example.com", role: "admin" }), false);
    assert.equal(isPlatformAdminUser(null), false);
  } finally {
    if (previous === undefined) delete process.env.SUPERADMIN_EMAIL;
    else process.env.SUPERADMIN_EMAIL = previous;
  }
});
