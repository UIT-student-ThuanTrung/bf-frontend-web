import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/shared/api/client";
import { formatVnd } from "@/shared/lib/format";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { useInventoryScope } from "@/features/inventory/api/use-inventory";
import { MissingBranch, useInventoryAction, useInventoryContext } from "@/features/inventory/components/InventoryContext";
import { InventoryPagination, PageSize } from "@/features/inventory/components/InventoryControls";
import { branchDate } from "@/features/inventory/lib/inventory-format";
import { copyReceipt } from "@/features/inventory/receipts/api/receipt-api";
import { useReceipt, useReceiptList } from "@/features/inventory/receipts/api/use-receipts";
import type { PurchaseReceipt } from "@/features/inventory/receipts/api/receipt-schemas";
import { attemptSlot, beginAttempt, clearAttempt, getAttempt } from "@/features/inventory/receipts/lib/receipt-attempts";
import { definitiveRejection } from "@/features/inventory/receipts/lib/receipt-input";
import { FinancialStatus } from "@/features/inventory/receipts/components/ReceiptFacts";
import { ReceiptEditor } from "@/features/inventory/receipts/components/ReceiptEditor";
import { ReceiptDetail } from "@/features/inventory/receipts/components/ReceiptDetail";
import { ReceiptPinDialog, ReceiptSettingsDialog } from "@/features/inventory/receipts/components/ReceiptSettingsDialog";

type Selection = { kind: "new" } | { kind: "receipt"; id: string; original?: string; known?: PurchaseReceipt };
export function ReceiptWorkspace({ stock }: { stock: (ingredientId: string) => void }) {
  const context = useInventoryContext(); const scope = useInventoryScope(); const cache = useQueryClient(); const action = useInventoryAction();
  const [selection, setSelection] = useState<Selection | null>(null); const [message, setMessage] = useState(""); const [dialog, setDialog] = useState<"pin" | "settings" | null>(null);
  if (!context.ready || !context.branch) return <MissingBranch />;
  function confirmed(value: PurchaseReceipt | string, notice: string) {
    setMessage(notice); setSelection(typeof value === "string" ? { kind: "receipt", id: value } : { kind: "receipt", id: value.receiptId, known: value });
    void cache.invalidateQueries({ queryKey: scope.key });
  }
  async function saved(notice: string) { setDialog(null); setMessage(notice); await cache.invalidateQueries({ queryKey: scope.key }); }
  function copy(id: string, original?: string) {
    void action.run(async signal => {
      const slot = attemptSlot("copy", id); let attempt = getAttempt(slot);
      if (!attempt) attempt = beginAttempt(slot, { kind: "copy", target: id, key: crypto.randomUUID() });
      if (attempt.kind !== "copy") throw new ApiError("Lần sao chép không hợp lệ.", 409);
      let receipt: PurchaseReceipt;
      try { receipt = await copyReceipt(id, attempt.key, signal); }
      catch (error) { if (definitiveRejection(error)) clearAttempt(slot); throw error; }
      clearAttempt(slot); setSelection({ kind: "receipt", id: receipt.receiptId, original }); setMessage("Đã nhận phiếu sao chép. Kiểm tra nháp mới; ảnh và phê duyệt cũ không được mang sang.");
      void cache.invalidateQueries({ queryKey: [...scope.key, "receipts"] });
    });
  }
  const close = () => setSelection(null);
  const open = (id: string, original?: string) => setSelection({ kind: "receipt", id, original });
  return <section className="receipt-workspace" aria-label="Phiếu nhập thủ công"><header className="inventory-title"><h1>Phiếu nhập</h1>{!selection && <div className="cp4-actions"><button className="primary" data-dialog-return-focus disabled={context.busy || !context.online} onClick={() => setSelection({ kind: "new" })}>Tạo phiếu nhập</button>{context.canWrite && <><button disabled={context.busy} onClick={() => setDialog("pin")}>PIN duyệt phiếu riêng</button><button disabled={context.busy} onClick={() => setDialog("settings")}>Ngưỡng giá nhập</button></>}</div>}</header>
    {message && <p className="cp4-success" role="status">{message}</p>}{action.message && <p className="cp4-error" role="alert">{action.message} Nếu sao chép chưa rõ kết quả, thử lại trên cùng phiếu sẽ giữ nguyên mã và đích.</p>}
    {selection?.kind === "new" ? <ReceiptEditor key="new" close={close} confirmed={confirmed} /> : selection?.kind === "receipt" ? <ReceiptView key={selection.id + (selection.original ?? "")} selection={selection} close={close} confirmed={confirmed} open={open} copy={copy} stock={stock} /> : <ReceiptList open={open} copy={copy} />}
    {dialog === "pin" && context.canWrite && <ReceiptPinDialog close={() => setDialog(null)} saved={saved} />}{dialog === "settings" && context.canWrite && <ReceiptSettingsDialog close={() => setDialog(null)} saved={saved} />}
  </section>;
}
function ReceiptView({ selection, close, confirmed, open, copy, stock }: { selection: Extract<Selection, { kind: "receipt" }>; close: () => void; confirmed: (value: PurchaseReceipt | string, notice: string) => void; open: (id: string, original?: string) => void; copy: (id: string, original?: string) => void; stock: (id: string) => void }) {
  const query = useReceipt(selection.id);
  const known = selection.known;
  if (query.isError && !known) return <><ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} /><button onClick={close}>Về danh sách phiếu</button></>;
  if (!query.data && !known) return <p role="status">Đang tải phiếu nhập…</p>;
  const receipt = known?.status === "CONFIRMED" && query.data?.receipt.status !== "CONFIRMED" ? known : query.data?.receipt ?? known;
  if (!receipt) return null;
  if (receipt.status === "DRAFT" && query.data) return <ReceiptEditor initial={query.data} original={selection.original} close={close} confirmed={confirmed} />;
  return <>{query.isError && <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} />}<ReceiptDetail receipt={receipt} close={close} refresh={async () => { await query.refetch(); }} open={open} copy={copy} stock={stock} /></>;
}
function ReceiptList({ open, copy }: { open: (id: string) => void; copy: (id: string) => void }) {
  const context = useInventoryContext(); const [status, setStatus] = useState(""); const [page, setPage] = useState(0); const [size, setSize] = useState(20); const query = useReceiptList(status, page, size);
  return <><div className="inventory-filters receipt-filters"><label>Trạng thái phiếu<select value={status} disabled={context.busy} onChange={event => { setStatus(event.target.value); setPage(0); }}><option value="">Tất cả phiếu</option><option value="DRAFT">Nháp</option><option value="CONFIRMED">Đã xác nhận</option></select></label><PageSize value={size} disabled={context.busy} change={value => { setSize(value); setPage(0); }} /></div>
    {query.isPending ? <p role="status">Đang tải danh sách phiếu nhập…</p> : query.isError ? <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} /> : <>
      {!query.data.content.length ? <p role="status">{status ? "Không có phiếu khớp bộ lọc." : "Chưa có phiếu nhập tại chi nhánh. Chọn Tạo phiếu nhập để bắt đầu."}</p> : (
        <table className="inventory-summary receipt-list" aria-label="Danh sách phiếu nhập">
          <thead><tr><th>Phiếu</th><th>Trạng thái</th><th>Tạo lúc</th><th>Tổng tiền</th><th>Thao tác</th></tr></thead>
          <tbody>{query.data.content.map(row => {
            const shortId = row.receiptId.slice(0, 8);
            const openLabel = row.status === "DRAFT" ? "Tiếp tục nháp" : "Mở phiếu";
            return <tr key={row.receiptId}>
              <td data-label="Phiếu"><strong>Phiếu {shortId}</strong><details><summary>Xem mã đầy đủ</summary><code>{row.receiptId}</code></details></td>
              <td data-label="Trạng thái"><FinancialStatus receipt={row} /></td>
              <td data-label="Tạo lúc">{context.branch && branchDate(row.createdAt, context.branch.timezone)}</td>
              <td data-label="Tổng tiền" className="inventory-number">{row.status === "DRAFT" ? "Chưa chốt" : formatVnd(row.totalAmount)}</td>
              <td data-label="Thao tác"><div className="cp4-actions">
                <button aria-label={`${openLabel} ${shortId}`} disabled={context.busy} onClick={() => open(row.receiptId)}>{openLabel}</button>
                <button aria-label={`Nhập lại từ phiếu ${shortId}`} disabled={context.busy || !context.online} onClick={() => copy(row.receiptId)}>Nhập lại từ phiếu</button>
              </div></td>
            </tr>;
          })}</tbody>
        </table>
      )}
      <InventoryPagination data={query.data} busy={query.isFetching || context.busy} change={setPage} />
    </>}
  </>;
}
