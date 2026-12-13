import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { endSession, startSession } from "@/shared/auth/session";
import { token, otherId, json, failure } from "@/test/inventory-fixtures";
import { recipeService, recipe, graph, material, product, variantId, toppingId } from "@/test/recipe-fixtures";
import * as api from "@/features/recipes/api/recipe-api";
const target: api.Target = { ownerType: "PRODUCT_VARIANT", ownerId: variantId };
const signal = () => new AbortController().signal;
describe("US06 canonical API, MOCK transport", () => {
  beforeEach(() => { endSession(); startSession(token()); }); afterEach(() => { endSession(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  it("only OWNER/MANAGER, no forged tenant/branch/user headers or invented idempotency header", async () => {
    const service = recipeService(); await api.publish(target, { lines: [], optionPolicies: [] }, signal());
    const h = new Headers(service.handler.mock.calls[0][1]?.headers); expect(h.has("Authorization")).toBe(true);
    for (const key of ["X-Tenant-Id", "X-Branch-Id", "X-User-Id", "Idempotency-Key"]) expect(h.has(key)).toBe(false);
    startSession(token({ role: "STOREKEEPER" })); await expect(api.history(target, signal())).rejects.toMatchObject({ status: 403 }); expect(service.handler).toHaveBeenCalledTimes(1);
  });
  it("reads human labels and topping owner IDs, not product UUID", async () => { recipeService(); const owner = await api.owner(target, signal()); expect(owner.optionGroups[0]?.options[0]?.itemName).toBe("Ít đường"); expect((await api.owner({ ownerType: "OPTION_ITEM", ownerId: toppingId }, signal())).ownerId).toBe(toppingId); });
  it("foreign-tenant products/materials and wrong target response fail closed", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json([{ ...product, tenantId: otherId }]))); await expect(api.products(signal())).rejects.toMatchObject({ status: 502 });
    vi.stubGlobal("fetch", vi.fn(async () => json({ content: [{ ...material, tenantId: otherId }], page: 0, totalPages: 1 }))); await expect(api.materials(signal())).rejects.toMatchObject({ status: 502 });
    vi.stubGlobal("fetch", vi.fn(async () => json({ ...recipe(), ownerId: toppingId }))); await expect(api.publish(target, { lines: [] }, signal())).rejects.toMatchObject({ status: 502 });
  });
  it("only current404 after a valid owner becomes missing; owner404/503 are errors", async () => {
    const s = recipeService(); s.state.missing = true; expect(await api.current(target, signal())).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => failure("Owner absent", 404))); await expect(api.current(target, signal())).rejects.toMatchObject({ status: 404 });
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.includes("recipe-owners") ? json(graph) : failure("Provider unavailable", 503))); await expect(api.current(target, signal())).rejects.toMatchObject({ status: 503 });
  });
  it("reads beyond first material page with tenant checks", async () => {
    const f = vi.fn(async (url: string) => { const page = Number(new URL(url).searchParams.get("page")); return json({ content: [{ ...material, ingredientId: page ? otherId : material.ingredientId }], page, totalPages: 2 }); }); vi.stubGlobal("fetch", f);
    expect(await api.materials(signal())).toHaveLength(2); expect(f).toHaveBeenCalledTimes(2);
  });
  it("preview passes explicit quantity/options/historical at with GET, no stock mutation", async () => {
    const s = recipeService(); await api.preview(variantId, "2", [toppingId], "2026-12-13T00:00:00Z", signal()); const [url, options] = s.handler.mock.calls[0]; const parsed = new URL(url);
    expect(parsed.searchParams.get("optionItemIds")).toBe(toppingId); expect(parsed.searchParams.get("quantity")).toBe("2"); expect(parsed.searchParams.get("at")).toBe("2026-12-13T00:00:00Z"); expect(options?.method).toBeUndefined(); expect(s.state.writes).toBe(0);
  });
  it("preserves exact preview quantity without an invented scale cap or numeric rounding", async () => {
    const service = recipeService(); const amount = "12345678901234567890.000000000001"; await api.preview(variantId, amount, [], undefined, signal());
    expect(new URL(service.handler.mock.calls[0][0]).searchParams.get("quantity")).toBe(amount);
  });
  it("preview rejects zero/negative/non-decimal input without making a request", async () => {
    const service = recipeService(); for (const value of ["", "0", "0.000", "-1", "NaN", "Infinity"]) await expect(api.preview(variantId, value, [], undefined, signal())).rejects.toThrow(); expect(service.handler).not.toHaveBeenCalled();
  });
  it("late response after actor/tenant switch is discarded", async () => {
    let resolve: ((r: Response) => void) | undefined; vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(r => { resolve = r; })));
    const request = api.history(target, signal()); await vi.waitFor(() => expect(resolve).toBeDefined()); startSession(token({ sub: otherId })); resolve?.(json([recipe()])); await expect(request).rejects.toMatchObject({ name: "AbortError" });
  });
});
