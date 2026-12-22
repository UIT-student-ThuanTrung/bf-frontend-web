import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { onlineManager } from "@tanstack/react-query";
import { Route, Routes } from "react-router";
import { AdminLayout } from "@/features/admin/AdminLayout";
import { endSession, getSessionSnapshot, startSession } from "@/shared/auth/session";
import { AdminIngredientsPage, AdminStockPage, WarehousePage } from "@/features/inventory/pages/InventoryPages";
import { movement, balanceRow, bodyOf, branchA, branchB, defaultInventoryResponse, failure, ingredient, ingredientId, inventoryView, json, mockInventory, page, receiptId, tenantId, token } from "@/test/inventory-fixtures";

describe("Inventory screens theo approved scope", () => {
  beforeEach(() => { onlineManager.setOnline(true); endSession(); localStorage.clear(); startSession(token({ branch_id: branchA }), Date.now(), "Gian hàng thử"); });
  afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); vi.restoreAllMocks(); onlineManager.setOnline(true); });
  it("tổng hợp mọi trang theo bộ lọc, không cộng thiếu giá vốn hoặc báo sai khi tồn âm bằng 0", async () => {
    mockInventory(async (url, options) => {
      const u = new URL(url);
      if (u.pathname !== "/api/v1/stock-balances" || u.searchParams.has("isActive")) return defaultInventoryResponse(url, options);
      const size = Number(u.searchParams.get("size"));
      const n = Number(u.searchParams.get("page"));
      const rows = Array.from({ length: 101 }, (_, index) => ({
        ...balanceRow, ingredientId: crypto.randomUUID(), quantity: index === 100 ? -1 : 1,
        stockValue: index === 100 ? -1000 : 1000, belowMin: index === 100,
      }));
      if (u.searchParams.get("q")) return json(page([balanceRow], 0, size, 1));
      return json(page(rows.slice(n * size, (n + 1) * size), n, size, rows.length));
    });
    inventoryView(<AdminStockPage />);
    const grid = within(await screen.findByLabelText("Tổng quan tồn kho"));
    expect(grid.getByText("101")).toBeVisible();
    expect(grid.getByText(/99.000/)).toBeVisible();
    expect(grid.getAllByText("1")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Trang sau" }));
    expect(grid.getByText(/99.000/)).toBeVisible();
    fireEvent.change(screen.getByLabelText("Tìm tồn theo tên hoặc mã"), { target: { value: "BOT" } });
    fireEvent.click(screen.getByRole("button", { name: "Lọc tồn kho" }));
    expect(await screen.findByText("Không có nguyên liệu âm kho")).toBeVisible();
    expect(screen.getByText("Chưa đủ dữ liệu")).toBeVisible();
  });
  it("không hiển thị tổng một phần khi danh sách lặp lại nguyên liệu giữa các trang", async () => {
    mockInventory(async (url, options) => {
      const u = new URL(url);
      if (u.pathname === "/api/v1/stock-balances" && !u.searchParams.has("isActive"))
        return json(page([balanceRow], Number(u.searchParams.get("page")), 1, 2));
      return defaultInventoryResponse(url, options);
    });
    inventoryView(<AdminStockPage />);
    expect(await screen.findByText(/Chưa tải đủ dữ liệu để tính tổng/)).toBeVisible();
    expect(screen.queryByLabelText("Tổng quan tồn kho")).toBeNull();
    expect(screen.getByRole("table", { name: "Danh sách tồn kho" })).toBeVisible();
  });
  it.each([branchA, branchB])("chỉ mở phiếu nhập đúng chi nhánh %s", async branchId => {
    const fetcher = mockInventory(async (url, options) => {
      const path = new URL(url).pathname;
      if (path === "/api/v1/stock-movements") return json(page([{ ...movement, refType: "PURCHASE_RECEIPT_LINE", sourceDocumentId: ingredientId }]));
      if (path === "/api/v1/stock-receipts/" + ingredientId) return json({
        tenantId, branchId, receiptId: ingredientId,
        lines: [{ lineId: movement.refId, rawName: "Bột nguyên liệu", purchaseUnit: "kg", quantity: 5 }],
      });
      return defaultInventoryResponse(url, options);
    });
    inventoryView(<AdminStockPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Thẻ kho BOT" }, { timeout: 4000 }));
    const summary = await screen.findByText(/Phiếu nhập #/);
    expect(fetcher.mock.calls.some(([url]) => String(url).includes("/stock-receipts/"))).toBe(false);
    fireEvent.click(summary);
    if (branchId === branchA) expect(await screen.findByText("Bột nguyên liệu · 5 kg")).toBeInTheDocument();
    else {
      await screen.findByText(/Chứng từ không khớp/);
      expect(screen.queryByText(/Bột nguyên liệu/)).toBeNull();
    }
  });
  it("loading/empty/error/manual retry giữ bộ lọc, không bịa data", async () => {
    let finish: ((value: Response) => void) | undefined; let first = true;
    const fetcher = mockInventory(async (url, options) => {
      if (new URL(url).pathname === "/api/v1/ingredients") {
        if (first) { first = false; return new Promise(resolve => { finish = resolve; }); }
        return json(page([]));
      }
      return defaultInventoryResponse(url, options);
    });
    inventoryView(<AdminIngredientsPage />); expect(screen.getByText("Đang tải nguyên liệu…")).toBeInTheDocument();
    await waitFor(() => expect(finish).toBeTypeOf("function")); await act(async () => { finish?.(failure("Không đọc được danh mục", 503)); });
    expect(await screen.findByText("Không đọc được danh mục")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Thử tải lại" })); expect(await screen.findByText("Chưa có nguyên liệu trong danh mục.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Tên nguyên liệu"), { target: { value: "Không có" } }); fireEvent.click(screen.getByRole("button", { name: "Tìm nguyên liệu" }));
    expect(await screen.findByText(/Không có nguyên liệu khớp bộ lọc/)).toBeInTheDocument(); expect(screen.getByLabelText("Tên nguyên liệu")).toHaveValue("Không có");
    expect(fetcher.mock.calls.some(([url]) => new URL(url).searchParams.get("q") === "Không có")).toBe(true);
  });
  it("STOREKEEPER chỉ đọc catalogue/balance/card, không thấy write hoặc Admin entry", async () => {
    startSession(token({ role: "STOREKEEPER", branch_id: branchA })); const fetcher = mockInventory(); inventoryView(<WarehousePage />);
    expect(await screen.findByRole("table", { name: "Danh sách tồn kho" })).toBeInTheDocument(); expect(screen.queryByRole("button", { name: "Sử dụng chi nhánh" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Thẻ kho BOT" })); expect(await screen.findByText("9223372036854775806")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Nguyên liệu" })); expect(await screen.findByRole("button", { name: "Chi tiết BOT" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Thêm nguyên liệu" })).not.toBeInTheDocument(); expect(screen.queryByRole("link", { name: "Web Admin" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Chi tiết BOT" })); expect(await screen.findByText(/Chế độ chỉ đọc/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Lưu thay đổi" })).not.toBeInTheDocument(); expect(screen.queryByRole("button", { name: "Nhập tồn đầu kỳ" })).not.toBeInTheDocument();
    expect(fetcher.mock.calls.every(([, options]) => !options?.method || options.method === "GET")).toBe(true);
  });
  it("stock branch chưa xác định bị chặn, tenant catalogue vẫn đọc được", async () => {
    startSession(token()); mockInventory(async (url, options) => new URL(url).pathname === "/api/v1/auth/branches" ? json({ tenantId, currentBranchId: null, branches: [], canSwitch: false }) : defaultInventoryResponse(url, options));
    inventoryView(<WarehousePage />); expect(await screen.findByText(/Chưa có chi nhánh hoạt động đủ điều kiện/)).toBeInTheDocument(); expect(screen.queryByRole("table", { name: "Danh sách tồn kho" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Nguyên liệu" })); expect(await screen.findByText("Bột mì")).toBeInTheDocument();
  });
  it("server switch hủy response branch A đến muộn và không flash dataset cũ", async () => {
    let finish: ((value: Response) => void) | undefined; let oldSignal: AbortSignal | null | undefined;
    mockInventory(async (url, options) => {
      if (new URL(url).pathname === "/api/v1/stock-balances" && getSessionSnapshot()?.claims.branchId === branchA) { oldSignal = options?.signal; return new Promise(resolve => { finish = resolve; }); }
      return defaultInventoryResponse(url, options);
    });
    inventoryView(<Routes><Route element={<AdminLayout />}><Route index element={<AdminStockPage />} /></Route></Routes>);
    await waitFor(() => expect(finish).toBeTypeOf("function"));
    expect(screen.queryByRole("button", { name: "Sử dụng chi nhánh" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Chọn chi nhánh làm việc"), { target: { value: branchB } });
    await waitFor(() => expect(getSessionSnapshot()?.claims.branchId).toBe(branchB)); expect(await screen.findByRole("table", { name: "Danh sách tồn kho" })).toBeInTheDocument();
    await act(async () => { finish?.(json(page([{ ...balanceRow, name: "DỮ LIỆU BRANCH A CŨ" }]))); });
    expect(oldSignal?.aborted).toBe(true); expect(screen.queryByText("DỮ LIỆU BRANCH A CŨ")).not.toBeInTheDocument(); expect(screen.getAllByText(/Kho B/).length).toBeGreaterThan(0);
  });
  it("null valuation khác0 và belowMin dùng boolean từ server, ID BIGINT giữ string", async () => {
    mockInventory(); inventoryView(<AdminStockPage />);
    expect(await screen.findByText("Chưa xác định được giá vốn")).toBeInTheDocument(); expect(screen.queryByText("! Dưới tồn tối thiểu")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Thẻ kho BOT" })); expect(await screen.findByText("9223372036854775806")).toBeInTheDocument(); expect(screen.getAllByText("Chưa xác định").length).toBeGreaterThan(0); expect(screen.getByText("7,125")).toBeInTheDocument();
  });
  it("duplicate warning cần acknowledgement rõ ràng và bị reset khi đổi input", async () => {
    const requests: Record<string, unknown>[] = [];
    mockInventory(async (url, options) => {
      if (new URL(url).pathname === "/api/v1/ingredients" && options?.method === "POST") {
        const body = bodyOf(options); requests.push(body);
        if (!body.allowDuplicateName) return failure("Duplicate name warning; resubmit with allowDuplicateName=true to continue", 409);
        return json({ ...ingredient, ...body }, 201);
      }
      return defaultInventoryResponse(url, options);
    });
    inventoryView(<AdminIngredientsPage />); fireEvent.click(await screen.findByRole("button", { name: "Thêm nguyên liệu" })); const dialog = within(screen.getByRole("dialog"));
    fireEvent.change(dialog.getByLabelText("Mã nguyên liệu"), { target: { value: "BOT" } }); fireEvent.change(dialog.getByLabelText("Tên nguyên liệu"), { target: { value: "Bột mì" } }); fireEvent.change(dialog.getByLabelText("Đơn vị tính trong kho"), { target: { value: "kg" } }); fireEvent.change(dialog.getByLabelText(/Tồn tối thiểu/), { target: { value: "0" } });
    fireEvent.click(dialog.getByRole("button", { name: "Tạo nguyên liệu thô" })); const ack = await dialog.findByRole("checkbox", { name: "Tôi xác nhận vẫn lưu tên trùng" }); expect(ack).not.toBeChecked(); expect(dialog.getByRole("button", { name: "Tạo nguyên liệu thô" })).toBeDisabled();
    fireEvent.click(ack); fireEvent.change(dialog.getByLabelText("Tên nguyên liệu"), { target: { value: "Tên khác" } }); expect(dialog.queryByRole("checkbox", { name: "Tôi xác nhận vẫn lưu tên trùng" })).not.toBeInTheDocument();
    fireEvent.click(dialog.getByRole("button", { name: "Tạo nguyên liệu thô" })); fireEvent.click(await dialog.findByRole("checkbox", { name: "Tôi xác nhận vẫn lưu tên trùng" })); fireEvent.click(dialog.getByRole("button", { name: "Tạo nguyên liệu thô" }));
    expect(await screen.findByText("Đã tạo nguyên liệu. Chưa ghi tồn đầu kỳ.")).toBeInTheDocument(); expect(requests.map(body => body.allowDuplicateName)).toEqual([false, false, true]); expect(requests.every(body => body.kind === "RAW" && !('quantity' in body))).toBe(true);
  });
  it("stale ETag giữ form, chặn ghi lại tới explicit reload", async () => {
    let version = 1; const matches: (string | null)[] = [];
    mockInventory(async (url, options) => {
      if (new URL(url).pathname === `/api/v1/ingredients/${ingredientId}`) {
        if (options?.method === "PATCH") { matches.push(new Headers(options.headers).get("If-Match")); if (version === 1) { version = 2; return failure("Ingredient changed; reload before editing", 412); } return json({ ...ingredient, ...bodyOf(options), version }); }
        return json({ ...ingredient, version }, 200, { ETag: `"version-${version}"` });
      }
      return defaultInventoryResponse(url, options);
    });
    inventoryView(<AdminIngredientsPage />); fireEvent.click(await screen.findByRole("button", { name: "Chi tiết BOT" })); const dialog = within(screen.getByRole("dialog"));
    const input = await dialog.findByLabelText("Tên nguyên liệu"); fireEvent.change(input, { target: { value: "Giữ draft" } }); fireEvent.click(dialog.getByRole("button", { name: "Lưu thay đổi" }));
    expect(await dialog.findByText(/Thông tin nguyên liệu đã thay đổi/)).toBeInTheDocument(); expect(input).toHaveValue("Giữ draft"); expect(dialog.getByRole("button", { name: "Lưu thay đổi" })).toBeDisabled();
    fireEvent.click(dialog.getByRole("button", { name: "Tải lại thông tin và bỏ thay đổi chưa lưu" })); await waitFor(() => expect(dialog.getByLabelText("Tên nguyên liệu")).toHaveValue("Bột mì"));
    fireEvent.change(dialog.getByLabelText("Tên nguyên liệu"), { target: { value: "Đã review" } }); fireEvent.click(dialog.getByRole("button", { name: "Lưu thay đổi" })); await screen.findByText(/Đã cập nhật nguyên liệu/); expect(matches).toEqual(['"version-1"', '"version-2"']);
  });
  it("opening double-submit chỉ gửi1, lost response giữ key/content qua đóng mở dialog", async () => {
    const requests: Record<string, unknown>[] = []; let reject: ((error: Error) => void) | undefined;
    mockInventory(async (url, options) => {
      if (new URL(url).pathname.endsWith("/opening-stock")) {
        const body = bodyOf(options); requests.push(body);
        if (requests.length === 1) return new Promise((_resolve, fail) => { reject = fail; });
        return json({ receiptId, ingredientId, tenantId, branchId: branchA, ...body });
      }
      return defaultInventoryResponse(url, options);
    });
    inventoryView(<AdminIngredientsPage />); fireEvent.click(await screen.findByRole("button", { name: "Chi tiết BOT" })); fireEvent.click(await screen.findByRole("button", { name: "Nhập tồn đầu kỳ" }));
    const dialog = within(screen.getByRole("dialog")); fireEvent.change(dialog.getByLabelText(/Số lượng đầu kỳ/), { target: { value: "2.125" } }); fireEvent.change(dialog.getByLabelText(/Đơn giá trên đơn vị gốc/), { target: { value: "1.25" } }); fireEvent.click(dialog.getByRole("button", { name: "Kiểm tra tồn đầu kỳ" }));
    const confirm = dialog.getByRole("button", { name: "Xác nhận tồn đầu kỳ" }); fireEvent.click(confirm); fireEvent.click(confirm); await waitFor(() => expect(requests.length).toBe(1));
    await act(async () => { reject?.(new TypeError("Mất phản hồi")); }); await dialog.findByText(/Chưa có xác nhận thành công/); await waitFor(() => expect(dialog.getByRole("button", { name: "Đóng" })).toBeEnabled()); fireEvent.click(dialog.getByRole("button", { name: "Đóng" }));
    fireEvent.click(screen.getByRole("button", { name: "Chi tiết BOT" })); fireEvent.click(await screen.findByRole("button", { name: "Nhập tồn đầu kỳ" })); fireEvent.click(screen.getByRole("button", { name: "Thử lại cùng mã và nội dung" }));
    expect(await screen.findByText("Đã xác nhận phiếu đầu kỳ")).toBeInTheDocument(); expect(requests).toHaveLength(2); expect(requests[0]).toEqual(requests[1]); expect(screen.queryByRole("button", { name: "Xác nhận tồn đầu kỳ" })).not.toBeInTheDocument();
  });
  it("lookup gọi API chuyên biệt và nêu giới hạn active20; barcode đúng body", async () => {
    const fetcher = mockInventory(); inventoryView(<AdminIngredientsPage />); await screen.findByText("Bột mì");
    fireEvent.change(screen.getByLabelText("Cách tìm"), { target: { value: "lookup" } }); fireEvent.change(screen.getByLabelText("Tên, mã hoặc mã vạch"), { target: { value: "012345" } }); fireEvent.click(screen.getByRole("button", { name: "Tìm nguyên liệu" }));
    expect(await screen.findByText(/Tra cứu nhanh chỉ trả tối đa 20/)).toBeInTheDocument(); await waitFor(() => expect(fetcher.mock.calls.some(([url]) => new URL(url).pathname.endsWith("/lookup"))).toBe(true));
    fireEvent.click(await screen.findByRole("button", { name: "Chi tiết BOT" })); const dialog = within(screen.getByRole("dialog")); fireEvent.change(await dialog.findByLabelText("Mã vạch mới"), { target: { value: "012345" } }); fireEvent.click(dialog.getByRole("button", { name: "Gán mã vạch mới" }));
    await screen.findByText(/Đã gán mã vạch/); const call = fetcher.mock.calls.find(([url]) => url.endsWith("/barcode")); expect(bodyOf(call?.[1])).toEqual({ barcode: "012345" });
  });
  it("offline banner là trạng thái thật, không gửi export/write khi offline", async () => {
    const fetcher = mockInventory(); inventoryView(<AdminStockPage />); await screen.findByRole("table", { name: "Danh sách tồn kho" });
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false); act(() => window.dispatchEvent(new Event("offline")));
    expect(screen.getByText(/Mất kết nối. Không có hàng đợi/)).toBeInTheDocument(); expect(screen.getByRole("button", { name: "Xuất Excel tồn kho" })).toBeDisabled(); expect(fetcher.mock.calls.some(([url]) => url.includes("/export"))).toBe(false);
  });
  it("stock card date filters gửi UTC[from,to), invalid range chặn export", async () => {
    const fetcher = mockInventory(); inventoryView(<AdminStockPage />); fireEvent.click(await screen.findByRole("button", { name: "Thẻ kho BOT" }));
    const card = within(screen.getByRole("region", { name: "Thẻ kho" }));
    fireEvent.change(card.getByLabelText("Bắt đầu từ (giờ chi nhánh)"), { target: { value: "2026-12-12T07:00" } }); fireEvent.change(card.getByLabelText("Trước thời điểm (giờ chi nhánh)"), { target: { value: "2026-12-13T07:00" } }); fireEvent.change(card.getByLabelText("Loại giao dịch"), { target: { value: "RECEIPT" } }); fireEvent.click(card.getByRole("button", { name: "Lọc thẻ kho" }));
    await waitFor(() => expect(fetcher.mock.calls.some(([url]) => new URL(url).searchParams.get("from") === "2026-12-12T00:00:00.000Z" && new URL(url).searchParams.get("to") === "2026-12-13T00:00:00.000Z")).toBe(true));
    fireEvent.change(card.getByLabelText("Trước thời điểm (giờ chi nhánh)"), { target: { value: "2026-12-12T07:00" } }); fireEvent.click(card.getByRole("button", { name: "Lọc thẻ kho" }));
    expect(card.getByText("Thời điểm bắt đầu phải trước thời điểm kết thúc.")).toBeInTheDocument(); expect(card.getByRole("button", { name: "Xuất Excel thẻ kho" })).toBeDisabled();
  });
  it("export UI giữ toàn bộ applied filters khi đang ở trang sau và hiển thị limit400", async () => {
    const fetcher = mockInventory(async (url, options) => {
      const parsed = new URL(url);
      if (parsed.pathname === "/api/v1/stock-balances") return json(page([balanceRow], Number(parsed.searchParams.get("page") ?? 0), 20, 21));
      if (parsed.pathname.endsWith("/export")) return failure("Export exceeds 10000 rows; narrow the filters", 400);
      return defaultInventoryResponse(url, options);
    });
    inventoryView(<AdminStockPage />); await screen.findByRole("table", { name: "Danh sách tồn kho" });
    expect(screen.getByRole("option", { name: "Hiển thị trong danh mục" })).toHaveValue("true");
    fireEvent.change(screen.getByLabelText("Tìm tồn theo tên hoặc mã"), { target: { value: "BOT" } }); fireEvent.change(screen.getByLabelText("Trạng thái nguyên liệu"), { target: { value: "false" } }); fireEvent.click(screen.getByRole("checkbox", { name: "Chỉ xem nguyên liệu dưới mức tối thiểu" })); fireEvent.click(screen.getByRole("button", { name: "Lọc tồn kho" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Trang sau" })).toBeEnabled()); fireEvent.click(screen.getByRole("button", { name: "Trang sau" })); await screen.findByText("Trang 2 · Tổng 21");
    fireEvent.click(screen.getByRole("button", { name: "Xuất Excel tồn kho" })); expect(await screen.findByText(/Export exceeds 10000/)).toBeInTheDocument(); expect(screen.getByText(/Dữ liệu quá lớn/)).toBeInTheDocument();
    const call = fetcher.mock.calls.find(([url]) => new URL(url).pathname.endsWith("/export")); expect(Object.fromEntries(new URL(call?.[0] ?? "http://unused.invalid").searchParams)).toEqual({ q: "BOT", isActive: "false", belowMin: "true" });
  });
  it("valid XLSX dùng safe filename, không đưa credential vào download URL", async () => {
    const BaseURL = URL;
    class TestURL extends BaseURL { static createObjectURL = vi.fn(() => "blob:inventory-test"); static revokeObjectURL = vi.fn(); }
    vi.stubGlobal("URL", TestURL); let filename = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { filename = this.download; expect(this.href).toBe("blob:inventory-test"); });
    mockInventory(); inventoryView(<AdminStockPage />); await screen.findByRole("table", { name: "Danh sách tồn kho" }); fireEvent.click(screen.getByRole("button", { name: "Xuất Excel tồn kho" }));
    expect(await screen.findByText(/Đã chuẩn bị tệp stock.xlsx/)).toBeInTheDocument(); expect(filename).toBe("stock.xlsx"); expect(TestURL.revokeObjectURL).toHaveBeenCalledWith("blob:inventory-test");
  });
});
