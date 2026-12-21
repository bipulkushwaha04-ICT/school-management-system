import sharp, { type Metadata } from "sharp";
import {
  SCHOOL_LOGO_MAX_BYTES,
  SCHOOL_LOGO_MAX_DIMENSION,
  SCHOOL_LOGO_MIN_DIMENSION,
  SCHOOL_LOGO_TARGET_SIZE,
  logoFormatFromExtension,
  logoMimeForFormat,
} from "./school-logo";

export type LogoProcessResult =
  | { ok: true; buffer: Buffer; width: number; height: number }
  | { ok: false; error: string };

const SHARP_INPUT_OPTIONS = {
  limitInputPixels: SCHOOL_LOGO_MAX_DIMENSION * SCHOOL_LOGO_MAX_DIMENSION,
  animated: false,
  failOn: "error" as const,
};

/**
 * Validates actual image content (not just extension/MIME) and normalises the
 * logo to a 512×512 PNG. Non-square images are centred on a transparent canvas
 * so they keep their aspect ratio; EXIF orientation is applied; metadata is
 * stripped; re-encoding removes malformed/polyglot payloads.
 */
export async function processSchoolLogo(
  input: Buffer,
  extension: string,
): Promise<LogoProcessResult> {
  if (!input || input.length === 0) {
    return { ok: false, error: "The selected file is empty." };
  }
  if (input.length > SCHOOL_LOGO_MAX_BYTES) {
    return { ok: false, error: "Logo must be 2 MB or smaller." };
  }

  const expectedFormat = logoFormatFromExtension(extension);
  if (!expectedFormat) {
    return {
      ok: false,
      error: "Unsupported file format. Upload a PNG, JPG or WebP image.",
    };
  }

  let meta: Metadata;
  try {
    meta = await sharp(input, SHARP_INPUT_OPTIONS).metadata();
  } catch {
    return {
      ok: false,
      error:
        "The image is corrupted or is not a valid PNG, JPG or WebP file. Please choose another image.",
    };
  }

  const detected = meta.format;
  if (!detected || !logoMimeForFormat(detected)) {
    return {
      ok: false,
      error: "Unsupported image format. Upload a PNG, JPG or WebP image.",
    };
  }
  if (detected !== expectedFormat) {
    return {
      ok: false,
      error:
        "The file content does not match its extension. Upload a real PNG, JPG or WebP image.",
    };
  }
  if ((meta.pages ?? 1) > 1) {
    return {
      ok: false,
      error:
        "Animated images are not supported. Upload a static PNG, JPG or WebP logo.",
    };
  }

  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  if (
    width < SCHOOL_LOGO_MIN_DIMENSION ||
    height < SCHOOL_LOGO_MIN_DIMENSION
  ) {
    return {
      ok: false,
      error: `Image is too small (${width}×${height}px). Use at least ${SCHOOL_LOGO_MIN_DIMENSION}×${SCHOOL_LOGO_MIN_DIMENSION}px — 512×512px recommended.`,
    };
  }
  if (
    width > SCHOOL_LOGO_MAX_DIMENSION ||
    height > SCHOOL_LOGO_MAX_DIMENSION
  ) {
    return {
      ok: false,
      error: `Image is too large (${width}×${height}px). Maximum is ${SCHOOL_LOGO_MAX_DIMENSION}×${SCHOOL_LOGO_MAX_DIMENSION}px.`,
    };
  }

  try {
    const buffer = await sharp(input, SHARP_INPUT_OPTIONS)
      .rotate()
      .resize(SCHOOL_LOGO_TARGET_SIZE, SCHOOL_LOGO_TARGET_SIZE, {
        fit: "contain",
        background: { r: 255, g: 255, b: 255, alpha: 0 },
      })
      .png({ compressionLevel: 9, adaptiveFiltering: true })
      .toBuffer();

    return {
      ok: true,
      buffer,
      width: SCHOOL_LOGO_TARGET_SIZE,
      height: SCHOOL_LOGO_TARGET_SIZE,
    };
  } catch {
    return {
      ok: false,
      error:
        "The image could not be processed. Please upload a different PNG, JPG or WebP image.",
    };
  }
}
