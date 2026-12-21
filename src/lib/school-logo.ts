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

const UUID_PNG_PATTERN =
  "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.png";
const LOCAL_LOGO_RE = new RegExp(`^/api/school-logo/(\\d+)/${UUID_PNG_PATTERN}$`);
const STATIC_LOGO_RE = /^\/images\/[A-Za-z0-9._-]+\.(?:png|jpe?g|webp)$/i;
const BLOB_LOGO_RE = new RegExp(
  `^https://[a-z0-9-]+\\.public\\.blob\\.vercel-storage\\.com/school-logos/school-(\\d+)/${UUID_PNG_PATTERN}$`,
  "i",
);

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
 * Only render logo URLs that are managed school-logo assets or local static
 * images. Blocks arbitrary HTTPS pages (e.g. social-media share links),
 * javascript:, data: and protocol-relative values from reaching an <img>.
 * Pass allowBlobPreview for the local object-URL preview in the uploader.
 */
export function safeSchoolLogoUrl(
  raw: string | null | undefined,
  options?: { allowBlobPreview?: boolean },
): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value || value.length > 2048) return null;
  if (/[\u0000-\u001f\u007f\s"'<>]/.test(value)) return null;

  if (options?.allowBlobPreview && /^blob:https?:\/\/[^\s]+$/i.test(value)) {
    return value;
  }

  if (
    LOCAL_LOGO_RE.test(value) ||
    STATIC_LOGO_RE.test(value) ||
    BLOB_LOGO_RE.test(value)
  ) {
    return value;
  }

  return null;
}

/** Stricter server-side check: the managed logo must belong to this school. */
export function isAllowedSchoolLogoUrl(
  raw: string | null | undefined,
  schoolId: number,
): boolean {
  if (!raw || !Number.isSafeInteger(schoolId) || schoolId <= 0) return false;
  const value = raw.trim();
  if (!value || value.length > 2048) return false;
  if (STATIC_LOGO_RE.test(value)) return true;

  const local = LOCAL_LOGO_RE.exec(value);
  if (local) return Number(local[1]) === schoolId;

  const blob = BLOB_LOGO_RE.exec(value);
  if (blob) return Number(blob[1]) === schoolId;

  return false;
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
