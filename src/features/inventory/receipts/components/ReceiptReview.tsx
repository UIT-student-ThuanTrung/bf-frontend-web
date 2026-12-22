import { StaffName } from "@/shared/ui/StaffName";
import { shortCode } from "@/shared/auth/useStaffNames";
import { useEffect, useState } from "react";
import { branchDate, formatCost } from "@/features/inventory/lib/inventory-format";
import type { ReceiptApproval, ReceiptQuote } from "@/features/inventory/receipts/api/receipt-schemas";

export function ReceiptWarnings({ names, quote, acknowledged, change, disabled }: { names: Map<string, string>; quote: ReceiptQuote; acknowledged: boolean; change: (value: boolean) => void; disabled: boolean }) {
  return <section aria-label="Cảnh báo thay đổi giá"><h3>Kiểm tra chênh lệch giá</h3><p>Ngưỡng cảnh báo: {quote.settings.warningPercent}% · Ngưỡng phê duyệt: {quote.settings.approvalPercent}%.</p>
    {quote.warnings.length ? <><ul>{quote.warnings.map(row => <li key={row.ingredientId} className="inventory-warning"><p>{names.get(row.ingredientId) || "Nguyên liệu " + shortCode(row.ingredientId)}</p><p>Đơn giá ban đầu trước: {formatCost(row.baselinePrice)} → giá gốc mới: {formatCost(row.newPrice)} · Lệch {row.changePercent}%.</p><strong>{row.approvalRequired ? "Cần phê duyệt của chủ cửa hàng / quản lý" : "Cần xác nhận cảnh báo"}</strong></li>)}</ul>
      <label className="receipt-ack"><input type="checkbox" checked={acknowledged} disabled={disabled} onChange={event => change(event.target.checked)} />Tôi đã đối soát và xác nhận tất cả cảnh báo giá liệt kê ở trên</label>
    </> : <p role="status">Máy chủ không có cảnh báo giá cho lần đối soát này.</p>}
  </section>;
}
export function ApprovalStatus({ grant, timezone }: { grant: ReceiptApproval | null; timezone: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!grant) return; const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, [grant]);
  if (!grant) return <p>Chưa có phê duyệt tương ứng.</p>;
  return <p role="status">{Date.parse(grant.expiresAt) > now ? "Đã được phê duyệt" : "Phê duyệt đã hết hạn — cần đối soát và duyệt lại"} · Người duyệt <StaffName id={grant.approvedBy} /> · Hết hạn {branchDate(grant.expiresAt, timezone)}.</p>;
}
