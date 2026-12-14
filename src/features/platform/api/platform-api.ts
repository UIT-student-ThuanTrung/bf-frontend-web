import { z } from "zod";
import { getSessionEpoch, getSessionSnapshot } from "@/shared/auth/session";
import { readSupportTenant, apiClient, type RequestOptions } from "@/shared/api/client";
import type { components, operations } from "@/shared/api/generated/schema";
type Schema = components["schemas"];
export const statusSchema = z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]); export const planSchema = z.enum(["FREE_TRIAL", "STARTER", "GROWTH", "ENTERPRISE"]);
const text = z.string().nullish().transform(value => value ?? undefined);
const tenantSchema = z.object({ id: z.string().min(1), tenantCode: z.string(), tenantName: z.string(), status: statusSchema, subscriptionPlan: planSchema, planExpiresAt: text, ownerFullName: text, ownerPhone: text, ownerEmail: text, ownerUsername: text, suspensionReason: text, createdAt: text });
export type Tenant = z.infer<typeof tenantSchema>;
const metricsSchema = z.object({ totalTenants: z.number().int().nonnegative().optional(), activeTenants: z.number().int().nonnegative().optional(), suspendedTenants: z.number().int().nonnegative().optional(), inactiveTenants: z.number().int().nonnegative().optional() });
const page = <T extends z.ZodType>(item: T) => z.object({ content: z.array(item), pageNumber: z.number().int().nonnegative(), pageSize: z.number().int().positive(), totalElements: z.number().int().nonnegative(), totalPages: z.number().int().nonnegative(), isFirst: z.boolean(), isLast: z.boolean() });
export const platformKey = (actor: string) => ["platform", actor];
const root = "/api/v1/platform/tenants"; const target = (id: string) => `${root}/${encodeURIComponent(id)}`;
export async function platformLogin(usernameOrEmail: string, password: string, signal?: AbortSignal) { const body: Schema["Auth_PlatformLoginRequest"] = { usernameOrEmail, password }; return z.object({ tempToken: z.string().min(1), mfaRequired: z.boolean(), setupRequired: z.boolean() }).parse(await apiClient("/api/v1/platform/auth/login", { method: "POST", skipAuth: true, signal, body })); }
export async function setupMfa(tempToken: string, signal?: AbortSignal) { const body: Schema["Auth_Setup2FaRequest"] = { tempToken }; return z.object({ secret: z.string().min(1) }).parse(await apiClient("/api/v1/platform/auth/2fa/setup", { method: "POST", skipAuth: true, signal, body })); }
export async function verifyMfa(tempToken: string, code: string, initial: boolean, signal?: AbortSignal) { const body: Schema["Auth_Verify2FaRequest"] = { tempToken, code }; return z.object({ accessToken: z.string().min(1) }).parse(await apiClient(`/api/v1/platform/auth/${initial ? "2fa/enable" : "verify-2fa"}`, { method: "POST", skipAuth: true, signal, body })); }
export async function tenants(params: RequestOptions["params"], signal?: AbortSignal) { return page(tenantSchema).parse(await apiClient(root, { params, signal })); }
export async function metrics(signal?: AbortSignal) { return metricsSchema.parse(await apiClient(root + "/metrics", { signal })); }
export async function tenantDetail(id: string, signal?: AbortSignal) { const data = tenantSchema.parse(await apiClient(target(id), { signal })); if (data.id !== id) throw new Error("Gian hàng không khớp."); return data; }
export async function changePlan(id: string, body: Schema["Auth_ChangePlanRequest"]) { const data = tenantSchema.parse(await apiClient(target(id) + "/subscription", { method: "PUT", body })); if (data.id !== id) throw new Error("Gian hàng không khớp."); return data; }
const proofSchema = z.object({ tenantId: z.string().min(1), tenantCode: z.string(), tenantName: z.string(), targetStatus: statusSchema, reason: z.string(), lockProof: z.string().regex(/^[A-Za-z0-9_-]{43}$/), expiresAt: z.string().datetime({ offset: true }) }) satisfies z.ZodType<NonNullable<operations["Auth_prepareTenantLock"]["responses"][200]["content"]["*/*"]["data"]>>;
export type LockProof = z.infer<typeof proofSchema>;
export async function prepareLock(id: string, body: Schema["Auth_UpdateTenantStatusRequest"]) { const proof = proofSchema.parse(await apiClient(target(id) + "/prepare-lock", { method: "POST", body })); if (proof.tenantId !== id || proof.targetStatus !== body.status || proof.reason !== body.reason || Date.parse(proof.expiresAt) <= Date.now()) throw new Error("Xác nhận khóa không hợp lệ."); return proof; }
export async function changeStatus(id: string, body: Schema["Auth_UpdateTenantStatusRequest"]) { const data = tenantSchema.parse(await apiClient(target(id) + "/status", { method: "PUT", body })); if (data.id !== id) throw new Error("Gian hàng không khớp."); return data; }
const supportSchema = z.object({ id: z.string().min(1), tenantId: z.string().min(1), adminUsername: text, ticketNumber: text, reason: text, consentBasis: text, expiresAt: text, revokedAt: text, isActive: z.boolean().optional() });
const auditSchema = z.object({ id: z.string().min(1), adminUsername: text, action: text, reason: text, createdAt: text });
export async function supportHistory(id: string, pageNumber: number, signal?: AbortSignal) { const data = page(supportSchema).parse(await apiClient(target(id) + "/support-sessions", { params: { page: pageNumber, size: 20 }, signal })); if (data.content.some(row => row.tenantId !== id)) throw new Error("Phiên hỗ trợ không khớp gian hàng."); return data; }
export async function auditHistory(id: string, pageNumber: number, signal?: AbortSignal) { return page(auditSchema).parse(await apiClient(target(id) + "/audit-logs", { params: { page: pageNumber, size: 20 }, signal })); }
const supportedDetail = tenantSchema.pick({
  id: true, tenantCode: true, tenantName: true, status: true, subscriptionPlan: true,
  planExpiresAt: true, ownerFullName: true, ownerEmail: true, ownerPhone: true,
});
export type SupportDetail = z.infer<typeof supportedDetail>;
export interface SupportView {
  sessionId: string;
  tenantId: string;
  expiresAt: string;
  ticket: string;
  valid: () => boolean;
  read: (signal: AbortSignal) => Promise<SupportDetail>;
}
export async function grantSupport(id: string, body: Schema["Auth_SupportAccessRequest"],
  accept?: (view: SupportView) => void, signal?: AbortSignal) {
  const epoch = getSessionEpoch();
  const result = z.object({
    sessionId: z.string().min(1), tenantId: z.string().uuid(), expiresAt: z.string(),
    accessToken: z.string().min(1), ticketNumber: z.string().optional(),
  }).parse(await apiClient(target(id) + "/support-access", { method: "POST", body, signal }));
  const { sessionId, tenantId, expiresAt, accessToken } = result;
  const ticket = body.ticketNumber?.trim();
  const valid = () => epoch === getSessionEpoch() && Date.parse(expiresAt) > Date.now()
    && getSessionSnapshot()?.claims.profile === "platform"
    && (getSessionSnapshot()?.claims.expiresAt ?? 0) > Date.now();
  if (tenantId !== id || !ticket || !valid() || result.ticketNumber && result.ticketNumber !== ticket)
    throw new Error("Phiên hỗ trợ không khớp.");
  if (!signal?.aborted) accept?.({
    sessionId, tenantId, expiresAt, ticket, valid,
    async read(request) {
      if (!valid() || request.aborted) throw new Error("Phiên đã đóng.");
      const detail = supportedDetail.parse(await readSupportTenant(id, accessToken, request));
      if (detail.id !== id || !valid() || request.aborted) throw new Error("Phiên không hợp lệ.");
      return detail;
    },
  });
  return { sessionId, tenantId, expiresAt };
}
export async function revokeSupport(id: string, sessionId: string) { await apiClient(`${target(id)}/support-sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" }); }
