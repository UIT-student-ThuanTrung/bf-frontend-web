import { vi } from "vitest";
import { json, failure, tenantId, ingredientId } from "@/test/inventory-fixtures";
import { z } from "zod";

// MOCK: client state/transport fixtures for existing canonical APIs, never actual-service evidence.
export const productId = "11111111-1111-4111-8111-111111111111";
export const variantId = "22222222-2222-4222-8222-222222222222";
export const groupId = "77777777-7777-4777-8777-777777777777";
export const lessId = "88888888-8888-4888-8888-888888888888";
export const toppingId = "99999999-9999-4999-8999-999999999999";
export const material = { ingredientId, tenantId, ingredientCode: "TEA", name: "Trà", kind: "RAW", baseUnit: "kg", isActive: true };
export const product = { id: productId, tenantId, productCode: "TEA", productName: "Trà sữa", status: "ACTIVE", isTopping: false, variants: [{ id: variantId, sizeCode: "M", sizeName: "Vừa", isActive: true }] };
export const graph = { ownerType: "PRODUCT_VARIANT", ownerId: variantId, productId, active: true, allowedOptionItemIds: [lessId, toppingId], optionGroups: [{ optionGroupId: groupId, groupCode: "OPT", groupName: "Tùy chọn", selectionType: "SINGLE", minSelect: 0, maxSelect: 1, required: false, options: [{ optionItemId: lessId, topping: false, itemCode: "LESS", itemName: "Ít đường" }, { optionItemId: toppingId, topping: true, itemCode: "PEARL", itemName: "Trân châu" }] }] };
export function recipe(version = 1) { return { recipeId: `aaaaaaaa-aaaa-4aaa-8aaa-${String(version).padStart(12, "0")}`, ownerType: "PRODUCT_VARIANT", ownerId: variantId, version, effectiveFrom: "2026-12-13T00:00:00Z", status: "PUBLISHED", lines: [{ ingredientId, quantity: 30, unit: "g", wastePct: 10, stockUnit: "kg", conversionFactor: 1000 }], optionPolicies: [{ optionGroupId: groupId, impact: "DISPLAY_ONLY", options: [] }] }; }
export function recipeService() {
  const state = { rows: [recipe()], unknown: false, writes: 0, missing: false };
  const handler = vi.fn(async (url: string, options?: RequestInit) => {
    const path = new URL(url).pathname;
    if (path === "/api/v1/products") return json([product]);
    if (path === "/api/v1/ingredients") return json({ content: [material], page: Number(new URL(url).searchParams.get("page")), totalPages: 1 });
    if (path.includes("/recipe-owners/")) return json(path.endsWith(toppingId) ? { ownerType: "OPTION_ITEM", ownerId: toppingId, productId: null, active: true, allowedOptionItemIds: [], optionGroups: [] } : graph);
    if (path.endsWith("/versions") && options?.method === "POST") {
      state.writes++; const input = z.object({ lines: z.array(z.object({ ingredientId: z.string(), quantity: z.number(), unit: z.string(), wastePct: z.number() })) }).parse(JSON.parse(String(options.body)));
      const next = { ...recipe(state.rows.length + 1), lines: input.lines.map(row => ({ ...row, stockUnit: "kg", conversionFactor: 1000 })) }; state.rows.unshift(next);
      if (state.unknown) throw new TypeError("MOCK lost acknowledgement");
      return json(next);
    }
    if (path.endsWith("/versions")) return json(state.rows);
    if (path.endsWith("/deductions")) return json({ at: "2026-12-13T00:00:00Z", recipes: [], deductions: [], warnings: [{ ownerType: "PRODUCT_VARIANT", ownerId: variantId, message: "Thiếu công thức; vẫn được bán" }] });
    if (path.includes("/recipes/owners/")) return state.missing ? failure("Chưa có công thức", 404) : json(state.rows[0]);
    return failure("MOCK endpoint chưa khai báo", 404);
  });
  vi.stubGlobal("fetch", handler); return { state, handler };
}
