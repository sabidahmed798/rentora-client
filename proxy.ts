import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { auth } from "@/lib/auth";

/**
 * Next 16's replacement for `middleware.ts`: runs before any `/dashboard`
 * route renders, so an unauthenticated visitor is redirected instead of
 * receiving a page shell that would then fail its own session check.
 *
 * Authentication lives here; each page still scopes its own data (owner rows
 * to the owner, admin listings to the admin) — a signed-in cookie alone must
 * never be treated as authorization for another account's records.
 */
export async function proxy(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session) {
    const login = new URL("/login", request.url);
    // Come back to where the visitor was headed once they have signed in.
    login.searchParams.set("redirect", request.nextUrl.pathname);
    return NextResponse.redirect(login);
  }

  // Admin pages manage the whole platform — non-admins get sent to their own
  // dashboard rather than being shown controls the backend would reject.
  if (
    request.nextUrl.pathname.startsWith("/dashboard/admin") &&
    (session.user as { role?: string }).role !== "admin"
  ) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: "/dashboard/:path*",
};
