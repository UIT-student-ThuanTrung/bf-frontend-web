import { formatVnd } from "@/shared/lib/format";
import { CopyReference } from "@/shared/ui/CopyReference";
import { branchDate, formatCost, formatFactor, formatQuantity } from "@/features/inventory/lib/inventory-format";
import type { PurchaseReceipt, ReceiptSummary } from "@/features/inventory/receipts/api/receipt-schemas";
import { financialLabel } from "@/features/inventory/receipts/lib/receipt-input";

export function FinancialStatus({ receipt }: { receipt: Pick<ReceiptSummary, "status" | "financialStatus" | "paymentMode"> }) {
  return <div className="receipt-financial"><strong>{receipt.status === "DRAFT" ? "Nháp — chưa ghi kho" : "Đã xác nhận kho"}</strong><p>{receipt.paymentMode === "PAID" ? "Trả ngay" : "Ghi nợ nhà cung cấp"} · {financialLabel[receipt.financialStatus]}</p></div>;
}
export function ReceiptFacts({ receipt, timezone, branchName }: { receipt: PurchaseReceipt; timezone: string; branchName: string }) {
  return <><FinancialStatus receipt={receipt} /><dl className="inventory-details">
    <div><dt>Mã phiếu</dt><dd>Phiếu {receipt.receiptId.slice(0, 8)}<CopyReference value={receipt.receiptId} /></dd></div>
    <div><dt>Chi nhánh ghi nhận</dt><dd>{branchName}</dd></div>
    <div><dt>Thời gian tạo</dt><dd>{branchDate(receipt.createdAt, timezone)}</dd></div>
    <div><dt>Thời gian xác nhận</dt><dd>{receipt.confirmedAt ? branchDate(receipt.confirmedAt, timezone) : "Chưa xác nhận"}</dd></div>
    <div><dt>Tiền theo phiếu đã xác nhận</dt><dd className="inventory-number">{receipt.status === "CONFIRMED" ? formatVnd(receipt.totalAmount) : "Máy chủ sẽ chốt khi xác nhận"}</dd></div>
    <div><dt>Quỹ / nhà cung cấp</dt><dd>{receipt.fund === "CASH" ? "Tiền mặt" : receipt.fund === "BANK" ? "Ngân hàng" : "Không chọn quỹ"}<br />{receipt.supplierId ? "Có nhà cung cấp" : "Không chọn nhà cung cấp"}</dd></div>
  </dl></>;
}
export function ReceiptLines({ receipt }: { receipt: PurchaseReceipt }) {
  return <table className="inventory-summary receipt-lines" aria-label="Các dòng phiếu nhập"><thead><tr><th>Nguyên liệu</th><th>Lượng mua</th><th>Đơn giá mua</th><th>Quy đổi</th><th>Thành tiền</th></tr></thead><tbody>{receipt.lines.map(line => <tr key={line.lineId}>
    <td data-label="Nguyên liệu"><strong>{line.rawName}</strong>{line.zeroPriceReason && <p>Lý do giá 0: {line.zeroPriceReason}</p>}</td>
    <td data-label="Lượng mua" className="inventory-number">{formatQuantity(line.quantity)} {line.purchaseUnit}</td>
    <td data-label="Đơn giá mua" className="inventory-number">{formatCost(line.unitPrice)}</td>
    <td data-label="Quy đổi">{line.conversionFactor === undefined || line.baseQuantity === undefined ? "Máy chủ chốt quy đổi khi xác nhận" : <>Hệ số {formatFactor(line.conversionFactor)} · Lượng gốc {formatQuantity(line.baseQuantity)}</>}</td>
    <td data-label="Thành tiền" className="inventory-number">{line.lineTotal === undefined ? "Chưa chốt" : formatVnd(line.lineTotal)}</td>
  </tr>)}</tbody></table>;
}
