import { z } from "zod";
import { apiClient } from "@/shared/api/client";
import type { components } from "@/shared/api/generated/schema";
type Schema = components["schemas"];
export type OwnerLoginRequest = Schema["Auth_OwnerLoginRequest"];
const tenant = z.object({ id: z.string().min(1), tenantCode: z.string(), tenantName: z.string(), status: z.string().optional() });
const owner = z.object({ accessToken: z.string().min(1), currentTenant: tenant, availableTenants: z.array(tenant) }) satisfies z.ZodType<Schema["Auth_OwnerLoginResponse"]>;
const staff = z.object({ accessToken: z.string().min(1), refreshToken: z.string().min(1), refreshExpiresAt: z.string().datetime({ offset: true }), tenantId: z.string().min(1), userId: z.string().min(1), roleCode: z.string(), status: z.literal("ACTIVE") }) satisfies z.ZodType<Schema["Auth_StaffLoginResponse"]>;
const info = z.object({ tenantId: z.string().min(1), tenantCode: z.string(), tenantName: z.string(), status: z.literal("ACTIVE") }) satisfies z.ZodType<Schema["Auth_TenantInfoResponse"]>;
export type OwnerLogin = z.infer<typeof owner>;
export type TenantInfoResponse = z.infer<typeof info>;
export async function loginOwner(body: OwnerLoginRequest, signal?: AbortSignal) { const data = owner.parse(await apiClient("/api/v1/auth/login", { method: "POST", body, skipAuth: true, signal })); return data; }
export async function switchTenant(tenantId: string) { const body: Schema["Auth_SwitchTenantRequest"] = { tenantId }; return z.object({ accessToken: z.string().min(1), currentTenant: tenant }).parse(await apiClient("/api/v1/auth/switch-tenant", { method: "POST", body })); }
export async function resolveTenant(tenantCode: string, signal?: AbortSignal) { const body: Schema["Auth_ResolveTenantRequest"] = { tenantCode }; return info.parse(await apiClient("/api/v1/auth/tenants/resolve", { method: "POST", body, skipAuth: true, signal })); }
export async function loginStaff(tenantId: string, body: Schema["Auth_StaffLoginRequest"], signal?: AbortSignal) { return staff.parse(await apiClient("/api/v1/auth/staffs/login", { method: "POST", body, tenantId, skipAuth: true, signal })); }
export async function refreshStaff(refreshToken: string) { const body: Schema["Auth_StaffRefreshRequest"] = { refreshToken }; return staff.parse(await apiClient("/api/v1/auth/staffs/refresh", { method: "POST", body, skipAuth: true })); }
export async function forgotPassword(email: string, signal?: AbortSignal) { const body: Schema["Auth_ForgotPasswordRequest"] = { email }; await apiClient("/api/v1/auth/forgot-password", { method: "POST", body, skipAuth: true, signal }); }
export async function validateReset(token: string, signal?: AbortSignal) { return z.object({ valid: z.boolean() }).parse(await apiClient("/api/v1/auth/reset-password/validate", { params: { token }, skipAuth: true, signal })); }
export async function resetPassword(token: string, newPassword: string, signal?: AbortSignal) { const body: Schema["Auth_ResetPasswordRequest"] = { token, newPassword }; await apiClient("/api/v1/auth/reset-password", { method: "POST", body, skipAuth: true, signal }); }
