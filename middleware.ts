import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/auth.config";

const { auth } = NextAuth(authConfig);

const PUBLIC_PATHS = ["/sign-in", "/set-password", "/setup", "/api/auth"];

// Keeps signed-out visitors off every route by default, including new ones.
// Pages and API routes still check role and organization themselves.
export default auth((request) => {
  const { pathname, search } = request.nextUrl;

  if (request.auth || PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))) {
    return NextResponse.next();
  }

  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const signInUrl = new URL("/sign-in", request.nextUrl);
  if (pathname !== "/") {
    signInUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
  }
  return NextResponse.redirect(signInUrl);
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
