import { apiClient } from "@/shared/api/client";

// Hình dạng response lấy từ tài liệu auth-service (docs trong bf-backend). Chưa đối chiếu với code backend.
export interface AccessTokenResponse {
  accessToken: string;
  tokenType?: string;
  expiresIn?: number;
}

export interface OwnerLoginRequest {
  email: string;
  password: string;
  tenantId?: string;
}

export interface StaffLoginRequest {
  username: string;
  pin: string;
}

export interface StaffLoginResponse extends AccessTokenResponse {
  userId: string;
  tenantId: string;
  username: string;
  fullName: string;
  roleCode: string;
  status: string;
}

export interface TenantInfoResponse {
  tenantId: string;
  tenantCode: string;
  tenantName: string;
  status: string;
}

export function loginOwner(body: OwnerLoginRequest): Promise<AccessTokenResponse> {
  return apiClient<AccessTokenResponse>("/api/v1/auth/login", { method: "POST", body, skipAuth: true });
}

export function resolveTenant(tenantCode: string): Promise<TenantInfoResponse> {
  return apiClient<TenantInfoResponse>("/api/v1/auth/tenants/resolve", {
    method: "POST",
    body: { tenantCode },
    skipAuth: true,
  });
}

export function loginStaff(tenantId: string, body: StaffLoginRequest): Promise<StaffLoginResponse> {
  return apiClient<StaffLoginResponse>("/api/v1/auth/staffs/login", {
    method: "POST",
    body,
    skipAuth: true,
    tenantId,
  });
}
