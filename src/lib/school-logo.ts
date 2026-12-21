/**
 * Shared (client + server) school logo rules and URL helpers.
 * Actual image validation happens on the server with sharp in logo-image.ts.
 */

export const SCHOOL_LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const SCHOOL_LOGO_MIN_DIMENSION = 64;
export const SCHOOL_LOGO_MAX_DIMENSION = 4096;
export const SCHOOL_LOGO_TARGET_SIZE = 512;

export const SCHOOL_LOGO_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

export const SCHOOL_LOGO_INPUT_ACCEPT =
  ".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp";

export type LogoFormat = "png" | "jpeg" | "webp";

const EXT_TO_FORMAT: Record<string, LogoFormat> = {
  ".png": "png",
  ".jpg": "jpeg",
  ".jpeg": "jpeg",
  ".webp": "webp",
};

const FORMAT_TO_MIME: Record<LogoFormat, string> = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

const UUID_PNG_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$/;

export function logoFormatFromExtension(ext: string): LogoFormat | null {
  return EXT_TO_FORMAT[ext.trim().toLowerCase()] ?? null;
}

export function logoMimeForFormat(format: string): string | null {
  return FORMAT_TO_MIME[format as LogoFormat] ?? null;
}

/**
 * Fast pre-checks before decoding the image. The server still verifies the
 * actual bytes, format and dimensions; extensions and MIME types are hints only.
 */
export function validateLogoFileBasics(file: {
  name?: string | null;
  type?: string | null;
  size: number;
}): string | null {
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return "The selected file is empty.";
  }
  if (file.size > SCHOOL_LOGO_MAX_BYTES) {
    return "Logo must be 2 MB or smaller.";
  }

  const name = (file.name ?? "").trim();
  const ext = name.includes(".") ? `.${name.split(".").pop()!.toLowerCase()}` : "";
  if (!logoFormatFromExtension(ext)) {
    return "Unsupported file format. Upload a PNG, JPG or WebP image.";
  }

  const mime = (file.type ?? "").trim().toLowerCase();
  if (
    mime &&
    mime !== "application/octet-stream" &&
    !(SCHOOL_LOGO_MIME_TYPES as readonly string[]).includes(mime)
  ) {
    return "Unsupported image type. Upload a PNG, JPG or WebP image.";
  }

  return null;
}

/**
 * Only render logo URLs that are site-relative or HTTPS. Blocks javascript:,
 * data: and protocol-relative values from ever reaching an <img> tag.
 */
export function safeSchoolLogoUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value || value.length > 2048) return null;
  if (/[\u0000-\u001f\u007f\s"'<>]/.test(value)) return null;

  if (value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")) {
    return value;
  }

  if (/^https:\/\//i.test(value)) {
    try {
      const parsed = new URL(value);
      return parsed.protocol === "https:" ? parsed.href : null;
    } catch {
      return null;
    }
  }

  return null;
}

/** Filename for a locally stored logo served by /api/school-logo/[schoolId]/[file]. */
export function managedLogoLocalFile(
  url: string | null | undefined,
  schoolId: number,
): string | null {
  if (!url || !Number.isSafeInteger(schoolId) || schoolId <= 0) return null;
  const prefix = `/api/school-logo/${schoolId}/`;
  if (!url.startsWith(prefix)) return null;
  const file = url.slice(prefix.length);
  return UUID_PNG_RE.test(file) ? file : null;
}

/** Blob pathname for a Vercel Blob logo owned by this school, or null. */
export function managedLogoBlobPath(
  url: string | null | undefined,
  schoolId: number,
): string | null {
  if (!url || !Number.isSafeInteger(schoolId) || schoolId <= 0) return null;
  try {
    const parsed = new URL(url);
    if (
      parsed.protocol !== "https:" ||
      !parsed.hostname.endsWith(".public.blob.vercel-storage.com")
    ) {
      return null;
    }
    const prefix = `/school-logos/school-${schoolId}/`;
    if (!parsed.pathname.startsWith(prefix)) return null;
    const file = parsed.pathname.slice(prefix.length);
    return UUID_PNG_RE.test(file) ? parsed.pathname : null;
  } catch {
    return null;
  }
}

export function isManagedSchoolLogoUrl(
  url: string | null | undefined,
  schoolId: number,
): boolean {
  return Boolean(
    managedLogoLocalFile(url, schoolId) || managedLogoBlobPath(url, schoolId),
  );
}
