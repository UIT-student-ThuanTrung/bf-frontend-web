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
  tenantName?: string;
  refreshToken?: string;
  refreshExpiresAt?: number;
  scoped?: boolean;
}

interface RefreshCredentials {
  refreshToken?: string | null;
  refreshExpiresAt?: string | null;
}

let current: Session | null = null;
let bootstrapping = false;
let epoch = 0;
let requestScope = new AbortController();
let notice = "";
let inFlight: { epoch: number; promise: Promise<void> } | null = null;
const listeners = new Set<() => void>();
const cleanup = new Set<() => void>();
const bootstrapBlockKey = "bf.auth.explicit-login";

function notify() {
  listeners.forEach(listener => listener());
}

function closeContext() {
  epoch++;
  requestScope.abort();
  requestScope = new AbortController();
  cleanup.forEach(callback => callback());
}

export function setBootstrapBlocked(blocked: boolean) {
  if (blocked) sessionStorage.setItem(bootstrapBlockKey, "1");
  else sessionStorage.removeItem(bootstrapBlockKey);
}

export function isBootstrapBlocked() {
  return sessionStorage.getItem(bootstrapBlockKey) === "1";
}

export function beginSessionBootstrap() {
  bootstrapping = true;
  notify();
}

export function finishSessionBootstrap() {
  bootstrapping = false;
  notify();
}

export const getSessionBootstrapping = () => bootstrapping;
export const getSessionEpoch = () => epoch;
export const getSessionSignal = () => requestScope.signal;
export const getSessionSnapshot = () => current;
export const getSessionNotice = () => notice;

export function setSessionNotice(message: string) {
  notice = message;
  notify();
}

export function registerSessionCleanup(callback: () => void) {
  cleanup.add(callback);
  return () => { cleanup.delete(callback); };
}

export function subscribeSession(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function expiration(refresh?: RefreshCredentials, previous?: number) {
  return refresh?.refreshExpiresAt ? Date.parse(refresh.refreshExpiresAt) : previous;
}

export function startSession(
  accessToken: string,
  now = Date.now(),
  profile?: SessionProfile | string,
  refresh?: RefreshCredentials,
  scoped = false,
): Session {
  const claims = decodeJwtClaims(accessToken);
  if (claims.expiresAt <= now) throw new InvalidTokenError("Token đã hết hạn");
  const details = typeof profile === "string" ? { tenantName: profile } : profile;
  closeContext();
  setBootstrapBlocked(scoped || claims.profile === "platform");
  notice = "";
  current = {
    accessToken, claims, profile: details, tenantName: details?.tenantName,
    refreshToken: refresh?.refreshToken ?? undefined,
    refreshExpiresAt: expiration(refresh), scoped,
  };
  notify();
  return current;
}

export function startStaffSession(
  accessToken: string,
  refreshToken?: string | null,
  refreshExpiresAt?: string | null,
  profile?: SessionProfile,
) {
  const now = Date.now();
  const deadline = expiration({ refreshExpiresAt });
  const claims = decodeJwtClaims(accessToken);
  if (!deadline || deadline <= now || deadline > now + 8 * 60 * 60 * 1000 + 5000
      || claims.profile !== "tenant" || claims.role === "OWNER") {
    throw new InvalidTokenError("Phiên nhân viên không hợp lệ.");
  }
  return startSession(accessToken, now, profile, { refreshToken, refreshExpiresAt });
}

export function updateSessionTokens(
  accessToken: string,
  refresh?: RefreshCredentials,
  now = Date.now(),
  profileFallback?: SessionProfile,
): Session {
  const claims = decodeJwtClaims(accessToken);
  if (claims.expiresAt <= now) throw new InvalidTokenError("Token đã hết hạn");
  const previous = current;
  const profile = previous?.profile || profileFallback ? { ...profileFallback, ...previous?.profile } : undefined;
  if (!previous) return startSession(accessToken, now, profile, refresh);
  if (previous.claims.subject !== claims.subject || previous.claims.tenantId !== claims.tenantId
      || previous.claims.branchId !== claims.branchId || previous.claims.role !== claims.role
      || previous.claims.profile !== claims.profile) {
    throw new InvalidTokenError("Phiên làm mới không khớp gian hàng hoặc chi nhánh.");
  }
  current = {
    accessToken, claims, profile, tenantName: profile?.tenantName,
    refreshToken: refresh?.refreshToken ?? previous.refreshToken,
    refreshExpiresAt: expiration(refresh, previous.refreshExpiresAt),
  };
  notify();
  return current;
}

export function endSession() {
  if (!current && !bootstrapping) return;
  closeContext();
  current = null;
  notify();
}

export function hasValidRefreshToken(session: Session | null, now = Date.now()): boolean {
  if (!session || session.scoped) return false;
  return session.refreshExpiresAt !== undefined ? session.refreshExpiresAt > now : Boolean(session.refreshToken);
}

export function isSessionActive(session: Session | null, now = Date.now()): session is Session {
  return session !== null && (session.claims.expiresAt > now || hasValidRefreshToken(session, now));
}

export function getAccessToken(now = Date.now()) {
  return current && current.claims.expiresAt > now ? current.accessToken : null;
}

export function getRefreshToken(now = Date.now()) {
  return hasValidRefreshToken(current, now) ? current?.refreshToken ?? null : null;
}

export function isAccessTokenExpiringSoon(bufferMs = 60_000, now = Date.now()) {
  return current !== null && current.claims.expiresAt <= now + bufferMs;
}

export interface RefreshResult extends RefreshCredentials {
  accessToken: string;
  profile?: SessionProfile;
}

export class RefreshUnavailableError extends Error {}

export function refreshSessionWith(
  refresh: (token: string | null) => Promise<RefreshResult>,
  force = false,
): Promise<void> {
  const previous = current;
  const generation = epoch;
  if (!previous || previous.scoped || (!previous.refreshToken && previous.refreshExpiresAt === undefined)
      || (!force && !isAccessTokenExpiringSoon(30_000))) return Promise.resolve();
  if (inFlight?.epoch === generation) return inFlight.promise;
  const promise = (async () => {
    try {
      if (!hasValidRefreshToken(previous)) throw new InvalidTokenError("Phiên đã hết hạn.");
      const next = await refresh(previous.refreshToken ?? null);
      if (generation !== epoch || current !== previous) return;
      const deadline = expiration(next, previous.refreshExpiresAt);
      if (deadline !== undefined && (!Number.isFinite(deadline) || deadline <= Date.now()
          || (previous.refreshExpiresAt !== undefined && deadline > previous.refreshExpiresAt))
          || (previous.refreshToken && next.refreshToken === previous.refreshToken)) {
        throw new InvalidTokenError("Phiên làm mới không hợp lệ.");
      }
      updateSessionTokens(next.accessToken, next, Date.now(), next.profile);
    } catch (error) {
      if (generation === epoch && !(error instanceof RefreshUnavailableError)) {
        setBootstrapBlocked(true);
        setSessionNotice("Phiên đã kết thúc. Vui lòng đăng nhập lại.");
        endSession();
      }
      throw error;
    }
  })().finally(() => { if (inFlight?.promise === promise) inFlight = null; });
  inFlight = { epoch: generation, promise };
  return promise;
}

export function ensureStaffFresh(refresh: (token: string) => Promise<RefreshResult>) {
  return refreshSessionWith(token => {
    if (!token) throw new InvalidTokenError("Thiếu chứng thực làm mới phiên nhân viên.");
    return refresh(token);
  });
}

export function applyOwnerBranchToken(
  accessToken: string,
  expected: { epoch: number; subject: string; tenantId: string; branchId: string },
) {
  if (expected.epoch !== epoch) throw new DOMException("Ngữ cảnh đã thay đổi", "AbortError");
  const previous = current;
  const claims = decodeJwtClaims(accessToken);
  if (!previous || previous.claims.role !== "OWNER" || previous.claims.subject !== expected.subject
      || previous.claims.tenantId !== expected.tenantId || claims.profile !== "tenant"
      || claims.role !== "OWNER" || claims.subject !== expected.subject || claims.tenantId !== expected.tenantId
      || claims.branchId !== expected.branchId || claims.expiresAt > Date.now() + 905000) {
    throw new InvalidTokenError("Phiên chi nhánh không khớp lựa chọn.");
  }
  startSession(accessToken, Date.now(), previous.profile, undefined, true);
}
