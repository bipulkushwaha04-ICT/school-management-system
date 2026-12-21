import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";

const {
  validateLogoFileBasics,
  safeSchoolLogoUrl,
  managedLogoLocalFile,
  managedLogoBlobPath,
  isManagedSchoolLogoUrl,
} = await import("../src/lib/school-logo");
const { processSchoolLogo } = await import("../src/lib/logo-image");

const UUID = "123e4567-e89b-12d3-a456-426614174000";

test("validateLogoFileBasics enforces size and format hints", () => {
  assert.equal(validateLogoFileBasics({ name: "logo.png", type: "image/png", size: 1024 }), null);
  assert.equal(validateLogoFileBasics({ name: "logo.jpg", type: "image/jpeg", size: 1024 }), null);
  assert.equal(validateLogoFileBasics({ name: "logo.webp", type: "image/webp", size: 1024 }), null);
  assert.match(validateLogoFileBasics({ name: "logo.png", type: "image/png", size: 0 }) ?? "", /empty/i);
  assert.match(
    validateLogoFileBasics({ name: "logo.png", type: "image/png", size: 2 * 1024 * 1024 + 1 }) ?? "",
    /2 MB/,
  );
  assert.match(validateLogoFileBasics({ name: "logo.svg", type: "image/svg+xml", size: 100 }) ?? "", /Unsupported/i);
  assert.match(validateLogoFileBasics({ name: "logo.gif", type: "image/gif", size: 100 }) ?? "", /Unsupported/i);
  assert.match(validateLogoFileBasics({ name: "logo.png", type: "application/pdf", size: 100 }) ?? "", /Unsupported image type/i);
});

test("safeSchoolLogoUrl allows only managed/static logos and blocks external pages", () => {
  const local = `/api/school-logo/1/${UUID}.png`;
  assert.equal(safeSchoolLogoUrl(local), local);
  const blob = `https://abc.public.blob.vercel-storage.com/school-logos/school-1/${UUID}.png`;
  assert.equal(safeSchoolLogoUrl(blob), blob);
  assert.equal(safeSchoolLogoUrl("/images/emblem.png"), "/images/emblem.png");
  assert.equal(safeSchoolLogoUrl("https://www.facebook.com/share/1CcKuJY8Ui/"), null);
  assert.equal(safeSchoolLogoUrl("https://example.com/logo.png"), null);
  assert.equal(safeSchoolLogoUrl("https://abc.public.blob.vercel-storage.com/other/logo.png"), null);
  assert.equal(safeSchoolLogoUrl("/api/school-logo/1/logo.png"), null);
  assert.equal(safeSchoolLogoUrl("javascript:alert(1)"), null);
  assert.equal(safeSchoolLogoUrl("data:image/png;base64,AAAA"), null);
  assert.equal(safeSchoolLogoUrl("//evil.example/logo.png"), null);
  assert.equal(safeSchoolLogoUrl("/\\evil.example/logo.png"), null);
  assert.equal(safeSchoolLogoUrl("http://example.com/logo.png"), null);
  assert.equal(safeSchoolLogoUrl("/bad path.png"), null);
  assert.equal(safeSchoolLogoUrl("blob:http://localhost:3000/abc"), null);
  assert.equal(
    safeSchoolLogoUrl("blob:http://localhost:3000/abc", { allowBlobPreview: true }),
    "blob:http://localhost:3000/abc",
  );
  assert.equal(safeSchoolLogoUrl(""), null);
  assert.equal(safeSchoolLogoUrl(null), null);
});

test("managed logo helpers only accept the owning school's assets", () => {
  const local = `/api/school-logo/7/${UUID}.png`;
  assert.equal(managedLogoLocalFile(local, 7), `${UUID}.png`);
  assert.equal(managedLogoLocalFile(local, 8), null);
  assert.equal(managedLogoLocalFile(`/api/school-logo/7/../${UUID}.png`, 7), null);
  assert.equal(isManagedSchoolLogoUrl(local, 7), true);
  assert.equal(isManagedSchoolLogoUrl(local, 8), false);

  const blob = `https://store.public.blob.vercel-storage.com/school-logos/school-7/${UUID}.png`;
  assert.equal(managedLogoBlobPath(blob, 7), `/school-logos/school-7/${UUID}.png`);
  assert.equal(managedLogoBlobPath(blob, 8), null);
  assert.equal(
    managedLogoBlobPath(`https://evil.example/school-logos/school-7/${UUID}.png`, 7),
    null,
  );
  assert.equal(
    managedLogoBlobPath(`https://store.public.blob.vercel-storage.com/school-logos/school-7/../../x.png`, 7),
    null,
  );
  assert.equal(isManagedSchoolLogoUrl(blob, 7), true);
  assert.equal(isManagedSchoolLogoUrl(blob, 8), false);
  assert.equal(isManagedSchoolLogoUrl("https://example.com/logo.png", 7), false);
});

test("processSchoolLogo normalises PNG, JPEG and WebP to a 512 square PNG", async () => {
  const png = await sharp({
    create: { width: 512, height: 256, channels: 4, background: { r: 15, g: 81, b: 56, alpha: 0.5 } },
  })
    .png()
    .toBuffer();
  const jpg = await sharp({
    create: { width: 128, height: 128, channels: 3, background: { r: 213, g: 138, b: 42 } },
  })
    .jpeg()
    .toBuffer();
  const webp = await sharp({
    create: { width: 100, height: 100, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 0 } },
  })
    .webp()
    .toBuffer();

  for (const [buffer, ext] of [
    [png, ".png"],
    [jpg, ".jpg"],
    [webp, ".webp"],
  ] as const) {
    const result = await processSchoolLogo(buffer, ext);
    assert.equal(result.ok, true, `${ext} should be accepted`);
    if (!result.ok) continue;
    const meta = await sharp(result.buffer).metadata();
    assert.equal(meta.format, "png");
    assert.equal(meta.width, 512);
    assert.equal(meta.height, 512);
    assert.equal(meta.pages ?? 1, 1);
  }
});

test("processSchoolLogo rejects oversized, unsupported, mismatched, corrupted and tiny images", async () => {
  const png = await sharp({
    create: { width: 128, height: 128, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } },
  })
    .png()
    .toBuffer();

  const tooBig = await processSchoolLogo(Buffer.alloc(2 * 1024 * 1024 + 1), ".png");
  assert.equal(tooBig.ok, false);
  assert.match(!tooBig.ok ? tooBig.error : "", /2 MB/);

  const unsupported = await processSchoolLogo(png, ".gif");
  assert.equal(unsupported.ok, false);
  assert.match(!unsupported.ok ? unsupported.error : "", /Unsupported/i);

  const mismatch = await processSchoolLogo(png, ".jpg");
  assert.equal(mismatch.ok, false);
  assert.match(!mismatch.ok ? mismatch.error : "", /does not match/i);

  const corrupted = await processSchoolLogo(Buffer.from("not a real image"), ".png");
  assert.equal(corrupted.ok, false);
  assert.match(!corrupted.ok ? corrupted.error : "", /corrupted/i);

  const tiny = await sharp({
    create: { width: 32, height: 32, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } },
  })
    .png()
    .toBuffer();
  const tooSmall = await processSchoolLogo(tiny, ".png");
  assert.equal(tooSmall.ok, false);
  assert.match(!tooSmall.ok ? tooSmall.error : "", /too small/i);

  const wide = await sharp({
    create: { width: 4100, height: 80, channels: 3, background: { r: 0, g: 0, b: 0 } },
  })
    .png()
    .toBuffer();
  const tooWide = await processSchoolLogo(wide, ".png");
  assert.equal(tooWide.ok, false);
  assert.match(!tooWide.ok ? tooWide.error : "", /too large/i);
});
