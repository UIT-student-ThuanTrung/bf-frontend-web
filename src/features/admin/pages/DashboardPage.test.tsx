import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { StatisticalAlerts } from "./StatisticalAlerts";
import type { BranchShift } from "@/features/pos/api/shift";
import { DashboardPage } from "@/features/admin/pages/DashboardPage";
import type { Row } from "@/features/admin/pages/sales";
import { getSessionEpoch, endSession, startSession } from "@/shared/auth/session";
import { branchA, inventoryView, json, mockInventory, tenantId, token } from "@/test/inventory-fixtures";

function renderDashboard(rows: Row[], counts = { availableCount: 0, occupiedCount: 0, billingCount: 0, reservedCount: 0 }, digest = () => json(null, 503)) {
  startSession(token({ branch_id: branchA }));
  const fetcher = mockInventory(async (url) => {
    const { pathname } = new URL(url);
    if (pathname.endsWith("/sales-report")) return json({ tenantId, branchId: branchA, rows });
    if (pathname.endsWith("/tables/overview")) return json({ tenantId, branchId: branchA, ...counts });
    if (pathname.endsWith("/owner-digest")) return digest();
    return json([]);
  });
  inventoryView(<DashboardPage />);
  return fetcher;
}

afterEach(() => {
  cleanup();
  endSession();
  vi.unstubAllGlobals();
});

it("shows hourly collections and payment mix independently from net revenue", async () => {
  const row = (dimension: Row["dimension"], label: string, amount: number, units = 1): Row => ({ dimension, label, amount, units, detail: "" });
  renderDashboard([
    row("DAY", "2026-12-19", 400000, 3), row("REFUND", "Ca 1", 50000),
    row("HOUR", "09", 100000), row("HOUR", "17", 300000),
    row("METHOD", "CASH", 300000), row("METHOD", "VIETQR", 100000),
  ], { availableCount: 5, occupiedCount: 1, billingCount: 2, reservedCount: 1 });

  expect(await screen.findByText("350.000 đ")).toBeInTheDocument();
  const hourly = within(screen.getByRole("region", { name: "Tiền thu theo giờ" }));
  expect(hourly.getByRole("list", { name: "Số tiền theo từng giờ" })).toHaveTextContent("17:00 · 300.000 đ");
  const methods = within(screen.getByRole("region", { name: "Phương thức thanh toán" }));
  expect(methods.getByText("Tiền mặt")).toBeInTheDocument();
  expect(methods.getByText("100.000 đ · 25%")).toBeInTheDocument();
  const tables = within(screen.getByRole("region", { name: "Trạng thái bàn" }));
  expect(tables.getByText("Đang thanh toán").closest("div")).toHaveTextContent("2");
});

it("distinguishes empty sales and empty tables instead of drawing sample values", async () => {
  renderDashboard([]);

  expect(await screen.findByText("Chưa có khoản thanh toán nào hôm nay.")).toBeInTheDocument();
  expect(screen.getByText("Chưa có giao dịch để phân loại.")).toBeInTheDocument();
  expect(screen.getByText("Chi nhánh chưa có bàn trên sơ đồ.")).toBeInTheDocument();
});

it("shows operational data to managers without requesting owner reports", async () => {
  startSession(token({ role: "MANAGER", branch_id: branchA }));
  const fetcher = mockInventory(async (url) => new URL(url).pathname.endsWith("/tables/overview")
    ? json({ tenantId, branchId: branchA, availableCount: 2, occupiedCount: 1, billingCount: 1, reservedCount: 0 })
    : json([]));
  inventoryView(<DashboardPage />);

  expect(await screen.findByText("1 có khách · 1 đang thanh toán")).toBeInTheDocument();
  expect(screen.getByText("Ca đang mở")).toBeInTheDocument();
  expect(screen.queryByText("Doanh thu sau hoàn")).not.toBeInTheDocument();
  expect(fetcher.mock.calls.some(([url]) => /sales-report|owner-digest/.test(url))).toBe(false);
});

it("retries only the schedule read after a temporary outage", async () => {
  let attempts = 0;
  const requests = renderDashboard([], undefined, () => ++attempts === 1
    ? json(null, 503) : json({ daily: false, alerts: false, time: "21:00" }));
  const retry = await screen.findByRole("button", { name: "Thử lại tải lịch" });
  expect(await screen.findByText("Chưa có khoản thanh toán nào hôm nay.")).toBeInTheDocument();
  fireEvent.click(retry);
  expect(await screen.findByText("Nhận báo cáo")).toBeInTheDocument();
  expect(attempts).toBe(2);
  expect(requests.mock.calls.filter(([url]) => url.includes("sales-report"))).toHaveLength(1);
});

it("distinguishes denied schedule access from an unavailable mailbox", async () => {
  renderDashboard([], undefined, () => json(null, 403));
  expect(await screen.findByText(/chưa được phép cài đặt lịch/)).toBeInTheDocument();
  expect(screen.queryByText("Thử lại tải lịch")).not.toBeInTheDocument();
});

it("keeps the history separate from current sales, with no claim on sparse data", async () => {
  const requests = renderDashboard([]);
  fireEvent.click(await screen.findByRole("button", { name: "Kiểm tra bất thường" }));
  await screen.findByText("Hủy món đã gửi bếp");
  expect(screen.getAllByText("Hôm qua chưa có dữ liệu phù hợp.")).toHaveLength(2);
  const dates = requests.mock.calls.filter(([url]) => url.includes("sales-report"))
    .map(([url]) => new URL(url).searchParams.get("from"));
  expect(new Set(dates).size).toBe(10);
});

it("automatically flags excessive cancellations for opted-in owners", async () => {
  startSession(token({ branch_id: branchA }));
  let day = 0;
  mockInventory(async url => {
    const path = new URL(url).pathname;
    if (path.endsWith("/owner-digest")) return json({ daily: false, alerts: true, time: "21:00" });
    if (path.endsWith("/tables/overview")) return json({ tenantId, branchId: branchA, occupiedCount: 0, billingCount: 0 });
    if (path.endsWith("/sales-report")) {
      const units = [1, 20, 1, 2, 3, 4, 5, 6, 7, 8][day++];
      const item = { label: "Món", detail: "", units: 100, amount: 100, dimension: "ITEM" };
      return json({ tenantId, branchId: branchA, rows: [item, { ...item, dimension: "CANCEL", units }] });
    }
    return json([]);
  });
  inventoryView(<DashboardPage />);
  expect((await screen.findByText(/Cao bất thường/)).closest("[role=alert]")).toHaveTextContent("Xem lại lý do hủy");
  expect(screen.getByText("20 lượt hủy · 100 món đã bán")).toBeInTheDocument();
  expect(screen.getByText("4,4 lần")).toBeInTheDocument();
  expect(screen.getByText(/Trung vị 4,5/)).toHaveTextContent("Ngưỡng 10,5");
});

it("rejects foreign history without hiding today's dashboard or the cash result", async () => {
  startSession(token({ branch_id: branchA }));
  let reports = 0;
  mockInventory(async url => {
    const path = new URL(url).pathname;
    if (path.endsWith("/owner-digest")) return json(null, 403);
    if (path.endsWith("/tables/overview")) return json({ tenantId, branchId: branchA, occupiedCount: 0, billingCount: 0 });
    if (path.endsWith("/sales-report")) return json({ tenantId, branchId: reports++ ? tenantId : branchA, rows: [] });
    return json([]);
  });
  inventoryView(<DashboardPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Kiểm tra bất thường" }));
  expect(await screen.findByRole("button", { name: "Thử lại hủy món" })).toBeInTheDocument();
  expect(screen.getByText("Hôm qua chưa có dữ liệu phù hợp.")).toBeInTheDocument();
  expect(screen.getByText("Chưa có khoản thanh toán nào hôm nay.")).toBeInTheDocument();
  expect(reports).toBe(2);
});

it.each([["-35000", "Thiếu 35.000 đ"], ["35000", "Thừa 35.000 đ"], ["0", "Két khớp sổ"]])(
  "keeps the direction of the counted shift variance %s", async (variance, text) => {
    startSession(token({ branch_id: branchA }));
    const shift = { status: "CLOSED", statement: { countedAt: "2026-12-20T10:00:00Z",
      openedAt: "2026-12-20T05:00:00Z", label: "Quầy 02", expected: "500000",
      counted: String(500000 + Number(variance)), variance } } as BranchShift;
    mockInventory(async () => json({ tenantId, branchId: branchA, rows: [] }));
    inventoryView(<StatisticalAlerts today="2026-12-21" shifts={[shift]} enabled={false}
      epoch={getSessionEpoch()} branch={branchA} tenant={tenantId} />);
    fireEvent.click(screen.getByText("Kiểm tra bất thường"));
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByText(/Quầy 02/)).toHaveTextContent("17:00");
    fireEvent.click(screen.getByText("Xem chi tiết ca"));
    expect(screen.getByText(/Theo sổ/)).toBeVisible();
    expect(screen.queryByText(/lần$/)).not.toBeInTheDocument();
  },
);
