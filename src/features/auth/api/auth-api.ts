import { z } from "zod";
import { apiClient } from "@/shared/api/client";
import type { UserRole } from "@/shared/auth/roles";

export interface UserSummaryResponse {
  id: string;
  email: string;
  fullName: string;
  roleCode: string;
  status: string;
}

export interface TenantSummaryResponse {
  id: string;
  tenantCode: string;
  tenantName: string;
  status: string;
}

export interface AccessTokenResponse {
  accessToken: string;
  tokenType?: string;
  expiresIn?: number;
}

export interface OwnerLoginResponse extends AccessTokenResponse {
  user?: UserSummaryResponse;
  currentTenant?: TenantSummaryResponse;
  availableTenants?: TenantSummaryResponse[];
  refreshToken?: string | null;
  refreshExpiresAt?: string | null;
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
  pin: string;
}

export interface StaffLoginResponse extends AccessTokenResponse {
  userId: string;
  tenantId: string;
  branchId?: string;
  username: string;
  fullName: string;
  roleCode: string;
  status: string;
  refreshToken?: string | null;
  refreshExpiresAt?: string | null;
}

export interface ValidateResetTokenResponse {
  valid: boolean;
  message: string;
}

export interface PinEnrollmentRequest {
  currentCredential: string;
  newPin: string;
}

export interface PlatformLoginResponse {
  mfaRequired: boolean;
  setupRequired: boolean;
  tempToken: string;
  message: string;
}

export interface PlatformTenantSummary {
  id: string;
  tenantCode: string;
  tenantName: string;
  status: string;
  subscriptionPlan?: string;
  ownerEmail?: string;
  createdAt?: string;
}

export interface PlatformAuditLogItem {
  id: string;
  action: string;
  actorEmail?: string;
  targetTenantId?: string;
  detail?: string;
  createdAt?: string;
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

export type StaffRole = Exclude<UserRole, "OWNER">;

export interface StaffResponse {
  userId: string;
  tenantId: string;
  username: string;
  fullName: string;
  roleCode: string;
  status: string;
  createdAt?: string;
  branchId?: string | null;
  pinLocked?: boolean;
  pinLockedUntil?: string | null;
}

export interface StaffUnlockResponse {
  userId: string;
  wasLocked: boolean;
}

export interface CreateStaffRequest {
  username: string;
  pin: string;
  fullName: string;
  role: StaffRole;
  branchId?: string | null;
}

export interface PaymentSettingsResponse {
  branchId: string;
  cashEnabled: boolean;
  vietQrEnabled: boolean;
  cardEnabled: boolean;
  walletEnabled: boolean;
  vatRate: number;
  bankBin: string | null;
  accountNumber: string | null;
  accountName: string | null;
  webhookSecretConfigured: boolean;
  vietQrVerifiedAt: string | null;
  updatedAt: string | null;
}

export interface UpdatePaymentSettingsRequest {
  cashEnabled: boolean;
  vietQrEnabled: boolean;
  cardEnabled: boolean;
  walletEnabled: boolean;
  vatRate: number;
  bankBin?: string | null;
  accountNumber?: string | null;
  accountName?: string | null;
  webhookSecret?: string | null;
}

export interface VietQrVerificationResponse {
  reference: string;
  amount: number;
  qrCode: string;
  expiresAt: string;
}

export interface BankHubAccount {
  id: string;
  bankBin: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  selected: boolean;
}

export function startBankHubLink(branchId: string): Promise<{ url: string }> {
  return apiClient(`/api/v1/auth/branches/${branchId}/bank-hub/link`, { method: "POST" });
}

export function getBankHubAccounts(branchId: string, signal: AbortSignal): Promise<BankHubAccount[]> {
  return apiClient(`/api/v1/auth/branches/${branchId}/bank-hub/accounts`, { signal });
}

export function chooseBankHubAccount(branchId: string, accountId: string): Promise<PaymentSettingsResponse> {
  return apiClient(`/api/v1/auth/branches/${branchId}/bank-hub/account`, { method: "PUT", body: { accountId } });
}

const tenantSummarySchema = z.object({
  id: z.string().min(1), tenantCode: z.string(), tenantName: z.string(), status: z.string(),
});
export const ownerLoginSchema = z.object({
  accessToken: z.string().min(1),
  currentTenant: tenantSummarySchema,
  availableTenants: z.array(tenantSummarySchema),
  user: z.object({
    id: z.string(), email: z.string(), fullName: z.string(), roleCode: z.string(), status: z.string(),
  }).optional(),
  refreshToken: z.string().nullish(),
  refreshExpiresAt: z.string().nullish(),
});

export async function loginOwner(body: OwnerLoginRequest, signal?: AbortSignal) {
  const data = await apiClient("/api/v1/auth/login", { method: "POST", body, skipAuth: true, signal });
  return ownerLoginSchema.parse(data);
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

export function resolveTenant(tenantCode: string, signal?: AbortSignal): Promise<TenantInfoResponse> {
  return apiClient<TenantInfoResponse>("/api/v1/auth/tenants/resolve", {
    method: "POST",
    body: { tenantCode },
    skipAuth: true,
    signal,
  });
}

export function loginStaff(tenantId: string, body: StaffLoginRequest, signal?: AbortSignal): Promise<StaffLoginResponse> {
  return apiClient<StaffLoginResponse>("/api/v1/auth/staffs/login", {
    method: "POST",
    body,
    skipAuth: true,
    tenantId,
    signal,
  });
}

export function forgotPassword(email: string, signal?: AbortSignal): Promise<void> {
  return apiClient<void>("/api/v1/auth/forgot-password", { method: "POST", body: { email }, skipAuth: true, signal });
}

export function validateResetToken(token: string): Promise<ValidateResetTokenResponse> {
  return apiClient<ValidateResetTokenResponse>("/api/v1/auth/reset-password/validate", {
    params: { token },
    skipAuth: true,
  });
}

export async function validateReset(token: string, signal?: AbortSignal) {
  const data = await apiClient("/api/v1/auth/reset-password/validate", { params: { token }, skipAuth: true, signal });
  return z.object({ valid: z.boolean() }).parse(data);
}

export function resetPassword(body: ResetPasswordRequest): Promise<void>;
export function resetPassword(token: string, newPassword: string, signal?: AbortSignal): Promise<void>;
export function resetPassword(request: ResetPasswordRequest | string, newPassword?: string, signal?: AbortSignal) {
  const body = typeof request === "string" ? { token: request, newPassword } : request;
  return apiClient<void>("/api/v1/auth/reset-password", { method: "POST", body, skipAuth: true, signal });
}

export function refreshSession(refreshToken: string): Promise<StaffLoginResponse> {
  return apiClient<StaffLoginResponse>("/api/v1/auth/refresh", {
    method: "POST",
    body: { refreshToken },
    skipAuth: true,
  });
}

export function refreshStaffSession(refreshToken: string): Promise<StaffLoginResponse> {
  return apiClient<StaffLoginResponse>("/api/v1/auth/staffs/refresh", {
    method: "POST",
    body: { refreshToken },
    skipAuth: true,
  });
}

export function enrollReceiptApprovalPin(body: PinEnrollmentRequest): Promise<void> {
  return apiClient<void>("/api/v1/auth/receipt-approvals/pin", { method: "PUT", body });
}

export function platformLogin(body: { usernameOrEmail: string; password: string }): Promise<PlatformLoginResponse> {
  return apiClient<PlatformLoginResponse>("/api/v1/platform/auth/login", { method: "POST", body, skipAuth: true });
}

export function platformVerify2Fa(body: { tempToken: string; code: string }): Promise<AccessTokenResponse> {
  return apiClient<AccessTokenResponse>("/api/v1/platform/auth/verify-2fa", { method: "POST", body, skipAuth: true });
}

export function listPlatformTenants(): Promise<{ content?: PlatformTenantSummary[] }> {
  return apiClient("/api/v1/platform/tenants");
}

export function updatePlatformTenantStatus(
  tenantId: string,
  status: "ACTIVE" | "SUSPENDED" | "LOCKED",
  reason: string,
): Promise<unknown> {
  return apiClient(`/api/v1/platform/tenants/${tenantId}/status`, {
    method: "PUT",
    body: { status, reason },
  });
}

export function listPlatformAuditLogs(signal?: AbortSignal): Promise<{ content?: PlatformAuditLogItem[] }> {
  return apiClient("/api/v1/platform/audit-logs", { signal });
}

export async function switchTenant(tenantId: string, signal?: AbortSignal) {
  const data = await apiClient("/api/v1/auth/switch-tenant", { method: "POST", body: { tenantId }, signal });
  return z.object({ accessToken: z.string().min(1), currentTenant: tenantSummarySchema }).parse(data);
}

export function listStaffs(signal?: AbortSignal): Promise<StaffResponse[]> {
  return apiClient<StaffResponse[]>("/api/v1/auth/staffs", { signal });
}

export function createStaff(body: CreateStaffRequest): Promise<StaffResponse> {
  return apiClient<StaffResponse>("/api/v1/auth/staffs", { method: "POST", body });
}

export function assignStaffBranch(staffId: string, branchId?: string): Promise<StaffResponse> {
  return apiClient<StaffResponse>(`/api/v1/auth/staffs/${staffId}/branch`, {
    method: "PUT",
    body: branchId ? { branchId } : undefined,
  });
}

export function unlockStaffLogin(staffId: string): Promise<StaffUnlockResponse> {
  return apiClient<StaffUnlockResponse>(`/api/v1/auth/staffs/${staffId}/unlock-login`, { method: "POST" });
}

export function getBranchPaymentSettings(branchId: string): Promise<PaymentSettingsResponse> {
  return apiClient<PaymentSettingsResponse>(`/api/v1/auth/branches/${branchId}/payment-settings`);
}

export function updateBranchPaymentSettings(
  branchId: string,
  body: UpdatePaymentSettingsRequest,
): Promise<PaymentSettingsResponse> {
  return apiClient<PaymentSettingsResponse>(`/api/v1/auth/branches/${branchId}/payment-settings`, {
    method: "PUT",
    body,
  });
}

export function startVietQrVerification(branchId: string): Promise<VietQrVerificationResponse> {
  return apiClient<VietQrVerificationResponse>(
    `/api/v1/auth/branches/${branchId}/payment-settings/vietqr-verification`,
    { method: "POST", noRefresh: true },
  );
}
