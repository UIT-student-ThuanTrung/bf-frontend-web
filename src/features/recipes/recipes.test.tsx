import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { onlineManager } from "@tanstack/react-query";
import { startSession, endSession } from "@/shared/auth/session";
import { RecipePage } from "@/features/recipes/pages/RecipePage";
import { inventoryView, ingredient, page, token, ingredientId, failure, json, otherId, bodyOf } from "@/test/inventory-fixtures";
import { recipeService, variantId, productId, groupId, lessId, toppingId, material } from "@/test/recipe-fixtures";

async function openRecipe() {
  inventoryView(<RecipePage />);
  await screen.findByRole("option", { name: /Trà sữa/ }); fireEvent.change(screen.getByLabelText("Món"), { target: { value: productId } });
  fireEvent.change(screen.getByLabelText("Size"), { target: { value: variantId } }); await waitFor(() => expect(screen.getByRole("button", { name: "Tạo phiên bản mới" })).toBeEnabled());
}
async function draft() {
  await openRecipe(); fireEvent.click(screen.getByRole("button", { name: "Tạo phiên bản mới" }));
  fireEvent.change(screen.getByLabelText("Nguyên liệu 1"), { target: { value: ingredientId } });
  fireEvent.change(screen.getByLabelText("Định lượng 1"), { target: { value: "30" } });
  fireEvent.change(screen.getByLabelText("Đơn vị 1"), { target: { value: "g" } });
  fireEvent.change(screen.getByLabelText("Hao hụt % 1"), { target: { value: "10" } });
  fireEvent.change(screen.getByLabelText("Ảnh hưởng nhóm Tùy chọn"), { target: { value: "DISPLAY_ONLY" } });
}
describe("US06 approved recipe workspace — API fixtures MOCK", () => {
  beforeEach(() => { onlineManager.setOnline(true); endSession(); startSession(token()); });
  afterEach(() => { cleanup(); endSession(); vi.restoreAllMocks(); vi.unstubAllGlobals(); onlineManager.setOnline(true); });
  it("loads named Size/normal options/topping, immutable history; no initial write", async () => {
    const service = recipeService(); await openRecipe(); expect(screen.getByRole("option", { name: "Topping · Trân châu" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Xem lịch sử" })); const dialog = within(await screen.findByRole("dialog")); expect(dialog.getByText(/Phiên bản 1/)).toBeInTheDocument(); expect(dialog.queryByRole("button", { name: "Công bố phiên bản" })).not.toBeInTheDocument(); expect(service.state.writes).toBe(0);
  });
  it("new version is blank, never copies old option confirmations", async () => {
    recipeService(); await openRecipe(); fireEvent.click(screen.getByRole("button", { name: "Tạo phiên bản mới" }));
    expect(screen.getByLabelText("Định lượng 1")).toHaveValue(""); expect(screen.getByLabelText("Hao hụt % 1")).toHaveValue(""); expect(screen.getByLabelText("Ảnh hưởng nhóm Tùy chọn")).toHaveValue("");
  });
  it("tìm trong công thức không tự công bố hoặc xóa dòng đã chọn", async () => {
    const service = recipeService();
    const handler = service.handler.getMockImplementation()!;
    vi.stubGlobal("fetch", vi.fn(async (url: string, options?: RequestInit) =>
      new URL(url).searchParams.get("q") === "xyz" ? json(page([])) :
        new URL(url).searchParams.get("q") === "BOT" ? json(page([{ ...ingredient, ...material }])) : handler(url, options)));
    await draft();
    const search = screen.getByLabelText("Tìm nguyên liệu 1");
    fireEvent.change(search, { target: { value: "xyz" } });
    fireEvent.keyDown(search, { key: "Enter" });
    expect(await screen.findByText("Không tìm thấy nguyên liệu thô đang dùng.")).toBeVisible();
    expect(screen.getByLabelText("Nguyên liệu 1")).toHaveValue(ingredientId);
    expect(screen.getByLabelText("Định lượng 1")).toHaveValue("30");
    fireEvent.change(search, { target: { value: "BOT" } });
    fireEvent.keyDown(search, { key: "Enter" });
    await waitFor(() => expect(screen.queryByText("Đang tìm nguyên liệu…")).toBeNull());
    expect(service.state.writes).toBe(0);
  });
  it("publishes explicit new version once and shows authoritative returned version", async () => {
    const service = recipeService(); await draft(); fireEvent.click(screen.getByRole("button", { name: "Công bố phiên bản" })); fireEvent.click(screen.getByRole("button", { name: "Công bố phiên bản" }));
    expect(await screen.findByText("Đã công bố phiên bản2.")).toBeInTheDocument(); expect(service.state.writes).toBe(1); expect(service.state.rows).toHaveLength(2);
  });
  it("original GWT sends three independent materials with g/ml/quả quantities", async () => {
    const service = recipeService(); const handler = service.handler.getMockImplementation(); if (!handler) throw new Error("MOCK handler missing");
    const milk = { ...material, ingredientId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", name: "Sữa tươi", ingredientCode: "MILK", baseUnit: "l" };
    const kumquat = { ...material, ingredientId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", name: "Tắc", ingredientCode: "TAK", baseUnit: "quả" };
    const fetcher = vi.fn(async (url: string, options?: RequestInit) => new URL(url).pathname === "/api/v1/ingredients" ? json({ content: [material, milk, kumquat], page: 0, totalPages: 1 }) : handler(url, options)); vi.stubGlobal("fetch", fetcher);
    await draft(); fireEvent.click(screen.getByRole("button", { name: "Thêm nguyên liệu" })); fireEvent.click(screen.getByRole("button", { name: "Thêm nguyên liệu" }));
    for (const [index, ingredient, amount, unit] of [[2, milk.ingredientId, "150", "ml"], [3, kumquat.ingredientId, "4", "quả"]] as const) {
      fireEvent.change(screen.getByLabelText(`Nguyên liệu ${index}`), { target: { value: ingredient } }); fireEvent.change(screen.getByLabelText(`Định lượng ${index}`), { target: { value: amount } }); fireEvent.change(screen.getByLabelText(`Đơn vị ${index}`), { target: { value: unit } }); fireEvent.change(screen.getByLabelText(`Hao hụt % ${index}`), { target: { value: "0" } });
    }
    fireEvent.click(screen.getByRole("button", { name: "Công bố phiên bản" })); await screen.findByText("Đã công bố phiên bản2."); const call = fetcher.mock.calls.find(([, options]) => options?.method === "POST");
    expect(bodyOf(call?.[1])).toMatchObject({ lines: [{ ingredientId, quantity: 30, unit: "g" }, { ingredientId: milk.ingredientId, quantity: 150, unit: "ml" }, { ingredientId: kumquat.ingredientId, quantity: 4, unit: "quả" }] });
  });
  it("explicit final quantities including0, no inferred percentage from ít đường label", async () => {
    const service = recipeService(); await draft(); fireEvent.change(screen.getByLabelText("Ảnh hưởng nhóm Tùy chọn"), { target: { value: "ADJUSTS_BASE" } });
    fireEvent.change(screen.getByLabelText("Quy tắc Ít đường"), { target: { value: "SET_QUANTITIES" } }); fireEvent.click(screen.getByRole("button", { name: "Thêm lượng cuối cùng cho Ít đường" }));
    fireEvent.change(screen.getByLabelText("Nguyên liệu thay thế 1"), { target: { value: ingredientId } }); fireEvent.change(screen.getByLabelText("Lượng cuối cùng 1"), { target: { value: "0" } }); fireEvent.change(screen.getByLabelText("Đơn vị thay thế 1"), { target: { value: "g" } });
    fireEvent.click(screen.getByRole("button", { name: "Công bố phiên bản" })); await screen.findByText("Đã công bố phiên bản2."); const call = service.handler.mock.calls.find(([, options]) => options?.method === "POST");
    expect(bodyOf(call?.[1])).toMatchObject({ optionPolicies: [{ optionGroupId: groupId, impact: "ADJUSTS_BASE", options: [{ optionItemId: lessId, action: "SET_QUANTITIES", replacements: [{ quantity: 0 }] }] }] });
  });
  it("network acknowledgement loss blocks replay until explicit server-history review", async () => {
    const service = recipeService(); service.state.unknown = true; await draft(); fireEvent.click(screen.getByRole("button", { name: "Công bố phiên bản" }));
    await screen.findByText(/Chưa xác định kết quả công bố/); expect(screen.getByRole("button", { name: "Công bố phiên bản" })).toBeDisabled(); expect(service.state.writes).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Kiểm tra lịch sử máy chủ" })); const dialog = await screen.findByRole("dialog"); expect(within(dialog).getByText(/Phiên bản 2/)).toBeInTheDocument(); fireEvent.click(within(dialog).getByRole("button", { name: "Đóng" }));
    const allow = screen.getByRole("button", { name: "Cho phép thao tác mới" }); expect(allow).toBeDisabled(); fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đã đối chiếu lịch sử/ })); fireEvent.click(allow); expect(screen.getByRole("button", { name: "Công bố phiên bản" })).toBeEnabled(); expect(service.state.writes).toBe(1);
  });
  it("server400 retains inputs and allows correction without uncertain-outcome banner", async () => {
    const service = recipeService(); const handler = service.handler.getMockImplementation(); vi.stubGlobal("fetch", vi.fn(async (url: string, options?: RequestInit) => options?.method === "POST" ? failure("Đơn vị không tương thích", 400) : handler!(url, options)));
    await draft(); fireEvent.click(screen.getByRole("button", { name: "Công bố phiên bản" })); expect(await screen.findByText("Đơn vị không tương thích")).toBeInTheDocument(); expect(screen.getByLabelText("Định lượng 1")).toHaveValue("30"); expect(screen.queryByText(/Chưa xác định kết quả công bố/)).not.toBeInTheDocument();
  });
  it("shows missing-recipe warning and explicit preview options; GET never writes", async () => {
    const service = recipeService(); service.state.missing = true; await openRecipe(); expect(await screen.findByText(/Thiếu công thức hiệu lực/)).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Ít đường" })).not.toBeChecked(); fireEvent.change(screen.getByLabelText("Số lượng bán"), { target: { value: "2" } }); fireEvent.click(screen.getByRole("button", { name: "Xem dự toán" }));
    expect(await screen.findByText(/Thiếu công thức; vẫn được bán/)).toBeInTheDocument(); expect(service.state.writes).toBe(0);
  });
  it("topping selection uses OPTION_ITEM ID and resets normal-option policy form", async () => {
    recipeService(); await openRecipe(); fireEvent.change(screen.getByLabelText("Công thức cần xem"), { target: { value: toppingId } });
    await screen.findByRole("heading", { name: "Công thức topping" }); expect(screen.queryByRole("form", { name: "Phiên bản công thức mới" })).not.toBeInTheDocument();
  });
  it("empty catalog and read503/retry never fabricate recipe data", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.includes("products") ? json([]) : json({ content: [material], page: 0, totalPages: 1 })));
    inventoryView(<RecipePage />); expect(await screen.findByText(/Chưa có món đang hoạt động phù hợp/)).toBeInTheDocument(); expect(screen.queryByRole("button", { name: "Công bố phiên bản" })).not.toBeInTheDocument();
  });
  it("offline blocks publication and does not queue writes", async () => {
    const service = recipeService(); await draft(); vi.spyOn(navigator, "onLine", "get").mockReturnValue(false); fireEvent(window, new Event("offline"));
    expect(screen.getByRole("button", { name: "Công bố phiên bản" })).toBeDisabled(); expect(screen.getByText(/Mất kết nối/)).toBeInTheDocument(); expect(service.state.writes).toBe(0);
  });
  it("catalog search clears old target/draft so hidden selected options cannot publish the wrong recipe", async () => {
    const service = recipeService(); await draft(); fireEvent.change(screen.getByLabelText("Tìm món"), { target: { value: "Món khác" } });
    expect(screen.getByLabelText("Món")).toHaveValue(""); expect(screen.queryByRole("form", { name: "Phiên bản công thức mới" })).not.toBeInTheDocument(); expect(service.state.writes).toBe(0);
  });
  it("editing preview inputs hides the previous result until the next explicit calculation", async () => {
    const service = recipeService(); await openRecipe(); fireEvent.change(screen.getByLabelText("Số lượng bán"), { target: { value: "1" } }); fireEvent.click(screen.getByRole("button", { name: "Xem dự toán" })); await screen.findByText(/Thiếu công thức; vẫn được bán/);
    fireEvent.change(screen.getByLabelText("Số lượng bán"), { target: { value: "2" } }); expect(screen.queryByText(/Thiếu công thức; vẫn được bán/)).not.toBeInTheDocument(); expect(service.state.writes).toBe(0);
  });
  it("actor switch unmounts old draft and selection", async () => {
    recipeService(); await draft(); act(() => startSession(token({ sub: otherId }))); await screen.findByRole("option", { name: /Trà sữa/ });
    expect(screen.queryByRole("form", { name: "Phiên bản công thức mới" })).not.toBeInTheDocument(); expect(screen.getByLabelText("Món")).toHaveValue("");
  });
});
