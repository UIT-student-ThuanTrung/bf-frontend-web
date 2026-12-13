import { USER_ROLES, type UserRole } from "@/shared/auth/roles";
export interface JwtClaims { subject: string; role: UserRole; tenantId: string; branchId?: string; expiresAt: number; profile: "tenant" | "platform" }
export class InvalidTokenError extends Error { constructor(message: string) { super(message); this.name = "InvalidTokenError"; } }
export function jwtPayload(token: string): Record<string, unknown> {
  try {
    const parts = token.split("."); if (parts.length !== 3) throw new Error();
    const segment = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const value: unknown = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(segment.padEnd(Math.ceil(segment.length / 4) * 4, "=")), c => c.charCodeAt(0))));
    if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error();
    return Object.fromEntries(Object.entries(value));
  } catch { throw new InvalidTokenError("Không đọc được phiên đăng nhập. Vui lòng đăng nhập lại."); }
}
function isRole(value: unknown): value is UserRole { return USER_ROLES.some(role => role === value); }
export function decodeJwtClaims(token: string): JwtClaims {
  const p = jwtPayload(token); const tenant = p.tenant_id ?? p.tenantId; const branch = p.branch_id ?? p.branchId;
  if (!isRole(p.role) || typeof p.sub !== "string" || !p.sub || typeof p.exp !== "number" || !Number.isFinite(p.exp)) throw new InvalidTokenError("Phiên không hợp lệ.");
  if (p.is_support_access === true || p.access_profile === "SUPPORT" || p.purpose !== undefined) throw new InvalidTokenError("Chứng thực này không phải phiên đăng nhập.");
  const platform = p.role === "SUPER_ADMIN";
  if (platform ? (p.is_platform_admin !== true || p.access_profile !== "ADMIN" || tenant != null) : (typeof tenant !== "string" || !tenant || p.is_platform_admin === true)) throw new InvalidTokenError("Ngữ cảnh phiên không hợp lệ.");
  return { subject: p.sub, role: p.role, tenantId: typeof tenant === "string" ? tenant : "", branchId: typeof branch === "string" ? branch : undefined, expiresAt: p.exp * 1000, profile: platform ? "platform" : "tenant" };
}
