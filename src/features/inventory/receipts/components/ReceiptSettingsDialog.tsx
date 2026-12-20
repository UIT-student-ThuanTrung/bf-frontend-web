import { MessageBox } from "@/shared/ui/MessageBox";
import { useState } from "react";
import { ApiError } from "@/shared/api/client";
import { Dialog } from "@/shared/ui/Dialog";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { useInventoryAction, useInventoryContext } from "@/features/inventory/components/InventoryContext";
import { numericField } from "@/features/inventory/lib/ingredient-input";
import { enrollReceiptPin, saveReceiptSettings, type Settings } from "@/features/inventory/receipts/api/receipt-api";
import { useReceiptSettings } from "@/features/inventory/receipts/api/use-receipts";

export function ReceiptSettingsDialog({ close, saved }: { close: () => void; saved: (message: string) => Promise<void> }) {
  const context = useInventoryContext(); const query = useReceiptSettings();
  return <Dialog title="Ngưỡng cảnh báo giá nhập" onClose={close} busy={context.busy}>
    {query.isPending ? <p role="status">Đang tải ngưỡng hiện hành…</p> : query.isError ? <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} /> : <SettingsForm current={query.data} saved={saved} />}
  </Dialog>;
}
function SettingsForm({ current, saved }: { current: Settings; saved: (message: string) => Promise<void> }) {
  const context = useInventoryContext(); const action = useInventoryAction(); const [warning, setWarning] = useState(String(current.warningPercent)); const [approval, setApproval] = useState(String(current.approvalPercent));
  return <form onSubmit={event => { event.preventDefault(); void action.run(async signal => {
    const warningPercent = numericField(warning, 6, 3, true, "warningPercent"); const approvalPercent = numericField(approval, 6, 3, true, "approvalPercent");
    if (approvalPercent <= warningPercent) throw new ApiError("Ngưỡng duyệt phải lớn hơn ngưỡng cảnh báo.", 400);
    await saveReceiptSettings({ warningPercent, approvalPercent }, signal); await saved("Đã lưu ngưỡng cảnh báo và phê duyệt.");
  }); }}><fieldset disabled={context.busy || !context.online}>
    <label>Ngưỡng cảnh báo (%)<input required inputMode="decimal" value={warning} onChange={event => setWarning(event.target.value)} /></label>
    <label>Ngưỡng cần phê duyệt (%)<input required inputMode="decimal" value={approval} onChange={event => setApproval(event.target.value)} /></label>
    <p>Máy chủ áp dụng ngưỡng khi đối soát. Thay đổi ngưỡng làm đối soát/phê duyệt cũ không còn tương ứng.</p>
    <button className="primary">{action.busy ? "Đang lưu…" : "Lưu ngưỡng"}</button>
  </fieldset>{action.message && <MessageBox tone="error">{action.message}</MessageBox>}</form>;
}
export function ReceiptPinDialog({ close, saved }: { close: () => void; saved: (message: string) => Promise<void> }) {
  const context = useInventoryContext(); const action = useInventoryAction(); const [credential, setCredential] = useState(""); const [pin, setPin] = useState("");
  return <Dialog title="Thiết lập PIN duyệt phiếu riêng" onClose={close} busy={context.busy}><form onSubmit={event => {
    event.preventDefault(); const currentCredential = credential; const newPin = pin; setCredential(""); setPin("");
    void action.run(async signal => {
      if (!currentCredential || !/^\d{4}$/.test(newPin)) throw new ApiError("Cần thông tin xác thực hiện tại và PIN duyệt mới đúng 4 chữ số.", 400);
      await enrollReceiptPin({ currentCredential, newPin }, signal); await saved("Đã thiết lập PIN duyệt phiếu riêng; phê duyệt cũ bị mất hiệu lực.");
    });
  }}><fieldset disabled={context.busy || !context.online}>
    <p>Chủ cửa hàng dùng mật khẩu tài khoản, quản lý dùng thông tin đăng nhập hiện tại để xác thực. Không coi mật khẩu là PIN duyệt mặc định.</p>
    <label>Thông tin xác thực hiện tại<input type="password" autoComplete="off" required maxLength={128} value={credential} onChange={event => setCredential(event.target.value)} /></label>
    <label>PIN duyệt mới (4 chữ số)<input type="password" inputMode="numeric" autoComplete="off" pattern="[0-9]{4}" maxLength={4} required value={pin} onChange={event => setPin(event.target.value)} /></label>
    <button className="primary">{action.busy ? "Đang thiết lập…" : "Thiết lập PIN duyệt"}</button>
  </fieldset>{action.message && <MessageBox tone="error">{action.message}</MessageBox>}</form></Dialog>;
}
