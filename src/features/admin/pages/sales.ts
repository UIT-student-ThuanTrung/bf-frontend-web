import { z } from "zod";
import { apiClient, ApiError } from "@/shared/api/client";
import { getSessionSnapshot } from "@/shared/auth/session";
import type { components } from "@/shared/api/generated/schema";

export const names = {
  DAY: "Ngày", SHIFT: "Ca", STAFF: "Người thu", METHOD: "Phương thức", TYPE: "Loại đơn",
  HOUR: "Giờ tất toán", ITEM: "Món", CATEGORY: "Nhóm món", CANCEL: "Hủy món",
  DISCOUNT: "Giảm giá", REFUND: "Hoàn theo ca bán", FEE: "Phí dịch vụ",
};
const row = z.object({
  dimension: z.enum(Object.keys(names) as [keyof typeof names]), label: z.string(), detail: z.string(),
  units: z.int().positive(), amount: z.int().nonnegative(),
});
const schema = z.object({ tenantId: z.uuid(), branchId: z.uuid(), rows: row.array() }) satisfies z.ZodType<components["schemas"]["Order_SalesSummary"]>;
export type Row = z.infer<typeof row>;
export type Period = { from: string; to: string };

export function previous({ from, to }: Period) {
  const start = Date.parse(from);
  const end = Date.parse(to);
  const date = (time: number) => new Date(time).toISOString().slice(0, 10);
  return { from: date(start - (end - start) - 86400000), to: date(start - 86400000) };
}

export async function sales(period: Period, signal: AbortSignal) {
  const claims = getSessionSnapshot()?.claims;
  if (claims?.role !== "OWNER" || !claims.branchId) throw new ApiError("Cần chọn chi nhánh.", 403);
  const data = schema.parse(await apiClient("/api/v1/orders/sales-report", { params: period, signal, cache: "no-store" }));
  if (claims.tenantId !== data.tenantId || claims.branchId !== data.branchId)
    throw new ApiError("Sai phạm vi báo cáo.", 403);
  return data.rows;
}

export function sum(rows: Row[], key: Row["dimension"]) {
  return rows.reduce((total, r) => total + (r.dimension === key ? r.amount : 0), 0);
}

const labels = new Map([
  ["CASH","Tiền mặt"], ["CARD","Thẻ"], ["VIETQR","VietQR"], ["OTHER","Khác"],
  ["DINE_IN","Tại bàn"], ["TAKEAWAY","Mang đi"], ["UNKNOWN","Chưa có nhóm"],
  ["CUSTOMER_CHANGED_MIND","Khách đổi ý"], ["INPUT_ERROR","Nhập sai"],
  ["OUT_OF_STOCK","Hết món"], ["PREPARATION_ERROR","Lỗi chế biến"],
]);
export function caption(r: Row) {
  if (r.dimension === "HOUR") return r.label + " giờ";
  if (r.dimension === "ITEM" && r.detail) return r.detail + " · " + r.label;
  return [labels.get(r.label) ?? r.label, labels.get(r.detail) ?? r.detail].filter(Boolean).join(" · ");
}

// SpreadsheetML cells are explicitly typed. User-entered reasons never become formulas.
export function workbook(lines: (string | number)[][]) {
  const escape = (v: string) => v.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>' +
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
    '<Worksheet ss:Name="Doanh thu"><Table>' + lines.map(line => "<Row>" + line.map(cell =>
      typeof cell === "number" ? '<Cell><Data ss:Type="Number">' + cell + '</Data></Cell>' :
        '<Cell><Data ss:Type="String">' + escape(cell) + '</Data></Cell>').join("") + "</Row>").join("") +
    "</Table></Worksheet></Workbook>";
}
