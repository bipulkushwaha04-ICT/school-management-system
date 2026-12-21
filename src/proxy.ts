import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isCrossOriginMutation } from "@/lib/request-security";

/**
 * Lightweight, optimistic guard only. Real authorization is enforced in
 * requirePlatformAdmin() / requireRole() on every server component, action
 * and route handler.
 *
 * Cross-origin browser mutations are rejected here with 403 before Next.js
 * processes a server action (which would otherwise surface as a 500).
 */
export function proxy(request: NextRequest) {
  if (isCrossOriginMutation(request)) {
    return new NextResponse("Forbidden", {
      status: 403,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  if (
    request.nextUrl.pathname.startsWith("/superadmin") &&
    !request.cookies.has("sms_session")
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(request.nextUrl.pathname)}`;
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|images/|.*\\..*).*)",
  ],
};
