import { z } from "zod";
import { apiClient, ApiError } from "@/shared/api/client";
import type { components, paths } from "@/shared/api/generated/schema";
import { getSessionSnapshot, getSessionEpoch } from "@/shared/auth/session";
import { canAccessArea, canManageInventory } from "@/shared/auth/roles";
import { balanceSchema, ingredientSchema, movementSchema, pageSchema, receiptSchema, supplierSchema } from "@/features/inventory/api/schemas";
import { safeFilename } from "@/features/inventory/lib/inventory-format";

// Nguồn: canonical gateway.json tại Docs/main8c11553 (12/12/2026), US40/45, SCR-ADM-06/07/STK-01.
type Schema = components["schemas"];
export type CreateIngredient = Schema["CreateIngredient"];
export type PatchIngredient = Pick<Schema["PatchIngredient"], "name" | "minStock" | "isActive" | "allowDuplicateName">;
export type Opening = Schema["Opening"];
export type BalanceFilters = Pick<NonNullable<paths["/api/v1/stock-balances"]["get"]["parameters"]["query"]>, "q" | "isActive" | "belowMin">;
export type MovementFilters = Pick<NonNullable<paths["/api/v1/stock-movements"]["get"]["parameters"]["query"]>, "ingredientId" | "reason" | "from" | "to">;
const root = "/api/v1/ingredients";
const target = (id: string) => `${root}/${encodeURIComponent(id)}`;
function scope(stock = false, write = false) {
  const session = getSessionSnapshot();
  if (!session || session.claims.profile !== "tenant" || !canAccessArea(session.claims.role, "warehouse")) throw new ApiError("Phiên không có quyền truy cập kho.", 403);
  if (write && !canManageInventory(session.claims.role)) throw new ApiError("Chỉ chủ cửa hàng hoặc quản lý được sửa danh mục.", 403);
  if (stock && !session.claims.branchId) throw new ApiError("Chưa có chi nhánh làm việc được xác thực.", 403);
  return session.claims;
}
function assertTenant(rows: { tenantId: string }[], tenantId: string) {
  if (rows.some(row => row.tenantId !== tenantId)) throw new ApiError("Dữ liệu không khớp gian hàng hiện tại.", 502);
}
function assertStock(rows: { tenantId: string; branchId: string }[], tenantId: string, branchId?: string) {
  assertTenant(rows, tenantId);
  if (rows.some(row => row.branchId !== branchId)) throw new ApiError("Dữ liệu không khớp chi nhánh hiện tại.", 502);
}
export async function listIngredients(q: string, isActive: boolean | undefined, page: number, size: number, signal: AbortSignal) {
  const who = scope();
  const data = pageSchema(ingredientSchema).parse(await apiClient(root, { params: { q, isActive, page, size }, signal }));
  assertTenant(data.content, who.tenantId); return data;
}
export async function lookupIngredients(q: string, signal: AbortSignal) {
  const who = scope(); const data = z.array(ingredientSchema).parse(await apiClient(root + "/lookup", { params: { q }, signal }));
  assertTenant(data, who.tenantId); return data;
}
export async function ingredientDetail(id: string, signal: AbortSignal) {
  const who = scope(); const result = await apiClient(target(id), { signal, responseMode: "metadata" });
  const ingredient = ingredientSchema.parse(result.data); assertTenant([ingredient], who.tenantId);
  if (ingredient.ingredientId !== id) throw new ApiError("Nguyên liệu trả về không khớp yêu cầu.", 502);
  return { ingredient, etag: result.headers.get("ETag") };
}
export async function createIngredient(body: CreateIngredient, signal: AbortSignal) {
  const who = scope(false, true);
  const data = ingredientSchema.parse(await apiClient(root, { method: "POST", body, signal }));
  assertTenant([data], who.tenantId); return data;
}
export async function patchIngredient(id: string, etag: string | null, body: PatchIngredient, signal: AbortSignal) {
  const who = scope(false, true);
  if (!etag) throw new ApiError("Thiếu phiên bản dữ liệu. Tải lại nguyên liệu trước khi sửa.", 428);
  const data = ingredientSchema.parse(await apiClient(target(id), { method: "PATCH", headers: { "If-Match": etag }, body, signal }));
  assertTenant([data], who.tenantId);
  if (data.ingredientId !== id) throw new ApiError("Nguyên liệu trả về không khớp yêu cầu.", 502);
  return data;
}
export async function openingStock(id: string, body: Opening, signal: AbortSignal) {
  const who = scope(true, true);
  const data = receiptSchema.parse(await apiClient(target(id) + "/opening-stock", { method: "POST", body, signal }));
  assertStock([data], who.tenantId, who.branchId);
  if (data.ingredientId !== id || data.confirmKey !== body.confirmKey || data.quantity !== body.quantity || data.unitCost !== body.unitCost) throw new ApiError("Phiếu đầu kỳ không khớp lần xác nhận. Hãy kiểm tra thẻ kho trước khi thử lại.", 502);
  return data;
}
export async function setBarcode(id: string, value: string, signal: AbortSignal) {
  scope(false, true); const body: Schema["Barcode"] = { barcode: value };
  await apiClient(target(id) + "/barcode", { method: "PUT", body, signal });
}
export async function suppliers(page: number, signal: AbortSignal) {
  scope(); return pageSchema(supplierSchema).parse(await apiClient("/api/v1/suppliers", { params: { page, size: 20 }, signal }));
}
export async function balances(filters: BalanceFilters, page: number, size: number, signal: AbortSignal) {
  const who = scope(true);
  const data = pageSchema(balanceSchema).parse(await apiClient("/api/v1/stock-balances", { params: { ...filters, page, size }, signal }));
  assertStock(data.content, who.tenantId, who.branchId); return data;
}
export async function balance(id: string, signal: AbortSignal) {
  const who = scope(true); const data = balanceSchema.parse(await apiClient(`/api/v1/stock-balances/${encodeURIComponent(id)}`, { signal }));
  assertStock([data], who.tenantId, who.branchId);
  if (data.ingredientId !== id) throw new ApiError("Tồn kho trả về không khớp nguyên liệu.", 502);
  return data;
}
export async function movements(filters: MovementFilters, page: number, size: number, signal: AbortSignal) {
  const who = scope(true);
  const data = pageSchema(movementSchema).parse(await apiClient("/api/v1/stock-movements", { params: { ...filters, page, size }, signal }));
  assertStock(data.content, who.tenantId, who.branchId);
  if (data.content.some(row => row.ingredientId !== filters.ingredientId)) throw new ApiError("Thẻ kho trả về không khớp nguyên liệu.", 502);
  return data;
}
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
async function workbook(endpoint: string, params: Record<string, string | number | boolean | undefined>, fallback: string, signal: AbortSignal) {
  scope(true); const epoch = getSessionEpoch();
  const data = await apiClient(endpoint, { params, signal, responseMode: "blob" });
  if (data.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== XLSX || data.data.size === 0) throw new ApiError("Máy chủ không trả về tệp Excel hợp lệ.", 502);
  return { blob: data.data, filename: safeFilename(data.headers.get("Content-Disposition"), fallback), epoch };
}
export function exportBalances(filters: BalanceFilters, signal: AbortSignal) {
  const { q, isActive, belowMin } = filters;
  return workbook("/api/v1/stock-balances/export", { q, isActive, belowMin }, "stock-balances.xlsx", signal);
}
export function exportMovements(filters: MovementFilters, signal: AbortSignal) {
  const { ingredientId, reason, from, to } = filters;
  return workbook("/api/v1/stock-movements/export", { ingredientId, reason, from, to }, "stock-movements.xlsx", signal);
}
export function saveWorkbook(file: { blob: Blob; filename: string; epoch: number }) {
  if (getSessionEpoch() !== file.epoch) throw new DOMException("Ngữ cảnh đã thay đổi", "AbortError");
  const url = URL.createObjectURL(file.blob); const link = document.createElement("a");
  link.href = url; link.download = file.filename; link.style.display = "none";
  document.body.append(link); link.click(); link.remove(); URL.revokeObjectURL(url);
}
