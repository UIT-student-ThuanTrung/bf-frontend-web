import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { onlineManager } from "@tanstack/react-query";
import { endSession, getSessionSnapshot, startSession } from "@/shared/auth/session";
import { StaffName } from "@/shared/ui/StaffName";
import { WarehousePage } from "@/features/inventory/pages/InventoryPages";
import { defaultInventoryResponse, bodyOf, branchA, branchB, failure, inventoryView, json, mockInventory, otherId, receiptId, token } from "@/test/inventory-fixtures";
import { actorId, eventId, managerId, originalId, receipt, receiptService } from "@/test/receipt-fixtures";

async function openReceipts() { inventoryView(<WarehousePage />); fireEvent.click(await screen.findByRole("button", { name: "Phiếu nhập" })); await screen.findByRole("heading", { name: "Phiếu nhập" }); }
async function openDraft() { await openReceipts(); fireEvent.click(await screen.findByRole("button", { name: /Tiếp tục nháp/ })); await screen.findByLabelText("Tên theo chứng từ"); }
async function review() { fireEvent.click(screen.getByRole("button", { name: "Lưu và kiểm tra phiếu" })); await screen.findByRole("region", { name: "Cảnh báo thay đổi giá" }); }
async function approve(action: "giá" | "điều chỉnh") {
  fireEvent.click(screen.getByRole("button", { name: action === "giá" ? "Xin phê duyệt giá nhập" : "Gửi yêu cầu duyệt điều chỉnh" }));
  const dialog = within(await screen.findByRole("dialog")); fireEvent.change(await dialog.findByLabelText("Người duyệt đủ điều kiện"), { target: { value: managerId } });
  const reason = dialog.getByLabelText("Lý do phê duyệt"); if (!reason.hasAttribute("readonly")) fireEvent.change(reason, { target: { value: "Đã kiểm tra chứng từ" } });
  fireEvent.change(dialog.getByLabelText("PIN duyệt phiếu (4 chữ số)"), { target: { value: "2468" } }); fireEvent.click(dialog.getByRole("button", { name: "Xin phê duyệt" })); await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
}
async function prepareAdjustment(warnings = false) {
  await openReceipts(); fireEvent.click(await screen.findByRole("button", { name: /Mở phiếu/ }));
  fireEvent.click(await screen.findByRole("button", { name: "Tạo nháp thay thế để điều chỉnh" })); await screen.findByLabelText("Tên theo chứng từ"); await review();
  if (warnings) { fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đã đối soát/ })); await approve("giá"); }
  fireEvent.change(screen.getByLabelText("Lý do điều chỉnh"), { target: { value: "Đối soát lại lượng chứng từ" } });
  fireEvent.click(screen.getByRole("button", { name: "Chuẩn bị phê duyệt điều chỉnh" })); await screen.findByRole("button", { name: "Gửi yêu cầu duyệt điều chỉnh" }); await approve("điều chỉnh");
}
describe("US44/14 ba approved screens — client behavior, API fixtures MOCK", () => {
  beforeEach(() => { onlineManager.setOnline(true); endSession(); localStorage.clear(); startSession(token({ sub: actorId, branch_id: branchA })); vi.stubGlobal("URL", class extends URL { static createObjectURL = vi.fn(() => "blob:receipt-test"); static revokeObjectURL = vi.fn(); }); });
  afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); vi.restoreAllMocks(); onlineManager.setOnline(true); });
  it.each(["CASHIER", "WAITER", "STOREKEEPER"])("resolves staff labels without asking for administrative profiles for %s", async role => {
    endSession(); startSession(token({ role, branch_id: branchA }));
    const calls = mockInventory(async url => new URL(url).pathname === "/api/v1/auth/staffs/branch-names"
      ? json([{ userId: otherId, fullName: "Nguyễn An" }]) : failure("Forbidden", 403));
    inventoryView(<StaffName id={otherId} />);
    await screen.findByText("Nguyễn An");
    expect(calls).toHaveBeenCalledTimes(1);
  });
  it("keeps out-of-directory identifiers off the receipt summary", async () => {
    mockInventory(async () => json([]));
    inventoryView(<StaffName id={otherId} fallback="Chưa có tên trong danh bạ" />);
    await screen.findByText("Chưa có tên trong danh bạ");
    expect(screen.queryByText(/Nhân viên #/)).not.toBeInTheDocument();
  });
  it("US46 checks the amount, requires review and reuses the same key after an uncertain result", async () => {
    const keys: unknown[] = [];
    mockInventory(async (url, options) => {
      const path = new URL(url).pathname;
      if (path.endsWith("/debt")) return json({ supplierId: otherId, branchId: branchA, payableBalance: 500 });
      if (path.endsWith("/payments")) {
        if (options?.method !== "POST") return json([]);
        const body = bodyOf(options);
        keys.push(body.requestId);
        if (keys.length === 1) return failure("Unavailable", 503);
        return json({ ...body, actorId, paymentId: eventId, supplierId: otherId, createdAt: new Date().toISOString(), status: "PENDING" });
      }
      return defaultInventoryResponse(url, options);
    });
    inventoryView(<WarehousePage />);
    fireEvent.click(await screen.findByRole("button", { name: "Công nợ" }));
    fireEvent.change(await screen.findByLabelText("Chọn nhà cung cấp hiện hữu"), { target: { value: otherId } });
    fireEvent.change(await screen.findByLabelText("Số tiền trả (đồng)"), { target: { value: "501" } });
    fireEvent.change(screen.getByLabelText("Nguồn tiền thanh toán"), { target: { value: "BANK" } });
    expect(screen.getByText("Kiểm tra thanh toán")).toBeDisabled();
    fireEvent.click(screen.getByText("Trả toàn bộ"));
    fireEvent.click(screen.getByText("Kiểm tra thanh toán"));
    expect(keys).toHaveLength(0);
    fireEvent.click(screen.getByText("Xác nhận thanh toán"));
    await screen.findByText(/Chưa rõ kết quả lần trả trước/);
    await waitFor(() => expect(screen.getByText("Xác nhận thanh toán")).toBeEnabled());
    fireEvent.click(screen.getByText("Xác nhận thanh toán"));
    await screen.findByText(/Đã ghi nhận thanh toán\. Xem trạng thái phiếu chi/);
    expect(keys).toEqual([expect.any(String), keys[0]]);
  });
  it("list loading/empty/error/retry/filter/pagination không bịa phiếu", async () => {
    const service = receiptService([]); let first = true;
    mockInventory(async (url, options) => { if (new URL(url).pathname === "/api/v1/stock-receipts" && first) { first = false; return failure("Không đọc được phiếu", 503); } return service.handler(url, options); });
    await openReceipts(); expect(await screen.findByText("Không đọc được phiếu")).toBeInTheDocument(); fireEvent.click(screen.getByRole("button", { name: "Thử tải lại" })); expect(await screen.findByText(/Chưa có phiếu nhập tại chi nhánh/)).toBeInTheDocument(); fireEvent.change(screen.getByLabelText("Trạng thái phiếu"), { target: { value: "DRAFT" } }); expect(await screen.findByText("Không có phiếu khớp bộ lọc.")).toBeInTheDocument(); fireEvent.change(screen.getByLabelText("Số dòng mỗi trang"), { target: { value: "50" } }); await waitFor(() => expect(service.state.received.filter(row => row.path === "/api/v1/stock-receipts").length).toBeGreaterThan(1));
  });
  it("STOREKEEPER tạo/lưu nháp0 dòng, không tạo tồn/expense và không thấy manager controls", async () => {
    startSession(token({ sub: actorId, role: "STOREKEEPER", branch_id: branchA })); const service = receiptService([]); mockInventory(service.handler); await openReceipts();
    expect(screen.queryByRole("button", { name: "PIN duyệt phiếu riêng" })).not.toBeInTheDocument(); expect(screen.queryByRole("button", { name: "Ngưỡng giá nhập" })).not.toBeInTheDocument(); fireEvent.click(screen.getByRole("button", { name: "Tạo phiếu nhập" })); fireEvent.click(screen.getByRole("button", { name: "Lưu nháp" }));
    expect(await screen.findByText("Đã lưu nháp. Chưa ghi tồn hoặc tài chính.")).toBeInTheDocument(); expect(service.state.rows.size).toBe(1); expect(service.state.received.filter(row => row.method === "POST").map(row => row.path)).toEqual(["/api/v1/stock-receipts"]); expect(screen.getByRole("button", { name: "Lưu và kiểm tra phiếu" })).toBeDisabled();
  });
  it("tìm tên/mã/barcode từ server, cần quantity/price rõ và lý do giá0", async () => {
    const service = receiptService([]); mockInventory(service.handler); await openReceipts(); fireEvent.click(screen.getByRole("button", { name: "Tạo phiếu nhập" }));
    fireEvent.change(screen.getByLabelText("Tên, mã hoặc mã vạch nguyên liệu"), { target: { value: "BOT" } }); fireEvent.click(screen.getByRole("button", { name: "Tìm / quét mã" })); fireEvent.click(await screen.findByRole("button", { name: "Thêm Bột mì (BOT)" }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu nháp" })); expect(await screen.findByRole("alert")).toBeInTheDocument(); expect(service.state.received.filter(row => row.path === "/api/v1/stock-receipts" && row.method === "POST")).toHaveLength(0);
    fireEvent.change(screen.getByLabelText("Số lượng mua"), { target: { value: "1.125" } }); fireEvent.change(screen.getByLabelText("Đơn giá mua (đ)"), { target: { value: "0" } }); fireEvent.change(screen.getByLabelText("Lý do đơn giá bằng 0 đồng"), { target: { value: "Khuyến mại" } }); fireEvent.click(screen.getByRole("button", { name: "Lưu nháp" })); await screen.findByText(/Đã lưu nháp/);
    expect([...service.state.rows.values()][0].lines[0]).toMatchObject({ quantity: 1.125, unitPrice: 0, zeroPriceReason: "Khuyến mại" });
  });
  it("DEBT cầnNCC và xác nhận hiển thị nợ, không nói đã chi", async () => {
    const service = receiptService(); mockInventory(service.handler); await openDraft(); fireEvent.change(screen.getByLabelText("Hình thức thanh toán"), { target: { value: "DEBT" } }); fireEvent.click(screen.getByRole("button", { name: "Lưu và kiểm tra phiếu" })); expect(await screen.findByText("Chọn nhà cung cấp khi ghi nợ.")).toBeInTheDocument();
    fireEvent.change(await screen.findByLabelText("Chọn nhà cung cấp hiện hữu"), { target: { value: otherId } }); await review(); fireEvent.click(screen.getByRole("button", { name: "Xác nhận nhập kho" })); expect(await screen.findByText(/Đã ghi công nợ, chưa thanh toán/)).toBeInTheDocument(); expect(screen.queryByText(/Đã ghi phiếu chi/)).not.toBeInTheDocument();
  });
  it("PAID confirm và double-submit/retry sau unknown giữ cùng key/body/ETag qua đóng mở", async () => {
    const service = receiptService(); const bodies: string[] = []; const matches: (string | null)[] = []; let unknown = true;
    mockInventory(async (url, options) => { if (new URL(url).pathname.endsWith("/drawers")) return json([{ shiftId: eventId, label: "Quầy A" }]); if (new URL(url).pathname.endsWith("/confirm")) { bodies.push(String(options?.body)); matches.push(new Headers(options?.headers).get("If-Match")); if (unknown) { unknown = false; return failure("Mất phản hồi xác nhận", 503); } } return service.handler(url, options); });
    await openDraft(); await review(); const button = screen.getByRole("button", { name: "Xác nhận nhập kho" }); expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Két chi tiền mặt"), { target: { value: eventId } });
    fireEvent.click(button); fireEvent.click(button); await screen.findByText("Mất phản hồi xác nhận");
    expect(JSON.parse(bodies[0])).toMatchObject({ shiftId: eventId }); expect(bodies).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Về danh sách phiếu" })); fireEvent.click(await screen.findByRole("button", { name: /Tiếp tục nháp/ })); fireEvent.click(await screen.findByRole("button", { name: "Thử lại cùng mã và nội dung xác nhận" }));
    expect(await screen.findByText(/Chờ ghi phiếu chi/)).toBeInTheDocument(); expect(bodies).toHaveLength(2); expect(bodies[0]).toBe(bodies[1]); expect(matches).toEqual(['"server-1"', '"server-1"']); expect(screen.queryByLabelText("Đơn giá mua (đ)")).not.toBeInTheDocument();
  });
  it("lỗi tải két chặn xác nhận, đổi ca phải chọn lại sau 409", async () => {
    const service = receiptService();
    let loads = 0;
    mockInventory(async (url, options) => {
      const path = new URL(url).pathname;
      if (path.endsWith("/drawers")) {
        loads++;
        if (loads === 1) return failure("Không tải được két", 503);
        return json([{ shiftId: eventId, label: "Quầy A" }, { shiftId: otherId, label: "Quầy B" }]);
      }
      if (path.endsWith("/confirm")) return failure("Ca đã đổi", 409);
      return service.handler(url, options);
    });
    await openDraft();
    fireEvent.click(screen.getByRole("button", { name: "Lưu và kiểm tra phiếu" }));
    await screen.findByText("Không tải được két");
    expect(screen.queryByRole("button", { name: "Xác nhận nhập kho" })).toBeNull();
    await review();
    fireEvent.change(screen.getByLabelText("Két chi tiền mặt"), { target: { value: otherId } });
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận nhập kho" }));
    await screen.findByText("Ca đã đổi");
    await review();
    expect(loads).toBe(3);
    expect(screen.getByLabelText("Két chi tiền mặt")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Xác nhận nhập kho" })).toBeDisabled();
  });
  it.each(["BANK", "DEBT", "ZERO", "NO_OPEN"])("không gửi shiftId với %s", async mode => {
    const draft = receipt();
    const row = mode === "BANK" ? receipt({ fund: "BANK" })
      : mode === "DEBT" ? receipt({ paymentMode: "DEBT", fund: undefined, supplierId: otherId })
      : mode === "ZERO" ? receipt({ lines: draft.lines.map(line => ({ ...line, quantity: 0.001, unitPrice: 1 })) })
      : draft;
    const service = receiptService([row]);
    mockInventory(service.handler);
    await openDraft();
    await review();
    expect(screen.queryByLabelText("Két chi tiền mặt")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận nhập kho" }));
    await waitFor(() => expect(service.state.received.some(req => req.path.endsWith("/confirm"))).toBe(true));
    expect(service.state.received.find(req => req.path.endsWith("/confirm"))?.body).not.toHaveProperty("shiftId");
    expect(service.state.received.some(req => req.path.endsWith("/drawers"))).toBe(mode === "NO_OPEN");
  });
  it("unknown create đóng/mở giữ body và Idempotency-Key", async () => {
    const service = receiptService([]); const keys: (string | null)[] = []; let unknown = true;
    mockInventory(async (url, options) => { if (new URL(url).pathname === "/api/v1/stock-receipts" && options?.method === "POST") { keys.push(new Headers(options.headers).get("Idempotency-Key")); if (unknown) { unknown = false; return failure("Chưa rõ kết quả lưu", 503); } } return service.handler(url, options); });
    await openReceipts(); fireEvent.click(screen.getByRole("button", { name: "Tạo phiếu nhập" })); fireEvent.click(screen.getByRole("button", { name: "Lưu nháp" })); await screen.findByText("Chưa rõ kết quả lưu"); fireEvent.click(screen.getByRole("button", { name: "Về danh sách phiếu" })); fireEvent.click(screen.getByRole("button", { name: "Tạo phiếu nhập" })); fireEvent.click(screen.getByRole("button", { name: "Thử lưu lại bản nháp" })); await screen.findByText(/Đã lưu nháp/); expect(keys).toHaveLength(2); expect(keys[0]).toBe(keys[1]);
  });
  it("stale ETag giữ input và chỉ dùng bảnserver sau explicit so sánh", async () => {
    const service = receiptService(); service.state.staleSave = true; mockInventory(service.handler); await openDraft(); fireEvent.change(screen.getByLabelText("Tên theo chứng từ"), { target: { value: "Giữ tên đang nhập" } }); fireEvent.click(screen.getByRole("button", { name: "Lưu nháp" })); await screen.findByText(/Phiếu đã được cập nhật/); expect(screen.getByLabelText("Tên theo chứng từ")).toHaveValue("Giữ tên đang nhập"); expect(screen.getByRole("button", { name: "Lưu nháp" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Xem phiếu mới nhất để so sánh" })); await screen.findByRole("region", { name: "So sánh với phiếu mới nhất" }); expect(screen.getByLabelText("Tên theo chứng từ")).toHaveValue("Giữ tên đang nhập"); fireEvent.click(screen.getByRole("button", { name: "Tôi đã so sánh, dùng phiếu mới nhất" })); expect(screen.getByLabelText("Tên theo chứng từ")).toHaveValue("Bản máy chủ");
  });
  it("warning ack + server approver + PIN4 riêng, credential không giữ trong query/persist", async () => {
    const service = receiptService(); service.state.warnings = true; mockInventory(service.handler); await openDraft(); await review(); expect(screen.getByRole("button", { name: "Xác nhận nhập kho" })).toBeDisabled(); fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đã đối soát/ })); await approve("giá"); fireEvent.click(screen.getByRole("button", { name: "Xác nhận nhập kho" })); await screen.findByText(/Chờ ghi phiếu chi/);
    const approval = service.state.received.find(row => row.path === "/api/v1/auth/receipt-approvals"); expect(approval?.body).toMatchObject({ approverId: managerId, pin: "2468", actionType: "RECEIPT_PRICE_VARIANCE", targetId: receiptId }); expect(JSON.stringify(localStorage)).not.toContain("2468");
  });
  it("PIN429 xóa input sau gửi, không bypass hoặc confirm tự động", async () => {
    const service = receiptService(); service.state.warnings = true; service.state.pinRejected = true; mockInventory(service.handler); await openDraft(); await review(); fireEvent.click(screen.getByRole("button", { name: "Xin phê duyệt giá nhập" })); const d = within(await screen.findByRole("dialog")); fireEvent.change(await d.findByLabelText("Người duyệt đủ điều kiện"), { target: { value: managerId } }); fireEvent.change(d.getByLabelText("Lý do phê duyệt"), { target: { value: "Kiểm tra" } }); fireEvent.change(d.getByLabelText("PIN duyệt phiếu (4 chữ số)"), { target: { value: "2468" } }); fireEvent.click(d.getByRole("button", { name: "Xin phê duyệt" })); await d.findByText("PIN đang khóa theo máy chủ"); expect(d.getByLabelText("PIN duyệt phiếu (4 chữ số)")).toHaveValue(""); expect(service.state.received.some(row => row.path.endsWith("/confirm"))).toBe(false);
  });
  it("copy recent tạo DRAFT mới, không ảnh/grant/confirmKey cũ", async () => {
    const original = receipt({ receiptId: originalId, status: "CONFIRMED", financialStatus: "DELIVERED", confirmKey: eventId, confirmedAt: "2026-12-12T03:00:01Z", confirmedBy: actorId, invoiceImageUrl: `/api/v1/inventory/attachments/${eventId}` }); const service = receiptService([original]); mockInventory(service.handler); await openReceipts(); fireEvent.click(await screen.findByRole("button", { name: /Sao chép phiếu nhập/ })); await screen.findByLabelText("Tên theo chứng từ"); const copy = [...service.state.rows.values()].find(row => row.receiptId !== originalId); expect(copy).toMatchObject({ status: "DRAFT", financialStatus: "NONE" }); expect(copy?.confirmKey).toBeUndefined(); expect(copy?.invoiceImageUrl).toBeUndefined(); expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
  it("ảnh multipart authenticated, bỏ ảnh không xóa history, revoke blob URL khi đóng", async () => {
    const service = receiptService(); mockInventory(service.handler); await openDraft(); const file = new File([new Uint8Array([137, 80, 78, 71])], "test.png", { type: "image/png" }); fireEvent.change(screen.getByLabelText("Chọn hoặc chụp ảnh PNG/JPEG"), { target: { files: [file] } }); await screen.findByRole("img"); fireEvent.click(screen.getByRole("button", { name: "Tải ảnh và gắn vào bản nháp" })); await screen.findByRole("region", { name: "Ảnh chứng từ riêng tư" }); fireEvent.click(screen.getByRole("button", { name: "Lưu nháp" })); await screen.findByText(/Đã lưu nháp/); expect(service.state.rows.get(receiptId)?.invoiceImageUrl).toBe(`/api/v1/inventory/attachments/${eventId}`); fireEvent.click(screen.getByRole("button", { name: "Về danh sách phiếu" })); expect(URL.revokeObjectURL).toHaveBeenCalled();
  });
  it("manager thiết lậpPIN riêng, input bị xóa và settings invalid không gửi", async () => {
    const service = receiptService([]); mockInventory(service.handler); await openReceipts(); fireEvent.click(screen.getByRole("button", { name: "PIN duyệt phiếu riêng" })); const d = within(screen.getByRole("dialog")); fireEvent.change(d.getByLabelText("Thông tin xác thực hiện tại"), { target: { value: "fixture-password" } }); fireEvent.change(d.getByLabelText("PIN duyệt mới (4 chữ số)"), { target: { value: "2468" } }); fireEvent.click(d.getByRole("button", { name: "Thiết lập PIN duyệt" })); await screen.findByText(/Đã thiết lập PIN duyệt phiếu riêng/); fireEvent.click(screen.getByRole("button", { name: "Ngưỡng giá nhập" })); const settings = within(screen.getByRole("dialog")); fireEvent.change(await settings.findByLabelText("Ngưỡng cảnh báo (%)"), { target: { value: "60" } }); fireEvent.click(settings.getByRole("button", { name: "Lưu ngưỡng" })); await settings.findByText("Ngưỡng duyệt phải lớn hơn ngưỡng cảnh báo."); expect(service.state.received.some(row => row.path.endsWith("receipt-settings") && row.method === "PUT")).toBe(false);
  });
  it("manager điều chỉnh DEBT bằng nháp thay thế và grant action riêng, không sửa gốc", async () => {
    const original = receipt({ receiptId: originalId, status: "CONFIRMED", paymentMode: "DEBT", supplierId: otherId, financialStatus: "DEBT_RECORDED", totalAmount: 1000, confirmKey: eventId, confirmedBy: actorId, confirmedAt: "2026-12-12T03:00:01Z" }); const service = receiptService([original]); mockInventory(service.handler); await openReceipts(); fireEvent.click(await screen.findByRole("button", { name: /Mở phiếu/ })); fireEvent.click(await screen.findByRole("button", { name: "Tạo nháp thay thế để điều chỉnh" })); await screen.findByLabelText("Tên theo chứng từ"); await review();
    fireEvent.change(screen.getByLabelText("Lý do điều chỉnh"), { target: { value: "Sửa lượng theo chứng từ" } }); fireEvent.click(screen.getByRole("button", { name: "Chuẩn bị phê duyệt điều chỉnh" })); await screen.findByRole("button", { name: "Gửi yêu cầu duyệt điều chỉnh" }); await approve("điều chỉnh"); fireEvent.click(screen.getByRole("button", { name: "Xác nhận điều chỉnh phiếu" })); await screen.findByText(/Máy chủ đã xác nhận điều chỉnh/); expect(service.state.rows.get(originalId)?.replacementReceiptId).toBeTruthy(); expect(service.state.rows.get(originalId)?.status).toBe("CONFIRMED"); const request = service.state.received.find(row => row.path === "/api/v1/auth/receipt-approvals"); expect(request?.body).toMatchObject({ actionType: "RECEIPT_ADJUST", targetId: originalId }); expect(service.state.received.some(row => row.path.endsWith("/confirm"))).toBe(false);
  });
  it("manager outbox chỉ explicit replay/dispatch, PENDING/DEAD không bị gọi đã chi", async () => {
    const service = receiptService([receipt({ receiptId: originalId, status: "CONFIRMED", financialStatus: "DEAD", confirmKey: eventId, confirmedBy: actorId, confirmedAt: "2026-12-12T03:00:01Z" })]); service.state.dead = true; mockInventory(service.handler); await openReceipts(); fireEvent.click(await screen.findByRole("button", { name: /Mở phiếu/ })); expect(await screen.findByText(/Ghi phiếu chi thất bại, cần quản lý xử lý/)).toBeInTheDocument(); fireEvent.click(await screen.findByRole("button", { name: `Xếp lại khoản chi #${eventId.slice(0, 8).toUpperCase()}` })); await screen.findByText(/Đã yêu cầu xếp lại hàng đợi/); expect(service.state.received.some(row => row.path.endsWith("outbox/dispatch"))).toBe(false); fireEvent.click(screen.getByRole("button", { name: "Gửi các khoản chi đang chờ của chi nhánh" })); expect(await screen.findByText(/Đã ghi phiếu chi/)).toBeInTheDocument();
  });
  it("branch switch abort receipt response cũ, không flash foreign receipt", async () => {
    const service = receiptService(); let finish: ((r: Response) => void) | undefined; let oldSignal: AbortSignal | null | undefined;
    mockInventory(async (url, options) => { if (new URL(url).pathname === "/api/v1/stock-receipts" && getSessionSnapshot()?.claims.branchId === branchA) { oldSignal = options?.signal; return new Promise(resolve => { finish = resolve; }); } return service.handler(url, options); });
    await openReceipts(); await waitFor(() => expect(finish).toBeTypeOf("function")); fireEvent.change(screen.getByLabelText("Chi nhánh làm việc"), { target: { value: branchB } }); fireEvent.click(screen.getByRole("button", { name: "Sử dụng chi nhánh" })); await waitFor(() => expect(getSessionSnapshot()?.claims.branchId).toBe(branchB)); await act(async () => { finish?.(json({ content: [receipt()], page: 0, size: 20, totalElements: 1, totalPages: 1 })); }); expect(oldSignal?.aborted).toBe(true); expect(screen.queryByText(receiptId)).not.toBeInTheDocument();
  });
  it("điều chỉnh lệch giá dùng hai grant riêng; unknown khóa editor và retry exact body", async () => {
    const service = receiptService([receipt({ receiptId: originalId, status: "CONFIRMED", paymentMode: "DEBT", supplierId: otherId, financialStatus: "DEBT_RECORDED", totalAmount: 1000, confirmKey: eventId, confirmedBy: actorId, confirmedAt: "2026-12-12T03:00:01Z" })]); service.state.warnings = true;
    const bodies: string[] = []; let unknown = true;
    mockInventory(async (url, options) => { if (new URL(url).pathname.endsWith("/adjust")) { bodies.push(String(options?.body)); if (unknown) { unknown = false; return failure("Chưa rõ kết quả điều chỉnh", 503); } } return service.handler(url, options); });
    await prepareAdjustment(true); fireEvent.click(screen.getByRole("button", { name: "Xác nhận điều chỉnh phiếu" })); await screen.findByText("Chưa rõ kết quả điều chỉnh");
    expect(screen.getByLabelText("Tên theo chứng từ")).toBeDisabled(); expect(screen.getByRole("button", { name: "Lưu nháp" })).toBeDisabled(); fireEvent.click(screen.getByRole("button", { name: "Thử lại đúng lần điều chỉnh" })); await screen.findByText(/Máy chủ đã xác nhận điều chỉnh/);
    expect(bodies).toHaveLength(2); expect(bodies[0]).toBe(bodies[1]); const input = bodyOf({ body: bodies[0] }); expect(input.approvalId).not.toBe(input.priceApprovalId); expect(input.priceApprovalId).toBeTruthy();
    const grants = service.state.received.filter(row => row.path === "/api/v1/auth/receipt-approvals").map(row => row.body); expect(grants).toEqual([expect.objectContaining({ actionType: "RECEIPT_PRICE_VARIANCE" }), expect.objectContaining({ actionType: "RECEIPT_ADJUST", targetId: originalId })]);
  });
  it("server safe-reject PAID không bị hiện điều chỉnh thành công hay sửa phiếu gốc", async () => {
    const original = receipt({ receiptId: originalId, status: "CONFIRMED", totalAmount: 1000, financialStatus: "DELIVERED", confirmKey: eventId, confirmedBy: actorId, confirmedAt: "2026-12-12T03:00:01Z" }); const service = receiptService([original]); service.state.rejectAdjust = true; mockInventory(service.handler);
    await prepareAdjustment(); fireEvent.click(screen.getByRole("button", { name: "Xác nhận điều chỉnh phiếu" })); await screen.findByText("Paid receipt adjustments require accounting reconciliation"); expect(screen.queryByText(/Máy chủ đã xác nhận điều chỉnh/)).not.toBeInTheDocument(); expect(service.state.rows.get(originalId)).toEqual(original);
  });
  it("đổi input xóa quote/grant và grant hết hạn không được gửi confirm", async () => {
    const service = receiptService(); service.state.warnings = true; mockInventory(service.handler); await openDraft(); await review(); fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đã đối soát/ })); await approve("giá");
    fireEvent.change(screen.getByLabelText("Tên theo chứng từ"), { target: { value: "Nội dung đã đổi" } }); expect(screen.queryByRole("button", { name: "Xác nhận nhập kho" })).not.toBeInTheDocument(); await review(); fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đã đối soát/ })); await approve("giá");
    const now = Date.now(); vi.spyOn(Date, "now").mockReturnValue(now + 300001); fireEvent.click(screen.getByRole("button", { name: "Xác nhận nhập kho" })); await screen.findByText("Cần phê duyệt giá còn hiệu lực cho đúng nội dung này."); expect(service.state.received.some(row => row.path.endsWith("/confirm"))).toBe(false);
  });
  it("copy unknown chỉ retry cùng Idempotency-Key và đúng phiếu nguồn", async () => {
    const service = receiptService(); const keys: (string | null)[] = []; let unknown = true;
    mockInventory(async (url, options) => { if (new URL(url).pathname.endsWith("/copy")) { keys.push(new Headers(options?.headers).get("Idempotency-Key")); if (unknown) { unknown = false; return failure("Chưa rõ kết quả sao chép", 503); } } return service.handler(url, options); });
    await openReceipts(); fireEvent.click(await screen.findByRole("button", { name: /Sao chép phiếu nhập/ })); await screen.findByText(/Chưa rõ kết quả sao chép/); fireEvent.click(screen.getByRole("button", { name: /Sao chép phiếu nhập/ })); await screen.findByLabelText("Tên theo chứng từ"); expect(keys).toHaveLength(2); expect(keys[0]).toBe(keys[1]); expect(service.state.rows.size).toBe(2);
  });
  it("offline chặn write mới; no missing branch receipt read/write", async () => {
    const service = receiptService([]); mockInventory(service.handler); await openReceipts(); vi.spyOn(navigator, "onLine", "get").mockReturnValue(false); fireEvent(window, new Event("offline")); expect(screen.getByRole("button", { name: "Tạo phiếu nhập" })).toBeDisabled(); expect(service.state.received.filter(row => row.method === "POST")).toHaveLength(0);
    act(() => { startSession(token({ sub: actorId })); }); fireEvent.click(await screen.findByRole("button", { name: "Phiếu nhập" })); expect(screen.queryByRole("button", { name: "Tạo phiếu nhập" })).not.toBeInTheDocument();
  });
});
