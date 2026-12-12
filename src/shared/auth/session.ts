import { decodeJwtClaims, InvalidTokenError, type JwtClaims } from "@/shared/auth/jwt";
export interface Session { tenantName?: string; accessToken: string; claims: JwtClaims; refreshToken?: string; refreshExpiresAt?: number }
// Token/PIN không được persist. Query cache và business draft là hai loại dữ liệu riêng.
let current: Session | null = null; let epoch = 0; let scope = new AbortController(); let notice = "";
const listeners = new Set<() => void>(); const cleanup = new Set<() => void>();
function notify() { listeners.forEach(fn => fn()); }
function closeContext() { epoch++; scope.abort(); scope = new AbortController(); cleanup.forEach(fn => fn()); }
export function startSession(accessToken: string, now = Date.now(), tenantName?: string): Session {
  const claims = decodeJwtClaims(accessToken); if (claims.expiresAt <= now) throw new InvalidTokenError("Token đã hết hạn");
  closeContext(); current = { accessToken, claims, ...(tenantName ? { tenantName } : {}) }; notice = ""; notify(); return current;
}
export function startStaffSession(accessToken: string, refreshToken: string, refreshExpiresAt: string): Session {
  const deadline = Date.parse(refreshExpiresAt); const claims = decodeJwtClaims(accessToken);
  if (!Number.isFinite(deadline) || deadline <= Date.now() || deadline > Date.now() + 8 * 60 * 60 * 1000 + 5000 || !refreshToken || claims.profile !== "tenant" || claims.role === "OWNER") throw new InvalidTokenError("Phiên nhân viên không hợp lệ.");
  startSession(accessToken); current = { accessToken, claims, refreshToken, refreshExpiresAt: deadline }; notify(); return current;
}
export function endSession() { if (current === null) return; closeContext(); current = null; notify(); }
export const getSessionSnapshot = () => current;
export const getSessionEpoch = () => epoch;
export const getSessionSignal = () => scope.signal;
export function isSessionActive(session: Session | null, now = Date.now()): session is Session { return session !== null && session.claims.expiresAt > now; }
export function getAccessToken(now = Date.now()) { return isSessionActive(current, now) ? current.accessToken : null; }
export function subscribeSession(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function registerSessionCleanup(fn: () => void) { cleanup.add(fn); return () => { cleanup.delete(fn); }; }
export function setSessionNotice(message: string) { notice = message; }
export const getSessionNotice = () => notice;
export interface RefreshResult { accessToken: string; refreshToken: string; refreshExpiresAt: string }
let inFlight: { epoch: number; promise: Promise<void> } | null = null;
export function ensureStaffFresh(refresh: (token: string) => Promise<RefreshResult>): Promise<void> {
  const previous = current; const generation = epoch;
  if (!previous?.refreshToken || previous.claims.expiresAt - Date.now() > 30000) return Promise.resolve();
  if (inFlight?.epoch === generation) return inFlight.promise;
  const promise = (async () => {
    try {
      if (!previous.refreshExpiresAt || previous.refreshExpiresAt <= Date.now()) throw new Error("Phiên đã hết hạn.");
      const next = await refresh(previous.refreshToken!);
      if (generation !== epoch || current !== previous) return;
      const claims = decodeJwtClaims(next.accessToken); const deadline = Date.parse(next.refreshExpiresAt);
      if (claims.subject !== previous.claims.subject || claims.tenantId !== previous.claims.tenantId || claims.role !== previous.claims.role || claims.branchId !== previous.claims.branchId || claims.profile !== "tenant" || claims.expiresAt <= Date.now() || deadline > previous.refreshExpiresAt || deadline <= Date.now() || !next.refreshToken || next.refreshToken === previous.refreshToken) throw new Error("Phiên làm mới không hợp lệ.");
      current = { accessToken: next.accessToken, claims, refreshToken: next.refreshToken, refreshExpiresAt: deadline }; notify();
    } catch (error) { if (generation === epoch) { endSession(); setSessionNotice("Phiên nhân viên đã kết thúc. Vui lòng nhập PIN lại."); } throw error; }
  })().finally(() => { if (inFlight?.epoch === generation) inFlight = null; });
  inFlight = { epoch: generation, promise }; return promise;
}

export function applyOwnerBranchToken(accessToken: string, expected: { epoch: number; subject: string; tenantId: string; branchId: string }) {
  if (expected.epoch !== epoch) throw new DOMException("Ngữ cảnh đã thay đổi", "AbortError");
  const previous = current; const claims = decodeJwtClaims(accessToken);
  if (!previous || previous.claims.role !== "OWNER" || previous.claims.subject !== expected.subject || previous.claims.tenantId !== expected.tenantId || claims.profile !== "tenant" || claims.role !== "OWNER" || claims.subject !== expected.subject || claims.tenantId !== expected.tenantId || claims.branchId !== expected.branchId || claims.expiresAt > Date.now() + 905000) throw new InvalidTokenError("Phiên chi nhánh không khớp lựa chọn.");
  startSession(accessToken, Date.now(), previous.tenantName);
}
