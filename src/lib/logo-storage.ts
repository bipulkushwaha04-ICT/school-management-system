import "server-only";
import crypto from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { del, put } from "@vercel/blob";
import { managedLogoBlobPath, managedLogoLocalFile } from "./school-logo";

const BLOB_PREFIX = "school-logos";

function localRoot() {
  return path.resolve(process.cwd(), "storage", "school-logos");
}

/**
 * Stores a normalised PNG logo. Production uses the existing Vercel Blob
 * integration; local development stores files outside public/ and serves
 * them through the read-only /api/school-logo/[schoolId]/[file] route.
 */
export async function saveSchoolLogoFile(
  schoolId: number,
  buffer: Buffer,
): Promise<string> {
  if (!Number.isSafeInteger(schoolId) || schoolId <= 0) {
    throw new Error("INVALID_SCHOOL");
  }

  const folder = `school-${schoolId}`;
  const fileName = `${crypto.randomUUID()}.png`;

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(`${BLOB_PREFIX}/${folder}/${fileName}`, buffer, {
      access: "public",
      contentType: "image/png",
      addRandomSuffix: false,
    });
    return blob.url;
  }

  if (process.env.VERCEL) {
    throw new Error("LOGO_STORAGE_NOT_CONFIGURED");
  }

  const dir = path.join(localRoot(), folder);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, fileName), buffer, { mode: 0o644 });
  return `/api/school-logo/${schoolId}/${fileName}`;
}

/**
 * Deletes a previously managed logo only when it provably belongs to this
 * school. Legacy or third-party URLs are never fetched or deleted.
 */
export async function deleteSchoolLogoFile(
  logoUrl: string | null | undefined,
  schoolId: number,
): Promise<void> {
  if (!logoUrl) return;

  const localFile = managedLogoLocalFile(logoUrl, schoolId);
  if (localFile) {
    const dir = path.resolve(localRoot(), `school-${schoolId}`);
    const full = path.resolve(dir, localFile);
    if (!full.startsWith(dir + path.sep)) return;
    try {
      await fs.unlink(full);
    } catch {
      // Already removed or never written — nothing else to clean up.
    }
    return;
  }

  const blobPath = managedLogoBlobPath(logoUrl, schoolId);
  if (blobPath && process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      await del(logoUrl);
    } catch (error) {
      console.error("Failed to delete previous school logo blob", error);
    }
  }
}
