import { MessageBox } from "@/shared/ui/MessageBox";
import { shortCode } from "@/shared/auth/useStaffNames";
import { useState } from "react";
import { ApiError } from "@/shared/api/client";
import { useInventoryAction, useInventoryContext } from "@/features/inventory/components/InventoryContext";
import { requiredText } from "@/features/inventory/lib/ingredient-input";
import { adjustmentQuote, adjustReceipt, quoteReceipt } from "@/features/inventory/receipts/api/receipt-api";
import type { PurchaseReceipt, ReceiptApproval, ReceiptQuote } from "@/features/inventory/receipts/api/receipt-schemas";
import { attemptSlot, beginAttempt, clearAttempt, getAttempt } from "@/features/inventory/receipts/lib/receipt-attempts";
import { approvalRequired, definitiveRejection, validApproval } from "@/features/inventory/receipts/lib/receipt-input";
import { ReceiptApprovalDialog } from "@/features/inventory/receipts/components/ReceiptApprovalDialog";
import { ApprovalStatus } from "@/features/inventory/receipts/components/ReceiptReview";

export function ReceiptAdjustment({ original, replacement, quote, acknowledged, priceGrant, confirmed }: { original: string; replacement: PurchaseReceipt; quote: ReceiptQuote | null; acknowledged: boolean; priceGrant: ReceiptApproval | null; confirmed: (receipt: PurchaseReceipt | string, message: string) => void }) {
  const context = useInventoryContext(); const action = useInventoryAction(); const slot = attemptSlot("adjust", original); const pending = getAttempt(slot);
  const [reason, setReason] = useState(pending?.kind === "adjust" ? pending.body.reason : ""); const [fingerprint, setFingerprint] = useState("");
  const [grant, setGrant] = useState<ReceiptApproval | null>(null); const [approvalOpen, setApprovalOpen] = useState(false);
  if (!context.canWrite) return <p role="alert">Chỉ chủ cửa hàng hoặc quản lý được xác nhận điều chỉnh.</p>;
  return <section aria-label="Điều chỉnh phiếu gốc"><h3>Điều chỉnh nguyên bản bằng nháp thay thế</h3><p>Giữ nguyên phiếu gốc {shortCode(original)}; dùng nháp {shortCode(replacement.receiptId)} để đảo/thay thế trong một giao dịch máy chủ.</p>
    <p className="inventory-warning">Phiếu đã thanh toán có tiền, nợ đã thanh toán, kỳ khóa/hóa đơn chính thức hoặc lịch sử chưa hỗ trợ không thể điều chỉnh tại đây. Không thực hiện điều chỉnh một phần tài chính/kho.</p>
    <label>Lý do điều chỉnh<textarea required maxLength={500} disabled={context.busy || !!pending} value={reason} onChange={event => { setReason(event.target.value); setFingerprint(""); setGrant(null); }} /></label>
    <button disabled={context.busy || !context.online || !!pending || !quote} onClick={() => void action.run(async signal => { const text = requiredText(reason, 500, "reason"); const proof = await adjustmentQuote(original, replacement.receiptId, text, signal); setReason(text); setFingerprint(proof); setGrant(null); })}>Chuẩn bị phê duyệt điều chỉnh</button>
    {fingerprint && <><button disabled={context.busy || !context.online || !!pending} onClick={() => setApprovalOpen(true)}>Xin phê duyệt điều chỉnh</button>{context.branch && <ApprovalStatus grant={grant} timezone={context.branch.timezone} />}</>}
    {pending && <p role="status" className="inventory-warning">Chưa rõ kết quả điều chỉnh trước. Không đổi lý do, nháp hoặc mã; có thể đọc lại phiếu gốc/nháp để kiểm tra liên kết, hoặc thử lại đúng lần gửi.</p>}
    <button className="primary" disabled={context.busy || !context.online || (!pending && (!quote || !fingerprint || !grant || (quote.warnings.length > 0 && !acknowledged)))} onClick={() => void action.run(async signal => {
      let attempt = getAttempt(slot);
      if (!attempt) {
        if (!quote) throw new ApiError("Cần đối soát nháp trước khi xin điều chỉnh.", 400);
        const text = requiredText(reason, 500, "reason"); const latest = await adjustmentQuote(original, replacement.receiptId, text, signal); const price = await quoteReceipt(replacement.receiptId, signal);
        if (latest !== fingerprint || price.fingerprint !== quote.fingerprint || price.version !== replacement.version) { setFingerprint(""); setGrant(null); throw new ApiError("Phiếu hoặc giá đã thay đổi. Đối soát lại cả nháp và điều chỉnh trước khi duyệt.", 409); }
        if (!validApproval(grant, original, latest, "RECEIPT_ADJUST")) { setGrant(null); throw new ApiError("Phê duyệt điều chỉnh đã hết hạn hoặc không khớp nội dung.", 403); }
        if (approvalRequired(price) && !validApproval(priceGrant, replacement.receiptId, price.fingerprint, "RECEIPT_PRICE_VARIANCE")) throw new ApiError("Cần phê duyệt chênh lệch giá riêng cho nháp thay thế.", 403);
        if (price.warnings.length && !acknowledged) throw new ApiError("Cần xác nhận cảnh báo giá của nháp thay thế.", 400);
        if (!grant) throw new ApiError("Cần phê duyệt điều chỉnh.", 403);
        attempt = beginAttempt(slot, { kind: "adjust", target: original, body: { replacementReceiptId: replacement.receiptId, confirmKey: crypto.randomUUID(), reason: text, approvalId: grant.requestId, ...(priceGrant ? { priceApprovalId: priceGrant.requestId } : {}), acknowledgeWarnings: acknowledged } });
      }
      if (attempt.kind !== "adjust" || attempt.body.replacementReceiptId !== replacement.receiptId) throw new ApiError("Lần điều chỉnh chưa rõ kết quả đang gắn với nháp khác. Hãy mở đúng nháp trước khi thử lại.", 409);
      let result: Awaited<ReturnType<typeof adjustReceipt>>;
      try { result = await adjustReceipt(original, attempt.body, signal); }
      catch (error) { if (definitiveRejection(error)) { clearAttempt(slot); setFingerprint(""); setGrant(null); } throw error; }
      clearAttempt(slot); confirmed(result.replacementReceiptId, "Máy chủ đã xác nhận điều chỉnh. Phiếu gốc và lịch sử được giữ nguyên.");
    })}>{action.busy ? "Đang xác nhận điều chỉnh…" : pending ? "Thử lại đúng lần điều chỉnh" : "Xác nhận điều chỉnh nguyên bản"}</button>
    {action.message && <MessageBox tone="error">{action.message}</MessageBox>}
    {approvalOpen && fingerprint && <ReceiptApprovalDialog target={{ id: original, fingerprint, action: "RECEIPT_ADJUST", reason }} close={() => setApprovalOpen(false)} approved={setGrant} />}
  </section>;
}
