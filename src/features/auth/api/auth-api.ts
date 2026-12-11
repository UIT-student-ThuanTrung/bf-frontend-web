import { apiClient } from "@/shared/api/client";
import type { UserRole } from "@/shared/auth/roles";
import type { BranchInfo } from "@/shared/auth/branch-context";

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

export interface RegisterAccountRequest {
  fullName: string;
  phone: string;
  email: string;
}

export interface RegisterAccountResponse {
  userId: string;
  fullName: string;
  phone: string;
  email: string;
  status: string;
  createdAt: string;
  registrationProof: string;
  registrationProofExpiresAt: string;
}

export interface CreateStoreRequest {
  userId: string;
  storeName: string;
  tenantCode: string;
  password: string;
}

export interface CreateStoreResponse {
  tenantId: string;
  tenantCode: string;
  storeName: string;
  tenantStatus: string;
  ownerId: string;
  username: string;
  email: string;
  fullName: string;
  roleCode: string;
  userStatus: string;
  createdAt: string;
}

export interface StaffLoginRequest {
  username: string;
  pin?: string;
  password?: string;
}

export interface StaffLoginResponse extends AccessTokenResponse {
  userId: string;
  tenantId: string;
  branchId?: string;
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

export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
}

export interface StaffMember {
  staffId: string;
  username: string;
  fullName: string;
  roleCode: UserRole;
  branchId: string;
  branchName: string;
  kitchenStation?: string;
  status: "ACTIVE" | "INACTIVE";
  phone?: string;
}

export interface CreateStaffRequest {
  username: string;
  fullName: string;
  roleCode: UserRole;
  branchId: string;
  pin?: string;
  password?: string;
  kitchenStation?: string;
}

export interface BranchPaymentConfig {
  branchId: string;
  bankBin: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  vietQrEnabled: boolean;
  verified: boolean;
  webhookConnected: boolean;
}

export function loginOwner(body: OwnerLoginRequest): Promise<AccessTokenResponse> {
  return apiClient<AccessTokenResponse>("/api/v1/auth/login", { method: "POST", body, skipAuth: true });
}

export function registerAccount(body: RegisterAccountRequest): Promise<RegisterAccountResponse> {
  return apiClient<RegisterAccountResponse>("/api/v1/auth/registration/account", {
    method: "POST",
    body,
    skipAuth: true,
  });
}

export function createStore(body: CreateStoreRequest, registrationProof: string): Promise<CreateStoreResponse> {
  return apiClient<CreateStoreResponse>("/api/v1/auth/registration/store", {
    method: "POST",
    body,
    skipAuth: true,
    headers: { "X-Registration-Proof": registrationProof },
  });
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

export function forgotPassword(email: string): Promise<void> {
  return apiClient<void>("/api/v1/auth/forgot-password", { method: "POST", body: { email }, skipAuth: true });
}

export function resetPassword(body: ResetPasswordRequest): Promise<void> {
  return apiClient<void>("/api/v1/auth/reset-password", { method: "POST", body, skipAuth: true });
}

export function switchTenant(tenantId: string): Promise<AccessTokenResponse> {
  return apiClient<AccessTokenResponse>("/api/v1/auth/switch-tenant", { method: "POST", body: { tenantId } });
}

export function listBranches(): Promise<BranchInfo[]> {
  return apiClient<BranchInfo[]>("/api/v1/auth/branches");
}

export function listStaffs(branchId?: string): Promise<StaffMember[]> {
  return apiClient<StaffMember[]>("/api/v1/auth/staffs", { params: { branchId } });
}

export function createStaff(body: CreateStaffRequest): Promise<StaffMember> {
  return apiClient<StaffMember>("/api/v1/auth/staffs", { method: "POST", body });
}

export function assignStaffBranch(staffId: string, branchId: string): Promise<StaffMember> {
  return apiClient<StaffMember>(`/api/v1/auth/staffs/${staffId}/branch`, {
    method: "PUT",
    body: { branchId },
  });
}

export function deleteStaff(staffId: string): Promise<void> {
  return apiClient<void>(`/api/v1/auth/staffs/${staffId}`, { method: "DELETE" });
}

export function getBranchPaymentConfig(branchId: string): Promise<BranchPaymentConfig> {
  return apiClient<BranchPaymentConfig>(`/api/v1/auth/branches/${branchId}/payment-config`);
}

export function saveBranchPaymentConfig(
  branchId: string,
  body: Omit<BranchPaymentConfig, "branchId" | "verified" | "webhookConnected">,
): Promise<BranchPaymentConfig> {
  return apiClient<BranchPaymentConfig>(`/api/v1/auth/branches/${branchId}/payment-config`, {
    method: "PUT",
    body,
  });
}

export function verifyBranchPaymentConfig(branchId: string): Promise<{ qrUrl: string; amount: number; referenceCode: string }> {
  return apiClient<{ qrUrl: string; amount: number; referenceCode: string }>(
    `/api/v1/auth/branches/${branchId}/payment-config/verify`,
    { method: "POST" },
  );
}
