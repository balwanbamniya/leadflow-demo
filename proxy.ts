import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/customer-portal",
  "/leads",
  "/inbox",
  "/tasks",
  "/customers",
  "/appointments",
  "/quotes",
  "/invoices",
  "/payments",
  "/activity",
  "/settings",
  "/staff",
];

const isProtected = (pathname: string) =>
  PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

/** Sites allowed to frame the booking/quote widgets; "*" when not configured. */
function frameAncestors() {
  const origins = (process.env.EMBED_ALLOWED_ORIGINS ?? "")
    .split(/[\s,]+/)
    .filter(Boolean);
  return origins.length ? `'self' ${origins.join(" ")}` : "*";
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/embed/")) {
    const response = NextResponse.next();
    response.headers.set(
      "Content-Security-Policy",
      `frame-ancestors ${frameAncestors()}`,
    );
    return response;
  }

  // Serve the business storefront at the root URL alongside /site/*.
  if (pathname === "/") {
    return NextResponse.rewrite(new URL("/site", request.url));
  }

  if (isProtected(pathname) && !getSessionCookie(request)) {
    const login = new URL("/login", request.url);
    login.searchParams.set(
      "next",
      request.nextUrl.pathname + request.nextUrl.search,
    );
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/embed/:path*",
    "/dashboard/:path*",
    "/customer-portal/:path*",
    "/leads/:path*",
    "/inbox/:path*",
    "/tasks/:path*",
    "/customers/:path*",
    "/appointments/:path*",
    "/quotes/:path*",
    "/invoices/:path*",
    "/payments/:path*",
    "/activity/:path*",
    "/settings/:path*",
    "/staff/:path*",
  ],
};
