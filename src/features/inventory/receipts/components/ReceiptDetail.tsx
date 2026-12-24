import { MessageBox } from "@/shared/ui/MessageBox";
import { ArrowLeft, Copy, RefreshCw } from "lucide-react";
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
  return <section aria-label="Chi tiết phiếu nhập đã xác nhận" className="space-y-4">
    <div className="inventory-title">
      <div className="flex flex-wrap items-center gap-2.5">
        <h2 className="!m-0">Phiếu nhập đã xác nhận</h2>
        <span className="inventory-pill is-active">Đã nhập kho</span>
      </div>
      <div className="cp4-actions !m-0">
        <button disabled={context.busy} onClick={() => void refresh()}><RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />Cập nhật thông tin phiếu</button>
        <button disabled={context.busy || !context.online} onClick={() => copy(receipt.receiptId)}><Copy className="h-3.5 w-3.5" aria-hidden="true" />Sao chép để nhập lại</button>
        <button disabled={context.busy} onClick={close}><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />Về danh sách phiếu</button>
      </div>
    </div>
    <p className="m-0 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
      Phiếu đã xác nhận không thể sửa trực tiếp. Hãy tạo bản nháp thay thế, ghi lý do và gửi duyệt. Phiếu gốc vẫn được giữ lại.
    </p>
    <div className="grid items-start gap-5 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <ReceiptLines receipt={receipt} />
          <div className="cp4-actions mt-3 border-t border-slate-100 pt-3 !mb-0">
            {[...new Set(receipt.lines.map(line => line.ingredientId))].map(id => (
              <button key={id} className="!min-h-[34px] !text-xs" disabled={context.busy} onClick={() => stock(id)}>
                Xem tồn / thẻ kho {receipt.lines.find(line => line.ingredientId === id)?.rawName}
              </button>
            ))}
          </div>
        </div>
        {(receipt.replacementReceiptId || receipt.replacesReceiptId) && (
          <div className="cp4-actions !m-0">
            {receipt.replacementReceiptId && <button disabled={context.busy} onClick={() => open(receipt.replacementReceiptId ?? "")}>Mở phiếu thay thế {shortCode(receipt.replacementReceiptId)}</button>}
            {receipt.replacesReceiptId && <button disabled={context.busy} onClick={() => open(receipt.replacesReceiptId ?? "")}>Mở phiếu gốc {shortCode(receipt.replacesReceiptId)}</button>}
          </div>
        )}
        {context.canWrite && (
          <>
            <section aria-label="Điều kiện điều chỉnh" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-2.5">
              <h3 className="!m-0 text-sm font-bold text-slate-900">Điều chỉnh phiếu</h3>
              <p className="m-0 text-xs text-slate-600">Hệ thống kiểm tra điều kiện tiền/nợ, kỳ khóa và lịch sử trước khi thực hiện. Không hỗ trợ quy trình đối soát tài chính mở rộng trong luồng này.</p>
              <div className="cp4-actions !mb-0">
                <button disabled={context.busy || !context.online || !!receipt.replacementReceiptId} onClick={() => copy(receipt.receiptId, receipt.receiptId)}>Tạo nháp thay thế để điều chỉnh</button>
                <button disabled={context.busy || !!receipt.replacementReceiptId} onClick={() => setChooseDraft(true)}>Chọn nháp hiện có làm thay thế</button>
              </div>
            </section>
            <OutboxRecovery receiptId={receipt.receiptId} refresh={refresh} />
          </>
        )}
      </div>
      <aside className="space-y-4 lg:sticky lg:top-20 lg:col-span-4">
        {context.branch && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <ReceiptFacts receipt={receipt} timezone={context.branch.timezone} branchName={context.branch.name} />
          </div>
        )}
        {receipt.paymentMode === "DEBT" && receipt.supplierId && <SupplierPayable id={receipt.supplierId} />}
        {receipt.invoiceImageUrl && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <PrivateReceiptImage path={receipt.invoiceImageUrl} />
          </div>
        )}
      </aside>
    </div>
    {chooseDraft && <ReplacementPicker original={receipt.receiptId} close={() => setChooseDraft(false)} choose={id => { setChooseDraft(false); open(id, receipt.receiptId); }} />}
  </section>;
}
function SupplierPayable({ id }: { id: string }) {
  const query = useReceiptDebt(id);
  return <section aria-label="Công nợ nhà cung cấp" className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-sm space-y-1.5">
    <h3 className="!m-0 text-sm font-bold text-amber-950">Công nợ nhà cung cấp tại chi nhánh</h3>
    {query.isPending ? <p role="status" className="m-0 text-xs text-slate-600">Đang đọc công nợ…</p> : query.isError ? <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} /> : <p className="inventory-number !m-0 text-amber-900">Số dư phải trả: {formatVnd(query.data.payableBalance)} (toàn bộ phiếu của nhà cung cấp tại chi nhánh, không chỉ phiếu này).</p>}
  </section>;
}
function ReplacementPicker({ original, close, choose }: { original: string; close: () => void; choose: (id: string) => void }) {
  const context = useInventoryContext(); const [page, setPage] = useState(0); const query = useReceiptList("DRAFT", page, 20);
  return <Dialog title="Chọn phiếu nháp thay thế" onClose={close} busy={context.busy}>{query.isPending ? <p role="status">Đang tải phiếu nháp…</p> : query.isError ? <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} /> : <>
    {!query.data.content.length && <p role="status">Chưa có phiếu nháp tại chi nhánh.</p>}
    <ul className="space-y-2">{query.data.content.filter(row => row.receiptId !== original).map(row => <li key={row.receiptId}><button disabled={context.busy} onClick={() => choose(row.receiptId)}>Dùng nháp {shortCode(row.receiptId)} · {new Date(row.createdAt).toLocaleDateString("vi-VN")}</button></li>)}</ul>
    <Pagination page={page} last={page + 1 >= query.data.totalPages} total={query.data.totalElements} totalPages={query.data.totalPages} busy={query.isFetching || context.busy} change={setPage} />
  </>}</Dialog>;
}
function OutboxRecovery({ receiptId, refresh }: { receiptId: string; refresh: () => Promise<void> }) {
  const context = useInventoryContext(); const action = useInventoryAction(); const [status, setStatus] = useState("DEAD"); const query = useReceiptOutbox(status, context.canWrite); const [message, setMessage] = useState("");
  return <section aria-label="Xử lý khoản chi bởi quản lý" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
    <h3 className="!m-0 text-sm font-bold text-slate-900">Khoản chi chờ / lỗi</h3>
    <p className="m-0 text-xs text-slate-600">Không coi PENDING hoặc DEAD là đã chi thành công. Gửi thủ công sẽ xử lý các khoản chi đang chờ của chi nhánh, không chỉ phiếu đang mở; không tự chạy lại.</p>
    <div className="flex flex-wrap items-end gap-3">
      <label className="min-w-[180px] flex-1 max-w-xs">Trạng thái hàng đợi<select value={status} disabled={context.busy} onChange={event => setStatus(event.target.value)}><option value="DEAD">Cần xử lý</option><option value="PENDING">Đang chờ</option><option value="DELIVERED">Đã ghi chi</option></select></label>
      <button disabled={context.busy || !context.online} onClick={() => void action.run(async signal => { const delivered = await dispatchOutbox(signal); setMessage(`Đã chuyển ${delivered} khoản chi của chi nhánh. Kiểm tra trạng thái từng phiếu trong sổ quỹ.`); await query.refetch(); await refresh(); })}>{action.busy ? "Đang gửi…" : "Gửi các khoản chi đang chờ của chi nhánh"}</button>
    </div>
    {query.isPending ? <p role="status">Đang tải trạng thái khoản chi…</p> : query.isError ? <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} /> : <>
      {!query.data.some(event => event.receiptId === receiptId) && <p role="status" className="m-0 text-xs text-slate-500">Không có khoản chi của phiếu này trong danh sách trạng thái đang chọn.</p>}
      {query.data.filter(event => event.receiptId === receiptId).map(event => <div key={event.eventId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="m-0 text-xs font-medium text-slate-800">Sự kiện {shortCode(event.eventId)} · {businessLabel(event.status)} · {event.attempts} lần thử</p>{event.status === "DEAD" && <button disabled={context.busy || !context.online} onClick={() => void action.run(async signal => { await replayOutbox(event.eventId, signal); setMessage("Đã yêu cầu xếp lại hàng đợi. Kiểm tra sổ quỹ trước khi ghi chi lần nữa."); await query.refetch(); await refresh(); })}>Xếp lại khoản chi {shortCode(event.eventId)}</button>}</div>)}
    </>}
    {message && <MessageBox>{message}</MessageBox>}{action.message && <MessageBox tone="error">{action.message}</MessageBox>}
  </section>;
}
