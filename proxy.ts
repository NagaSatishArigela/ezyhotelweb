import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken } from "@/lib/session";

import { PORTAL_URL } from "@/lib/portal";

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get("pph_session")?.value;

  // /owner/* routes are removed — all owner operations happen in the partner
  // portal. Redirect there instead of to /register: an authenticated owner sent
  // to /register?intent=owner is re-redirected back to /owner/* → infinite loop.
  if (pathname === "/owner" || pathname.startsWith("/owner/") || pathname === "/owner-auth") {
    return NextResponse.redirect(new URL("/list-property", PORTAL_URL));
  }

  // All other protected routes — any authenticated guest user
  const loginUrl = new URL("/login", req.url);
  loginUrl.searchParams.set("redirect", req.nextUrl.pathname + req.nextUrl.search);
  // An expired access cookie with a live refresh cookie is still a session: the page
  // refreshes it on load, so only send the guest to log in when neither is there.
  const hasRefresh = Boolean(req.cookies.get("pph_refresh")?.value);
  if (!token) return hasRefresh ? NextResponse.next() : NextResponse.redirect(loginUrl);
  const valid = await verifyAccessToken(token);
  if (!valid && hasRefresh) {
    const res = NextResponse.next();
    res.cookies.delete("pph_session");
    return res;
  }
  if (!valid) {
    const res = NextResponse.redirect(loginUrl);
    res.cookies.delete("pph_session");
    return res;
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/owner/:path*",
    "/owner-auth",
    "/profile",
    "/profile/:path*",
  ],
};
