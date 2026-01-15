import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

const RESERVED = new Set([
  "", // "/"
  "signin",
  "upload",
  "u",
  "api",
  "_next",
  "favicon.ico",
  "robots.txt",
  "sitemap.xml",
]);

function isUidLike(seg: string) {
  // Firebase Auth UID is commonly 28 chars, letters+numbers
  // (yours looks like U5DI9TV64nVBuYADYDEVoA59mg22)
  return /^[A-Za-z0-9]{20,40}$/.test(seg) && seg.length >= 24;
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Skip internals
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/favicon") ||
    pathname.startsWith("/robots") ||
    pathname.startsWith("/sitemap")
  ) {
    return NextResponse.next();
  }

  // Handle encoded "@": "/%40DOBE" or "/%40DOBE/p/123"
  if (pathname.startsWith("/%40")) {
    const decoded = decodeURIComponent(pathname); // "/@DOBE" or "/@DOBE/p/123"
    const rest = decoded.startsWith("/@") ? decoded.slice(2) : decoded.slice(1); // "DOBE/..."
    const nextUrl = req.nextUrl.clone();
    nextUrl.pathname = `/u/${rest}`;
    return NextResponse.rewrite(nextUrl);
  }

  // Handle "/@username" and "/@username/..."
  if (pathname.startsWith("/@")) {
    const nextUrl = req.nextUrl.clone();
    nextUrl.pathname = `/u/${pathname.slice(2)}`;
    return NextResponse.rewrite(nextUrl);
  }

  // Handle single-segment "/dobe" -> "/u/dobe" (unless reserved or UID-like)
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 1) {
    const seg = parts[0];
    if (!RESERVED.has(seg) && !isUidLike(seg)) {
      const nextUrl = req.nextUrl.clone();
      nextUrl.pathname = `/u/${seg}`;
      return NextResponse.rewrite(nextUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
