import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { branchA, inventoryView, json, mockInventory, tenantId, token } from "@/test/inventory-fixtures";
import { endSession, startSession } from "@/shared/auth/session";
import SalesPage from "./SalesPage";
import { timeline } from "./SalesCharts";
import { describe as describeRow, shiftLabel } from "./salesLabels";
import type { Row } from "./sales";

const id = "0739814d-0f42-5122-b011-a33c41236a8a";
const row = (dimension: Row["dimension"], label = id, detail = ""): Row =>
  ({ dimension, label, detail, units: 4, amount: 539950 });

it("labels shifts, items, categories and actors consistently for screen and export", () => {
  const shift = shiftLabel("Quầy 01", "2026-12-04T23:30:00Z", "2026-12-05T14:30:00Z");
  expect(shift).toBe("Quầy 01 · 05/12/2026 · 06:30 – 21:30");
  const dir = { shifts: new Map([[id, shift]]), people: new Map([[id, "An"]]),
    products: new Map([[id, "Tên mới"]]), groups: new Map([[id, "Bánh"]]) };
  for (const key of ["SHIFT", "REFUND", "FEE"] as const) expect(describeRow(row(key), dir)).toBe(shift);
  expect(describeRow(row("STAFF"), dir)).toBe("An");
  expect(describeRow(row("DISCOUNT", id, "Khách quen"), dir)).toBe("An · Khách quen");
  expect(describeRow(row("CANCEL", id, "INPUT_ERROR"), dir)).toBe("An · Nhập sai");
  expect(describeRow(row("ITEM", id, "Tên khi bán"), dir)).toBe("Tên khi bán");
  expect(describeRow(row("CATEGORY"), dir)).toBe("Bánh");
  expect(describeRow(row("HOUR", "07"), dir)).toBe("07:00 – 07:59");
});

it("fills missing days in chronological order including leap day", () => {
  expect(timeline([row("DAY", "2024-03-01"), row("DAY", "2024-02-28")],
    { from: "2024-02-28", to: "2024-03-01" }).map(d => d.amount)).toEqual([539950, 0, 539950]);
});

afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });

function setup(foreign = false) {
  startSession(token({branch_id: branchA}));
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0,10);
  const requests = mockInventory(async url => {
    if (url.includes("sales-report")) return json({tenantId, branchId: foreign ? tenantId : branchA,
      rows: [row("DAY", today), row("ITEM", id, "Bánh flan"), row("SHIFT"), row("STAFF"),
        row("METHOD","CASH"), row("TYPE","TAKEAWAY"), row("HOUR","07"), row("CATEGORY")]});
    if (url.endsWith("categories")) return json([{id, categoryName:"Nhóm gian hàng khác", tenantId:branchA}]);
    return json(null, 503);
  });
  inventoryView(<SalesPage />);
  return requests;
}

it("switches groups without a new report, keeps missing lookups safe and supports empty groups", async () => {
  const requests = setup();
  const picker = await screen.findByLabelText("Chọn nhóm báo cáo");
  fireEvent.change(picker, {target:{value:"HOUR"}});
  expect(picker).toHaveValue("HOUR");
  expect(await screen.findByText("07:00 – 07:59")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Hủy món" }));
  expect(screen.getByText(/chưa có dữ liệu cho nhóm/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Xem tất cả" }));
  await waitFor(() => expect(screen.getByRole("button", {name:"Xuất Excel"})).toBeEnabled());
  expect(document.body.textContent).not.toContain(id);
  expect(document.body.textContent).not.toContain("Nhóm gian hàng khác");
  expect(requests.mock.calls.filter(([url]) => url.includes("sales-report"))).toHaveLength(2);
});

it("rejects a report from another branch", async () => {
  setup(true);
  await screen.findByRole("alert");
  expect(screen.queryByLabelText("Chọn nhóm báo cáo")).not.toBeInTheDocument();
  expect(screen.queryByText("Xuất Excel")).not.toBeInTheDocument();
});
