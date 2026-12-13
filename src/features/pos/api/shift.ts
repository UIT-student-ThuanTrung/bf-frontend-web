import { z } from "zod";
import type { components } from "@/shared/api/generated/schema";
import { apiClient, ApiError } from "@/shared/api/client";
import { getSessionSnapshot } from "@/shared/auth/session";
import { canAccessArea } from "@/shared/auth/roles";

type Schema = components["schemas"];
export type Opening = Schema["Cashflow_CounterOpening"];
export type Count = Schema["Cashflow_DrawerCount"];
export type Intervention = Schema["Cashflow_ShiftIntervention"];
const root = "/api/v1/cashbook/";
const id = z.string().uuid();
const text = z.string();
const money = text.regex(/^-?\d+$/);
const optional = (field: z.ZodString) => field.nullish().transform(v => v ?? undefined);
const state = z.object({
  deviceId: id, configured: z.boolean(), suggestedCash: optional(money), shiftId: optional(id),
  openingCash: optional(money), openingNote: optional(text),
  status: z.enum(["IDLE","OPENING","PREPARED","OPEN","OCCUPIED","VARIANCE_REVIEW","CLOSED"]),
}) satisfies z.ZodType<Schema["Cashflow_CounterShiftState"]>;
const preview = z.object({ shiftId: id, blind: z.boolean(), expectedCash: money.nullish() }) satisfies z.ZodType<Schema["Cashflow_CounterClosingPreview"]>;
const statement = z.object({
  shiftId: id, deviceId: id, label: text, openedBy: id, closedBy: id, openedAt: text.datetime(), countedAt: text.datetime(),
  opening: money, income: money, expense: money, expected: money, counted: money, variance: money,
  note: optional(text), orders: z.number().int(), cancelled: z.number().int(), cash: money,
  vietqr: money, card: money, other: money, discounts: money, refunds: money,
  dineInOrders: z.number().int().nonnegative().optional(),
  takeawayOrders: z.number().int().nonnegative().optional(),
}).refine(s => (s.dineInOrders === undefined && s.takeawayOrders === undefined) ||
  (s.dineInOrders !== undefined && s.takeawayOrders !== undefined &&
    s.dineInOrders + s.takeawayOrders === s.orders)) satisfies z.ZodType<Schema["Cashflow_ShiftStatement"]>;
const report = z.object({ status: z.enum(["VARIANCE_REVIEW","CLOSED","LOCKED"]), statement }) satisfies z.ZodType<Schema["Cashflow_CounterReport"]>;
const branch = z.object({
  shiftId: id, deviceId: id, label: text, openedBy: id, openedAt: text.datetime(), status: text,
  statement: statement.nullish().transform(v => v ?? undefined), approvedBy: optional(id),
  approvedAt: optional(text), approvalReason: optional(text),
}) satisfies z.ZodType<Schema["Cashflow_BranchShift"]>;
export type BranchShift = z.infer<typeof branch>;
export type Statement = z.infer<typeof statement>;
function request(path: string, signal: AbortSignal, body?: Opening | Count | Intervention) {
  const c = getSessionSnapshot()?.claims;
  if (c?.profile !== "tenant" || !c.branchId || (path.startsWith("counter") ? c.role !== "CASHIER" : !canAccessArea(c.role, "admin")))
    throw new ApiError("Không có quyền thao tác ca tại chi nhánh.", 403);
  return apiClient(root + path, body ? { method: "POST", body, signal } : { signal });
}
function check(ok: boolean) {
  if (!ok) throw new ApiError("Dữ liệu ca không khớp với quầy. Hãy tải lại.", 502);
}
export async function counter(device: string, signal: AbortSignal, body?: Opening) {
  const result = state.parse(await request("counter", signal, body));
  check(result.deviceId === device && (!body || (result.status === "OPEN" && body.operationId === result.shiftId)));
  return result;
}
export async function closing(shift: string, signal: AbortSignal) {
  const result = preview.parse(await request("counter/closing", signal));
  check(result.shiftId === shift);
  return result;
}
export async function reports(device: string, signal: AbortSignal) {
  const rows = report.array().parse(await request("counter/reports", signal));
  check(rows.every(r => r.statement.deviceId === device && r.statement.openedBy === getSessionSnapshot()?.claims.subject));
  return rows;
}
export async function branchShifts(signal: AbortSignal) {
  return branch.array().parse(await request("branch-shifts", signal));
}
export async function settle(body: Count | Intervention, signal: AbortSignal) {
  const path = "pin" in body ? (body.counted === undefined ? "branch-shifts/approve" : "branch-shifts/force-close") : "counter/close";
  const result = report.parse(await request(path, signal, body));
  check(result.statement.shiftId === body.shiftId);
  return result;
}
