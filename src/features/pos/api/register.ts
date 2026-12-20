import { z } from "zod";
import type { components } from "@/shared/api/generated/schema";
import { apiClient, ApiError } from "@/shared/api/client";
import { getSessionSnapshot } from "@/shared/auth/session";
import { canAccessArea, type UserRole } from "@/shared/auth/roles";

// SCR-POS-03 v1.1. Auth owns POS identity, Cashflow owns the branch policy.
type Schema = components["schemas"];
const root = "/api/v1/auth/pos-devices";
const policy = "/api/v1/cashbook/shift-policy";
const uuid = z.string().uuid();
const device = z.object({ deviceId: uuid, tenantId: uuid, branchId: uuid, label: z.string().min(1),
  deviceType: z.literal("POS"), status: z.enum(["ACTIVE","REVOKED"]) }) satisfies z.ZodType<Schema["Auth_PosDevice"]>;
const context = z.object({ tenantId: uuid, branchId: uuid, actorId: uuid, device: device.nullish() }) satisfies z.ZodType<Schema["Auth_PosDeviceContext"]>;
const revision = z.object({ revision: uuid, blind: z.boolean(), threshold: z.string().regex(/^\d+$/) }) satisfies z.ZodType<Schema["Cashflow_ShiftPolicyRevision"]>;
export type Device = z.infer<typeof device>;
export type Revision = z.infer<typeof revision>;
export type Action = { kind: "register"; body: Schema["Auth_PosDeviceRegistration"] }
  | { kind: "bind" | "revoke"; id: string } | { kind: "policy"; body: Schema["Cashflow_ShiftPolicyChange"] };
export function canUseRegister(role?: UserRole) {
  return !!role && (role === "CASHIER" || canAccessArea(role, "admin"));
}
function scope(manager = false) {
  const c = getSessionSnapshot()?.claims;
  if (!c?.branchId || c.profile !== "tenant" || !canUseRegister(c.role) || (manager && !canAccessArea(c.role, "admin"))) {
    throw new ApiError("Phiên chưa có quyền với quầy tại chi nhánh.", 403);
  }
  return c;
}
function checkScope(value: { tenantId: string; branchId: string }) {
  const c = scope();
  if (c.tenantId !== value.tenantId || c.branchId !== value.branchId) throw new ApiError("Quầy không thuộc chi nhánh hiện tại.", 403);
}
export async function registers(signal: AbortSignal) {
  const c = scope();
  const current = context.parse(await apiClient(root + "/current", { signal }));
  checkScope(current);
  if (current.actorId !== c.subject) throw new ApiError("Phiên sử dụng quầy đã thay đổi.", 403);
  const all = await listRegisters(signal);
  if (current.device) {
    checkScope(current.device);
    if (!all.some(d => d.deviceId === current.device?.deviceId && d.status === "ACTIVE") || current.device.status !== "ACTIVE")
      throw new ApiError("Quầy đã bị thu hồi. Vui lòng đăng nhập lại.", 401);
  }
  return { all, current: current.device };
}
export async function listRegisters(signal: AbortSignal) {
  scope();
  const all = device.array().parse(await apiClient(root, { signal }));
  all.forEach(checkScope);
  return all;
}
export async function currentPolicy(signal: AbortSignal) {
  scope(true);
  return revision.array().max(1).parse(await apiClient(policy, { signal }))[0] ?? null;
}
export async function change(action: Action, signal: AbortSignal) {
  scope(action.kind !== "bind");
  const post = { method: "POST", signal };
  if (action.kind === "policy") {
    const result = revision.parse(await apiClient(policy, { ...post, body: action.body }));
    if (result.revision !== action.body.operationId) throw new ApiError("Sai phiên bản cấu hình.", 502);
    return;
  }
  const data = action.kind === "register" ? await apiClient(root, { ...post, body: action.body }) :
    await apiClient(root + "/" + uuid.parse(action.id) + "/" + action.kind, post);
  const result = device.parse(data);
  checkScope(result);
  if ((action.kind !== "register" && result.deviceId !== action.id) || result.status !== (action.kind === "revoke" ? "REVOKED" : "ACTIVE"))
    throw new ApiError("Chưa xác nhận thay đổi quầy.", 502);
}
