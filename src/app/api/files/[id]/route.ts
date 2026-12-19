import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { promises as fs } from "fs";
import path from "path";
import { db } from "@/db";
import { notes, classSubjects, enrollments, parentChildren } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { currentSchoolId } from "@/lib/tenant";
import { isPlatformAdminUser } from "@/lib/platform-identity";
import { uploadContentType } from "@/lib/upload-policy";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };

function notFound() {
  return NextResponse.json({ error: "File not found." }, { status: 404, headers: noStore });
}

function safeDownloadName(name: string | null, ext: string): string {
  const raw = (name || `download${ext}`).replace(/[\r\n"\\/]/g, "_").trim().slice(0, 120);
  return raw || `download${ext}`;
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: noStore });
  if (isPlatformAdminUser(user)) return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: noStore });

  const noteId = Number((await params).id);
  if (!Number.isSafeInteger(noteId) || noteId <= 0) return notFound();

  const schoolId = await currentSchoolId();
  const [note] = await db
    .select()
    .from(notes)
    .where(and(eq(notes.id, noteId), eq(notes.schoolId, schoolId), eq(notes.type, "file")))
    .limit(1);
  if (!note?.url) return notFound();

  let allowed = false;
  if (user.role === "admin") {
    allowed = true;
  } else if (user.role === "teacher") {
    if (note.classId === null || note.uploadedById === user.id) {
      allowed = true;
    } else if (user.teacherId && note.classId) {
      const [assignment] = await db
        .select({ id: classSubjects.id })
        .from(classSubjects)
        .where(
          and(
            eq(classSubjects.teacherId, user.teacherId),
            eq(classSubjects.classId, note.classId),
            eq(classSubjects.schoolId, schoolId),
          ),
        )
        .limit(1);
      allowed = Boolean(assignment);
    }
  } else if (user.role === "student") {
    if (note.classId === null) {
      allowed = true;
    } else if (user.studentId && note.classId) {
      const conditions = [
        eq(enrollments.studentId, user.studentId),
        eq(enrollments.classId, note.classId),
        eq(enrollments.status, "active"),
        eq(enrollments.schoolId, schoolId),
      ];
      if (note.sectionId) conditions.push(eq(enrollments.sectionId, note.sectionId));
      const [enrollment] = await db
        .select({ id: enrollments.id })
        .from(enrollments)
        .where(and(...conditions))
        .limit(1);
      allowed = Boolean(enrollment);
    }
  } else if (user.role === "parent") {
    if (note.classId === null) {
      allowed = true;
    } else if (note.classId) {
      const conditions = [
        eq(enrollments.studentId, parentChildren.studentId),
        eq(enrollments.classId, note.classId),
        eq(enrollments.status, "active"),
        eq(enrollments.schoolId, schoolId),
      ];
      if (note.sectionId) conditions.push(eq(enrollments.sectionId, note.sectionId));
      const [link] = await db
        .select({ id: parentChildren.id })
        .from(parentChildren)
        .innerJoin(enrollments, and(...conditions))
        .where(and(eq(parentChildren.userId, user.id), eq(parentChildren.schoolId, schoolId)))
        .limit(1);
      allowed = Boolean(link);
    }
  }

  if (!allowed) return notFound();

  let buffer: Buffer | null = null;
  let ext = "";

  if (note.url.startsWith("/private-uploads/")) {
    const root = path.resolve(process.cwd(), "storage", "private-uploads");
    const full = path.resolve(root, note.url.slice("/private-uploads/".length));
    if (!full.startsWith(root + path.sep)) return notFound();
    ext = path.extname(full).toLowerCase();
    try {
      buffer = await fs.readFile(full);
    } catch {
      return notFound();
    }
  } else if (note.url.startsWith("/uploads/")) {
    // Legacy local uploads from before the private-storage change.
    const root = path.resolve(process.cwd(), "public");
    const full = path.resolve(root, `.${note.url}`);
    if (!full.startsWith(root + path.sep)) return notFound();
    ext = path.extname(full).toLowerCase();
    try {
      buffer = await fs.readFile(full);
    } catch {
      return notFound();
    }
  } else if (/^https:\/\/[^/]+\.public\.blob\.vercel-storage\.com\//.test(note.url)) {
    try {
      const res = await fetch(note.url, { cache: "no-store" });
      if (!res.ok) return notFound();
      ext = path.extname(new URL(note.url).pathname).toLowerCase();
      buffer = Buffer.from(await res.arrayBuffer());
    } catch {
      return notFound();
    }
  } else {
    return notFound();
  }

  if (!buffer) return notFound();
  const filename = safeDownloadName(note.fileName, ext);
  const headers = new Headers({
    "Content-Type": uploadContentType(ext),
    "Content-Length": String(buffer.length),
    "Content-Disposition": `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  return new Response(new Uint8Array(buffer), { status: 200, headers });
}
