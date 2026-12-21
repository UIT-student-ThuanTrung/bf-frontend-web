import { MessageBox } from "@/shared/ui/MessageBox";
import { shortCode } from "@/shared/auth/useStaffNames";
import { useState } from "react";
import { ApiError } from "@/shared/api/client";
import { Dialog } from "@/shared/ui/Dialog";
import { ReadError, Pagination } from "@/shared/ui/ReadFeedback";
import { requiredText } from "@/features/inventory/lib/ingredient-input";
import { useInventoryAction, useInventoryContext } from "@/features/inventory/components/InventoryContext";
import { useReceiptApprovers } from "@/features/inventory/receipts/api/use-receipts";
import { approveReceipt } from "@/features/inventory/receipts/api/receipt-api";
import type { ReceiptApproval } from "@/features/inventory/receipts/api/receipt-schemas";

export interface ApprovalTarget { id: string; fingerprint: string; action: ReceiptApproval["actionType"]; reason?: string }
export function ReceiptApprovalDialog({ target, close, approved }: { target: ApprovalTarget; close: () => void; approved: (grant: ReceiptApproval) => void }) {
  const context = useInventoryContext(); const action = useInventoryAction(); const [page, setPage] = useState(0); const query = useReceiptApprovers(page);
  const [selected, setSelected] = useState(""); const [pin, setPin] = useState(""); const [reason, setReason] = useState(target.reason ?? "");
  return <Dialog title={target.action === "RECEIPT_ADJUST" ? "Phê duyệt điều chỉnh phiếu" : "Phê duyệt chênh lệch giá"} onClose={close} busy={context.busy}>
    <p>Phiếu: <code>{shortCode(target.id)}</code></p><p>Phê duyệt gắn đúng phiếu, nội dung và người yêu cầu. Khi hết hạn hoặc thay đổi nội dung, bạn cần xin duyệt lại.</p>
    {query.isPending ? <p role="status">Đang tải người được quyền duyệt…</p> : query.isError ? <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} /> : <form onSubmit={event => {
      event.preventDefault(); const credential = pin; setPin("");
      void action.run(async signal => {
        if (!query.data?.content.some(row => row.approverId === selected)) throw new ApiError("Chọn người duyệt từ danh sách máy chủ.", 400);
        if (!/^\d{4}$/.test(credential)) throw new ApiError("PIN duyệt phiếu gồm đúng 4 chữ số, khác PIN đăng nhập.", 400);
        const grant = await approveReceipt({ approverId: selected, pin: credential, targetId: target.id, actionType: target.action, fingerprint: target.fingerprint, reason: requiredText(target.reason ?? reason, 500, "reason") }, signal);
        approved(grant); close();
      });
    }}><fieldset disabled={context.busy || !context.online}>
      <label>Người duyệt đủ điều kiện<select required value={selected} onChange={event => setSelected(event.target.value)}><option value="">Chọn người duyệt</option>{query.data.content.map(row => <option key={row.approverId} value={row.approverId}>{row.displayName} · {row.roleCode === "OWNER" ? "Chủ cửa hàng" : "Quản lý"}</option>)}</select></label>
      {!query.data.content.length && <p role="status">Chưa có người đủ điều kiện duyệt trên trang này.</p>}
      <Pagination page={query.data.page} last={page + 1 >= query.data.totalPages} total={query.data.totalElements} busy={query.isFetching || context.busy} change={value => { setPage(value); setSelected(""); setPin(""); }} />
      <label>Lý do phê duyệt<textarea required maxLength={500} value={target.reason ?? reason} readOnly={target.reason !== undefined} onChange={event => setReason(event.target.value)} /></label>
      <label>PIN duyệt phiếu (4 chữ số)<input type="password" inputMode="numeric" autoComplete="off" pattern="[0-9]{4}" maxLength={4} required value={pin} onChange={event => setPin(event.target.value)} /></label>
      <p>Sai PIN 3 lần sẽ bị server khóa duyệt 5 phút. PIN được xóa sau mỗi lần gửi.</p>
      <button className="primary" disabled={!selected}>{action.busy ? "Đang xin phê duyệt…" : "Xin phê duyệt"}</button>
    </fieldset></form>}
    {action.message && <MessageBox tone="error">{action.message}</MessageBox>}
  </Dialog>;
}
