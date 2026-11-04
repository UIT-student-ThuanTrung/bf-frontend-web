import { USER_ROLES, type UserRole } from "@/shared/auth/roles";

export interface JwtClaims {
  subject: string;
  role: UserRole;
  tenantId: string;
  branchId?: string;
  /** Thời điểm hết hạn, tính bằng mili-giây (Unix epoch). */
  expiresAt: number;
}

export class InvalidTokenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidTokenError";
  }
}

function base64UrlDecode(segment: string): string {
  const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * Đọc claim của JWT để phục vụ điều hướng và hiển thị giao diện.
 * Không dùng để quyết định quyền truy cập dữ liệu: backend luôn là nơi kiểm tra thật.
 * Backend phát claim theo tên snake_case (tenant_id, branch_id); tên camelCase được chấp nhận để tương thích.
 */
export function decodeJwtClaims(token: string): JwtClaims {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new InvalidTokenError("JWT không đúng định dạng");
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(base64UrlDecode(parts[1])) as Record<string, unknown>;
  } catch {
    throw new InvalidTokenError("Không đọc được payload của JWT");
  }

  const role = payload.role;
  const tenantId = payload.tenant_id ?? payload.tenantId;
  const branchId = payload.branch_id ?? payload.branchId;
  const subject = payload.sub;
  const exp = payload.exp;

  if (typeof role !== "string" || !(USER_ROLES as readonly string[]).includes(role)) {
    throw new InvalidTokenError("Vai trò trong token không hợp lệ");
  }
  if (typeof tenantId !== "string" || tenantId.length === 0) {
    throw new InvalidTokenError("Token thiếu mã gian hàng");
  }
  if (typeof subject !== "string") {
    throw new InvalidTokenError("Token thiếu định danh người dùng");
  }
  if (typeof exp !== "number") {
    throw new InvalidTokenError("Token thiếu thời gian hết hạn");
  }

  return {
    subject,
    role: role as UserRole,
    tenantId,
    branchId: typeof branchId === "string" ? branchId : undefined,
    expiresAt: exp * 1000,
  };
}
