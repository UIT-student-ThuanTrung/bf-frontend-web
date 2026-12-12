import { decodeJwtClaims, InvalidTokenError, type JwtClaims } from "@/shared/auth/jwt";

export interface SessionTenantSummary {
  id: string;
  tenantCode: string;
  tenantName: string;
  status: string;
}

export interface SessionProfile {
  fullName?: string;
  email?: string;
  username?: string;
  status?: string;
  tenantCode?: string;
  tenantName?: string;
  availableTenants?: SessionTenantSummary[];
}

export interface Session {
  accessToken: string;
  claims: JwtClaims;
  profile?: SessionProfile;
  refreshToken?: string;
  refreshExpiresAt?: string;
}

/**
 * Access token chỉ được giữ trong bộ nhớ (không localStorage, không sessionStorage).
 * Refresh token được lưu bằng HttpOnly Cookie từ auth-service để tự khôi phục phiên khi tải lại trang.
 */
let current: Session | null = null;
let bootstrapping = false;
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function beginSessionBootstrap(): void {
  if (bootstrapping) return;
  bootstrapping = true;
  notify();
}

export function finishSessionBootstrap(): void {
  if (!bootstrapping) return;
  bootstrapping = false;
  notify();
}

export function getSessionBootstrapping(): boolean {
  return bootstrapping;
}

export function startSession(
  accessToken: string,
  now: number = Date.now(),
  profile?: SessionProfile,
  refresh?: { refreshToken?: string | null; refreshExpiresAt?: string | null },
): Session {
  const claims = decodeJwtClaims(accessToken);
  if (claims.expiresAt <= now) {
    throw new InvalidTokenError("Token đã hết hạn");
  }
  current = {
    accessToken,
    claims,
    profile,
    refreshToken: refresh?.refreshToken ?? undefined,
    refreshExpiresAt: refresh?.refreshExpiresAt ?? undefined,
  };
  notify();
  return current;
}

export function updateSessionTokens(
  accessToken: string,
  refresh?: { refreshToken?: string | null; refreshExpiresAt?: string | null },
  now: number = Date.now(),
  profileFallback?: SessionProfile,
): Session {
  const claims = decodeJwtClaims(accessToken);
  if (claims.expiresAt <= now) {
    throw new InvalidTokenError("Token đã hết hạn");
  }
  const mergedProfile: SessionProfile | undefined =
    current?.profile || profileFallback
      ? {
          ...profileFallback,
          ...current?.profile,
        }
      : undefined;
  current = {
    accessToken,
    claims,
    profile: mergedProfile,
    refreshToken: refresh?.refreshToken ?? current?.refreshToken,
    refreshExpiresAt: refresh?.refreshExpiresAt ?? current?.refreshExpiresAt,
  };
  notify();
  return current;
}

export function endSession(): void {
  if (current === null) return;
  current = null;
  notify();
}

export function getSessionSnapshot(): Session | null {
  return current;
}

export function hasValidRefreshToken(session: Session | null, now: number = Date.now()): boolean {
  if (!session) return false;
  if (session.refreshExpiresAt) {
    const expiresAt = Date.parse(session.refreshExpiresAt);
    return Number.isFinite(expiresAt) && expiresAt > now;
  }
  return Boolean(session.refreshToken);
}

export function isSessionActive(session: Session | null, now: number = Date.now()): session is Session {
  return session !== null && (session.claims.expiresAt > now || hasValidRefreshToken(session, now));
}

export function getAccessToken(now: number = Date.now()): string | null {
  return current !== null && current.claims.expiresAt > now ? current.accessToken : null;
}

export function getRefreshToken(now: number = Date.now()): string | null {
  return hasValidRefreshToken(current, now) ? (current?.refreshToken ?? null) : null;
}

export function isAccessTokenExpiringSoon(bufferMs: number = 60_000, now: number = Date.now()): boolean {
  return current !== null && current.claims.expiresAt <= now + bufferMs;
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
