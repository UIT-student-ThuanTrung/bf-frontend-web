import { MessageBox } from "@/shared/ui/MessageBox";
import { businessLabel } from "@/shared/lib/business-labels";
import { shortCode } from "@/shared/auth/useStaffNames";
import { useState } from "react";
import { Dialog } from "@/shared/ui/Dialog";
import { ReadError, Pagination } from "@/shared/ui/ReadFeedback";
import { formatVnd } from "@/shared/lib/format";
import { useInventoryAction, useInventoryContext } from "@/features/inventory/components/InventoryContext";
import { useReceiptDebt, useReceiptList, useReceiptOutbox } from "@/features/inventory/receipts/api/use-receipts";
import { dispatchOutbox, replayOutbox } from "@/features/inventory/receipts/api/receipt-api";
import type { PurchaseReceipt } from "@/features/inventory/receipts/api/receipt-schemas";
import { ReceiptFacts, ReceiptLines } from "@/features/inventory/receipts/components/ReceiptFacts";
import { PrivateReceiptImage } from "@/features/inventory/receipts/components/ReceiptImage";

export function ReceiptDetail({ receipt, refresh, close, open, copy, stock }: { receipt: PurchaseReceipt; refresh: () => Promise<void>; close: () => void; open: (id: string, original?: string) => void; copy: (id: string, original?: string) => void; stock: (id: string) => void }) {
  const context = useInventoryContext(); const [chooseDraft, setChooseDraft] = useState(false);
  return <section aria-label="Chi tiết phiếu nhập đã xác nhận"><div className="inventory-title"><h2>Phiếu nhập đã xác nhận</h2><button disabled={context.busy} onClick={close}>Về danh sách phiếu</button></div>
    <p>Phiếu đã xác nhận không thể sửa trực tiếp. Hãy tạo bản nháp thay thế, ghi lý do và gửi duyệt. Phiếu gốc vẫn được giữ lại.</p>
    {context.branch && <ReceiptFacts receipt={receipt} timezone={context.branch.timezone} branchName={context.branch.name} />}<ReceiptLines receipt={receipt} />
    {receipt.invoiceImageUrl && <PrivateReceiptImage path={receipt.invoiceImageUrl} />}
    <div className="cp4-actions"><button disabled={context.busy} onClick={() => void refresh()}>Cập nhật thông tin phiếu</button><button disabled={context.busy || !context.online} onClick={() => copy(receipt.receiptId)}>Sao chép để nhập lại</button></div>
    <div className="cp4-actions">{[...new Set(receipt.lines.map(line => line.ingredientId))].map(id => <button key={id} disabled={context.busy} onClick={() => stock(id)}>Xem tồn / thẻ kho {receipt.lines.find(line => line.ingredientId === id)?.rawName}</button>)}</div>
    {receipt.replacementReceiptId && <button disabled={context.busy} onClick={() => open(receipt.replacementReceiptId ?? "")}>Mở phiếu thay thế {shortCode(receipt.replacementReceiptId)}</button>}
    {receipt.replacesReceiptId && <button disabled={context.busy} onClick={() => open(receipt.replacesReceiptId ?? "")}>Mở phiếu gốc {shortCode(receipt.replacesReceiptId)}</button>}
    {receipt.paymentMode === "DEBT" && receipt.supplierId && <SupplierPayable id={receipt.supplierId} />}
    {context.canWrite && <><section aria-label="Điều kiện điều chỉnh"><h3>Điều chỉnh phiếu</h3><p>Hệ thống kiểm tra điều kiện tiền/nợ, kỳ khóa và lịch sử trước khi thực hiện. Không hỗ trợ quy trình đối soát tài chính mở rộng trong luồng này.</p><div className="cp4-actions"><button disabled={context.busy || !context.online || !!receipt.replacementReceiptId} onClick={() => copy(receipt.receiptId, receipt.receiptId)}>Tạo nháp thay thế để điều chỉnh</button><button disabled={context.busy || !!receipt.replacementReceiptId} onClick={() => setChooseDraft(true)}>Chọn nháp hiện có làm thay thế</button></div></section><OutboxRecovery receiptId={receipt.receiptId} refresh={refresh} /></>}
    {chooseDraft && <ReplacementPicker original={receipt.receiptId} close={() => setChooseDraft(false)} choose={id => { setChooseDraft(false); open(id, receipt.receiptId); }} />}
  </section>;
}
function SupplierPayable({ id }: { id: string }) {
  const query = useReceiptDebt(id);
  return <section aria-label="Công nợ nhà cung cấp"><h3>Công nợ nhà cung cấp tại chi nhánh</h3>{query.isPending ? <p role="status">Đang đọc công nợ…</p> : query.isError ? <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} /> : <p className="inventory-number">Số dư phải trả: {formatVnd(query.data.payableBalance)} (toàn bộ phiếu của nhà cung cấp tại chi nhánh, không chỉ phiếu này).</p>}</section>;
}
function ReplacementPicker({ original, close, choose }: { original: string; close: () => void; choose: (id: string) => void }) {
  const context = useInventoryContext(); const [page, setPage] = useState(0); const query = useReceiptList("DRAFT", page, 20);
  return <Dialog title="Chọn phiếu nháp thay thế" onClose={close} busy={context.busy}>{query.isPending ? <p role="status">Đang tải phiếu nháp…</p> : query.isError ? <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} /> : <>
    {!query.data.content.length && <p role="status">Chưa có phiếu nháp tại chi nhánh.</p>}
    <ul>{query.data.content.filter(row => row.receiptId !== original).map(row => <li key={row.receiptId}><button disabled={context.busy} onClick={() => choose(row.receiptId)}>Dùng nháp {shortCode(row.receiptId)} · {new Date(row.createdAt).toLocaleDateString("vi-VN")}</button></li>)}</ul><Pagination page={page} last={page + 1 >= query.data.totalPages} total={query.data.totalElements} busy={query.isFetching || context.busy} change={setPage} />
  </>}</Dialog>;
}
function OutboxRecovery({ receiptId, refresh }: { receiptId: string; refresh: () => Promise<void> }) {
  const context = useInventoryContext(); const action = useInventoryAction(); const [status, setStatus] = useState("DEAD"); const query = useReceiptOutbox(status, context.canWrite); const [message, setMessage] = useState("");
  return <section aria-label="Xử lý khoản chi bởi quản lý"><h3>Khoản chi chờ / lỗi</h3><p>Không coi PENDING hoặc DEAD là đã chi thành công. Gửi thủ công sẽ xử lý các khoản chi đang chờ của chi nhánh, không chỉ phiếu đang mở; không tự chạy lại.</p>
    <label>Trạng thái hàng đợi<select value={status} disabled={context.busy} onChange={event => setStatus(event.target.value)}><option value="DEAD">Cần xử lý</option><option value="PENDING">Đang chờ</option><option value="DELIVERED">Đã ghi chi</option></select></label>
    {query.isPending ? <p role="status">Đang tải trạng thái khoản chi…</p> : query.isError ? <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} /> : <>
      {!query.data.some(event => event.receiptId === receiptId) && <p role="status">Không có khoản chi của phiếu này trong danh sách trạng thái đang chọn.</p>}
      {query.data.filter(event => event.receiptId === receiptId).map(event => <div key={event.eventId}><p>Sự kiện {shortCode(event.eventId)} · {businessLabel(event.status)} · {event.attempts} lần thử</p>{event.status === "DEAD" && <button disabled={context.busy || !context.online} onClick={() => void action.run(async signal => { await replayOutbox(event.eventId, signal); setMessage("Đã yêu cầu xếp lại hàng đợi. Kiểm tra sổ quỹ trước khi ghi chi lần nữa."); await query.refetch(); await refresh(); })}>Xếp lại khoản chi {shortCode(event.eventId)}</button>}</div>)}
    </>}
    <button disabled={context.busy || !context.online} onClick={() => void action.run(async signal => { const delivered = await dispatchOutbox(signal); setMessage(`Đã chuyển ${delivered} khoản chi của chi nhánh. Kiểm tra trạng thái từng phiếu trong sổ quỹ.`); await query.refetch(); await refresh(); })}>{action.busy ? "Đang gửi…" : "Gửi các khoản chi đang chờ của chi nhánh"}</button>
    {message && <MessageBox>{message}</MessageBox>}{action.message && <MessageBox tone="error">{action.message}</MessageBox>}
  </section>;
}
