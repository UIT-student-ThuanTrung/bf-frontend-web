import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { JwtPayload, UserRole } from "@/types/auth";

const COOKIE_NAME = process.env.AUTH_COOKIE_NAME || "bf_access_token";

function parseJwtPayload(token: string): JwtPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    return JSON.parse(jsonPayload) as JwtPayload;
  } catch {
    return null;
  }
}

function getDefaultRouteForRole(role: UserRole): string {
  switch (role) {
    case "OWNER":
      return "/admin/dashboard";
    case "CASHIER":
      return "/pos/tables";
    case "KITCHEN":
      return "/kds/kitchen";
    case "STOREKEEPER":
      return "/admin/dashboard";
    default:
      return "/";
  }
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(COOKIE_NAME)?.value;
  const payload = token ? parseJwtPayload(token) : null;
  const isTokenExpired = payload?.exp ? Date.now() >= payload.exp * 1000 : true;
  const isAuthenticated = Boolean(payload && !isTokenExpired);

  const isAuthRoute = pathname.startsWith("/login") || pathname.startsWith("/register");
  const isAdminRoute = pathname.startsWith("/admin");
  const isPosRoute = pathname.startsWith("/pos");
  const isKdsRoute = pathname.startsWith("/kds");

  // Redirect authenticated users away from /login & /register
  if (isAuthRoute && isAuthenticated && payload) {
    const targetUrl = new URL(getDefaultRouteForRole(payload.role), request.url);
    return NextResponse.redirect(targetUrl);
  }

  // Protected route checking
  if (isAdminRoute || isPosRoute || isKdsRoute) {
    if (!isAuthenticated || !payload) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }

    // Role-based Access Control
    if (isAdminRoute && payload.role !== "OWNER") {
      return NextResponse.redirect(new URL(getDefaultRouteForRole(payload.role), request.url));
    }

    if (isPosRoute && payload.role !== "CASHIER" && payload.role !== "OWNER") {
      return NextResponse.redirect(new URL(getDefaultRouteForRole(payload.role), request.url));
    }

    if (isKdsRoute && payload.role !== "KITCHEN" && payload.role !== "OWNER") {
      return NextResponse.redirect(new URL(getDefaultRouteForRole(payload.role), request.url));
    }

    // Forward tenant & user headers for SSR
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-user-role", payload.role);
    requestHeaders.set("x-tenant-id", payload.tenantId);
    if (payload.branchId) {
      requestHeaders.set("x-branch-id", payload.branchId);
    }

    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/pos/:path*",
    "/kds/:path*",
    "/login",
    "/register",
  ],
};

