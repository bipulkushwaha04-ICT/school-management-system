import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import path from "path";
import { db } from "@/db";
import { schools, settings as settingsTable } from "@/db/schema";
import { getSessionUser, logAudit } from "@/lib/auth";
import { isSameOriginRequest } from "@/lib/request-security";
import { consumeRateLimit } from "@/lib/rate-limit";
import { settingKey } from "@/lib/grading";
import {
  SCHOOL_LOGO_MAX_BYTES,
  validateLogoFileBasics,
} from "@/lib/school-logo";
import { processSchoolLogo } from "@/lib/logo-image";
import { deleteSchoolLogoFile, saveSchoolLogoFile } from "@/lib/logo-storage";
import { getWriteBlockReason } from "@/lib/subscriptions";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 10 * 60 * 1000;

function jsonError(message: string, status: number, extraHeaders: Record<string, string> = {}) {
  return NextResponse.json(
    { error: message },
    { status, headers: { ...noStore, ...extraHeaders } },
  );
}

type SessionUser = NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;

async function authorizeSchoolAdmin(): Promise<
  { user: SessionUser; schoolId: number } | { response: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) {
    return { response: jsonError("Unauthorized", 401) };
  }
  if (user.role !== "admin") {
    await logAudit(
      user.id,
      "Unauthorized access attempt",
      "school-logo",
      undefined,
      `role=${user.role} required=admin`,
    );
    return {
      response: jsonError(
        "Only school administrators can manage the school logo.",
        403,
      ),
    };
  }
  const schoolId = user.schoolId ?? 1;
  return { user, schoolId };
}

async function checkRateLimit(userId: number) {
  const result = await consumeRateLimit(`logo:${userId}`, RATE_LIMIT, RATE_WINDOW_MS);
  if (result.allowed) return null;
  return jsonError(
    "Too many logo changes. Please wait a few minutes and try again.",
    429,
    { "Retry-After": String(result.retryAfterSeconds) },
  );
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return jsonError("Forbidden", 403);
  }

  const contentLength = Number(req.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > SCHOOL_LOGO_MAX_BYTES + 512 * 1024) {
    return jsonError("Logo must be 2 MB or smaller.", 413);
  }

  const auth = await authorizeSchoolAdmin();
  if ("response" in auth) return auth.response;
  const { user, schoolId } = auth;

  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) return jsonError(blocked, 403);

  const limited = await checkRateLimit(user.id);
  if (limited) return limited;

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return jsonError("Could not read the uploaded file. Please try again.", 400);
  }

  const file = formData.get("file");
  if (!file || !(file instanceof File)) {
    return jsonError("Choose a logo image to upload.", 400);
  }

  const basicsError = validateLogoFileBasics({
    name: file.name,
    type: file.type,
    size: file.size,
  });
  if (basicsError) {
    return jsonError(basicsError, file.size > SCHOOL_LOGO_MAX_BYTES ? 413 : 400);
  }

  const ext = path.extname(file.name).toLowerCase();
  const buffer = Buffer.from(await file.arrayBuffer());
  const processed = await processSchoolLogo(buffer, ext);
  if (!processed.ok) {
    return jsonError(processed.error, 400);
  }

  const [school] = await db
    .select({ id: schools.id, logoUrl: schools.logoUrl })
    .from(schools)
    .where(eq(schools.id, schoolId))
    .limit(1);
  if (!school) {
    return jsonError("School account not found.", 404);
  }

  const logoSettingKey = settingKey(schoolId, "school_logo");
  const [oldSetting] = await db
    .select({ value: settingsTable.value })
    .from(settingsTable)
    .where(eq(settingsTable.key, logoSettingKey))
    .limit(1);

  let newLogoUrl: string;
  try {
    newLogoUrl = await saveSchoolLogoFile(schoolId, processed.buffer);
  } catch (error) {
    if (error instanceof Error && error.message === "LOGO_STORAGE_NOT_CONFIGURED") {
      return jsonError(
        "Logo storage is not configured. Connect a Vercel Blob store (BLOB_READ_WRITE_TOKEN) to enable uploads.",
        503,
      );
    }
    console.error("School logo storage failed", error);
    return jsonError("Could not store the logo. Please try again.", 500);
  }

  try {
    await db
      .update(schools)
      .set({ logoUrl: newLogoUrl, updatedAt: new Date() })
      .where(eq(schools.id, schoolId));
    await db
      .insert(settingsTable)
      .values({ key: logoSettingKey, value: newLogoUrl })
      .onConflictDoUpdate({
        target: settingsTable.key,
        set: { value: newLogoUrl },
      });
  } catch (error) {
    console.error("School logo database update failed", error);
    await deleteSchoolLogoFile(newLogoUrl, schoolId);
    return jsonError("Could not save the logo. Please try again.", 500);
  }

  const previousUrls = new Set(
    [school.logoUrl, oldSetting?.value].filter(
      (value): value is string => Boolean(value) && value !== newLogoUrl,
    ),
  );
  for (const previousUrl of previousUrls) {
    await deleteSchoolLogoFile(previousUrl, schoolId);
  }

  await logAudit(
    user.id,
    "Updated school logo",
    "school",
    schoolId,
    "Uploaded a new school logo",
    schoolId,
  );

  return NextResponse.json(
    { ok: true, logoUrl: newLogoUrl },
    { headers: noStore },
  );
}

export async function DELETE(req: Request) {
  if (!isSameOriginRequest(req)) {
    return jsonError("Forbidden", 403);
  }

  const auth = await authorizeSchoolAdmin();
  if ("response" in auth) return auth.response;
  const { user, schoolId } = auth;

  const blocked = await getWriteBlockReason(schoolId, user);
  if (blocked) return jsonError(blocked, 403);

  const limited = await checkRateLimit(user.id);
  if (limited) return limited;

  const [school] = await db
    .select({ id: schools.id, logoUrl: schools.logoUrl })
    .from(schools)
    .where(eq(schools.id, schoolId))
    .limit(1);
  if (!school) {
    return jsonError("School account not found.", 404);
  }

  const logoSettingKey = settingKey(schoolId, "school_logo");
  const [oldSetting] = await db
    .select({ value: settingsTable.value })
    .from(settingsTable)
    .where(eq(settingsTable.key, logoSettingKey))
    .limit(1);

  try {
    await db
      .update(schools)
      .set({ logoUrl: null, updatedAt: new Date() })
      .where(eq(schools.id, schoolId));
    await db
      .insert(settingsTable)
      .values({ key: logoSettingKey, value: "" })
      .onConflictDoUpdate({
        target: settingsTable.key,
        set: { value: "" },
      });
  } catch (error) {
    console.error("School logo removal failed", error);
    return jsonError("Could not remove the logo. Please try again.", 500);
  }

  const previousUrls = new Set(
    [school.logoUrl, oldSetting?.value].filter(
      (value): value is string => Boolean(value),
    ),
  );
  for (const previousUrl of previousUrls) {
    await deleteSchoolLogoFile(previousUrl, schoolId);
  }

  await logAudit(
    user.id,
    "Removed school logo",
    "school",
    schoolId,
    "Reverted to the default school icon",
    schoolId,
  );

  return NextResponse.json({ ok: true, logoUrl: null }, { headers: noStore });
}
