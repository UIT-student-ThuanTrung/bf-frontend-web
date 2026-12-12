import { z } from "zod";
import { vi } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { ReactNode } from "react";
import { AppProviders } from "@/app/providers";
import { getSessionSnapshot } from "@/shared/auth/session";
import { tenantId, otherId, token } from "@/test/cp4-fixtures";

// MOCK: contract fixtures của endpoints canonical đã tồn tại; không phải dữ liệu hoặc credential thật.
export { tenantId, otherId, token };
export const branchA = "33333333-3333-4333-8333-333333333333";
export const branchB = "44444444-4444-4444-8444-444444444444";
export const ingredientId = "55555555-5555-4555-8555-555555555555";
export const receiptId = "66666666-6666-4666-8666-666666666666";
export const branchRows = [
  { branchId: branchA, branchCode: "A", name: "Kho A", timezone: "Asia/Ho_Chi_Minh" },
  { branchId: branchB, branchCode: "B", name: "Kho B", timezone: "Asia/Ho_Chi_Minh" },
];
export const ingredient = { ingredientId, tenantId, ingredientCode: "BOT", name: "Bột mì", kind: "RAW", baseUnit: "kg", groupName: null, defaultSupplierId: null, avgCost: 1200.25, minStock: 0, isActive: true, version: 1, units: [{ unitName: "túi", factorToBase: 5 }] };
export const balanceRow = { ingredientId, tenantId, branchId: branchA, ingredientCode: "BOT", name: "Bột mì", baseUnit: "kg", quantity: 0, avgCost: 1200.25, minStock: 0, stockValue: null, belowMin: false, isActive: true };
export const movement = { movementId: "9223372036854775806", tenantId, branchId: branchA, ingredientId, qtyChange: 2.125, balanceAfter: 7.125, reason: "RECEIPT", refType: "STOCK_RECEIPT", refId: receiptId, costAtMoment: null, effectiveCostAtMoment: 1200.25, valuationAdjustment: 0, createdAt: "2026-12-12T03:00:00Z", createdBy: null };
export const page = (content: unknown[], pageNumber = 0, size = 20, total = content.length) => ({ content, page: pageNumber, size, totalElements: total, totalPages: Math.ceil(total / size) });
export function json(data: unknown, status = 200, headers: Record<string, string> = {}) { return new Response(JSON.stringify({ success: status < 400, data, message: status < 400 ? "OK" : "Yêu cầu bị từ chối" }), { status, headers: { "Content-Type": "application/json", ...headers } }); }
export function failure(message: string, status: number) { return new Response(JSON.stringify({ success: false, message }), { status, headers: { "Content-Type": "application/json" } }); }
export function bodyOf(options?: RequestInit): Record<string, unknown> { return z.record(z.string(), z.unknown()).parse(typeof options?.body === "string" ? JSON.parse(options.body) : {}); }
export function branchContext() {
  const session = getSessionSnapshot(); const owner = session?.claims.role === "OWNER";
  const current = session?.claims.branchId ?? null;
  return { tenantId: session?.claims.tenantId ?? tenantId, currentBranchId: current, canSwitch: owner, branches: owner ? branchRows : branchRows.filter(row => row.branchId === current) };
}
export async function defaultInventoryResponse(url: string, options?: RequestInit): Promise<Response> {
  const parsed = new URL(url); const path = parsed.pathname; const method = options?.method ?? "GET";
  const currentBranch = getSessionSnapshot()?.claims.branchId ?? branchA;
  if (path === "/api/v1/auth/branches") return json(branchContext());
  if (path === "/api/v1/auth/switch-branch") {
    const selected = z.string().parse(bodyOf(options).branchId);
    return json({ accessToken: token({ branch_id: selected }), tokenType: "Bearer", expiresIn: 900, currentBranch: branchRows.find(row => row.branchId === selected) });
  }
  if (path === "/api/v1/auth/logout") return json(null);
  if (path === "/api/v1/ingredients" && method === "GET") return json(page([ingredient], Number(parsed.searchParams.get("page") ?? 0), Number(parsed.searchParams.get("size") ?? 20)));
  if (path === "/api/v1/ingredients/lookup") return json([ingredient]);
  if (path === `/api/v1/ingredients/${ingredientId}` && method === "GET") return json(ingredient, 200, { ETag: '"version-1"' });
  if (path === `/api/v1/ingredients/${ingredientId}` && method === "PATCH") return json({ ...ingredient, ...bodyOf(options), version: 2 });
  if (path === "/api/v1/ingredients" && method === "POST") return json({ ...ingredient, ...bodyOf(options) }, 201, { ETag: '"version-1"' });
  if (path.endsWith("/opening-stock")) return json({ receiptId, ingredientId, tenantId, branchId: currentBranch, ...bodyOf(options) });
  if (path.endsWith("/barcode")) return json(null);
  if (path === "/api/v1/suppliers") return json(page([{ supplierId: otherId, name: "Nhà cung cấp thử", isActive: true }]));
  if (path === "/api/v1/stock-balances") return json(page([{ ...balanceRow, branchId: currentBranch }], Number(parsed.searchParams.get("page") ?? 0), Number(parsed.searchParams.get("size") ?? 20)));
  if (path === `/api/v1/stock-balances/${ingredientId}`) return json({ ...balanceRow, branchId: currentBranch });
  if (path === "/api/v1/stock-movements") return json(page([{ ...movement, branchId: currentBranch }], Number(parsed.searchParams.get("page") ?? 0), Number(parsed.searchParams.get("size") ?? 20)));
  if (path.endsWith("/export")) return new Response(new Blob([new Uint8Array([80, 75, 3, 4])]), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": 'attachment; filename="stock.xlsx"' } });
  return failure("Endpoint chưa được fixture khai báo", 404);
}
export const mockInventory = (handler = defaultInventoryResponse) => {
  const fetcher = vi.fn<(url: string, options?: RequestInit) => Promise<Response>>(handler);
  vi.stubGlobal("fetch", fetcher); return fetcher;
};
export function inventoryView(children: ReactNode) { return render(<AppProviders><MemoryRouter>{children}</MemoryRouter></AppProviders>); }
