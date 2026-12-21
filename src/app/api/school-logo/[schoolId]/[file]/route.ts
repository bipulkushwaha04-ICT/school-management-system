import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";

export const dynamic = "force-dynamic";

const UUID_PNG_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$/;

function notFound() {
  return new NextResponse("Not found", {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });
}

/**
 * Serves locally stored, server-normalised school logos. Only UUID-named PNG
 * files inside the school's own folder are reachable, and no private school
 * documents live under storage/school-logos.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ schoolId: string; file: string }> },
) {
  const { schoolId: rawSchoolId, file } = await params;
  const schoolId = Number(rawSchoolId);

  if (
    !Number.isSafeInteger(schoolId) ||
    schoolId <= 0 ||
    !UUID_PNG_RE.test(file)
  ) {
    return notFound();
  }

  const root = path.resolve(
    process.cwd(),
    "storage",
    "school-logos",
    `school-${schoolId}`,
  );
  const full = path.resolve(root, file);
  if (!full.startsWith(root + path.sep)) {
    return notFound();
  }

  try {
    const buffer = await fs.readFile(full);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Content-Length": String(buffer.length),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": `inline; filename="school-logo-${schoolId}.png"`,
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  } catch {
    return notFound();
  }
}
