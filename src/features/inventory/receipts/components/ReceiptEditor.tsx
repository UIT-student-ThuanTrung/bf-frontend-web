import { MessageBox } from "@/shared/ui/MessageBox";
import { shortCode } from "@/shared/auth/useStaffNames";
import { ReceiptOcr } from "./ReceiptOcr";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/shared/api/client";
import { SupplierChoice } from "@/features/inventory/components/InventoryControls";
import { useInventoryAction, useInventoryContext } from "@/features/inventory/components/InventoryContext";
import { useInventoryScope } from "@/features/inventory/api/use-inventory";
import { confirmReceipt, createReceipt, getReceipt, quoteReceipt, receiptDrawers, saveReceipt } from "@/features/inventory/receipts/api/receipt-api";
import type { PurchaseReceipt, ReceiptApproval, ReceiptQuote } from "@/features/inventory/receipts/api/receipt-schemas";
import { attemptSlot, beginAttempt, clearAttempt, getAttempt } from "@/features/inventory/receipts/lib/receipt-attempts";
import { approvalRequired, definitiveRejection, draftInput, emptyReceipt, formFromInput, formFromReceipt, lineAmount, selectedLine, validApproval, type ReceiptForm } from "@/features/inventory/receipts/lib/receipt-input";
import { ReceiptFacts } from "@/features/inventory/receipts/components/ReceiptFacts";
import { ReceiptImageUpload } from "@/features/inventory/receipts/components/ReceiptImage";
import { ReceiptIngredientLookup, ReceiptLineEditor } from "@/features/inventory/receipts/components/ReceiptLineEditor";
import { ReceiptApprovalDialog } from "@/features/inventory/receipts/components/ReceiptApprovalDialog";
import { ReceiptWarnings, ApprovalStatus } from "@/features/inventory/receipts/components/ReceiptReview";
import { ReceiptAdjustment } from "@/features/inventory/receipts/components/ReceiptAdjustment";

type Version = Awaited<ReturnType<typeof getReceipt>>;
export function ReceiptEditor({ initial, original, close, confirmed }: { initial?: Version; original?: string; close: () => void; confirmed: (receipt: PurchaseReceipt | string, message: string) => void }) {
  const context = useInventoryContext(); const scope = useInventoryScope(); const action = useInventoryAction(); const cache = useQueryClient();
  const [snapshot, setSnapshot] = useState(initial);
  const initialAttempt = getAttempt(attemptSlot(initial ? "save" : "create", initial?.receipt.receiptId));
  const [form, setForm] = useState<ReceiptForm>(() => initialAttempt && (initialAttempt.kind === "create" || initialAttempt.kind === "save") ? formFromInput(initialAttempt.body) : initial ? formFromReceipt(initial.receipt) : emptyReceipt());
  const [review, setReview] = useState<ReceiptQuote | null>(null); const [grant, setGrant] = useState<ReceiptApproval | null>(null); const [approvalOpen, setApprovalOpen] = useState(false); const [ack, setAck] = useState(false);
  const [notice, setNotice] = useState(""); const [stale, setStale] = useState(false); const [comparison, setComparison] = useState<Version | null>(null);
  const saveSlot = attemptSlot(snapshot ? "save" : "create", snapshot?.receipt.receiptId);
  const confirmSlot = attemptSlot("confirm", snapshot?.receipt.receiptId);
  const pendingSave = getAttempt(saveSlot); const pendingConfirm = getAttempt(confirmSlot);
  const adjustmentSlot = original ? attemptSlot("adjust", original) : "";
  const pendingAdjustment = original ? getAttempt(adjustmentSlot) : undefined;
  const locked = context.busy || !!pendingSave || !!pendingConfirm || !!pendingAdjustment;
  function change(next: ReceiptForm) { setForm(next); setReview(null); setGrant(null); setAck(false); setComparison(null); }
  async function persist(signal: AbortSignal): Promise<Version> {
    const body = draftInput(form); let pending = getAttempt(saveSlot);
    if (!pending) pending = beginAttempt(saveSlot, snapshot ? { kind: "save", target: snapshot.receipt.receiptId, etag: snapshot.etag, body } : { kind: "create", key: crypto.randomUUID(), body });
    if (pending.kind !== "create" && pending.kind !== "save") throw new ApiError("Lần lưu không hợp lệ.", 409);
    if (JSON.stringify(body) !== JSON.stringify(pending.body)) throw new ApiError("Giữ nguyên nội dung của lần lưu chưa rõ kết quả.", 409);
    let result: Version;
    try { result = pending.kind === "create" ? await createReceipt(pending.body, pending.key, signal) : await saveReceipt(pending.target, pending.etag, pending.body, signal); }
    catch (error) { if (definitiveRejection(error)) clearAttempt(saveSlot); if (error instanceof ApiError && [412, 428].includes(error.status)) setStale(true); throw error; }
    clearAttempt(saveSlot); setSnapshot(result); setForm(formFromReceipt(result.receipt)); setStale(false); setComparison(null); setReview(null); setGrant(null); setAck(false);
    setNotice("Đã lưu nháp. Chưa ghi tồn hoặc tài chính."); void cache.invalidateQueries({ queryKey: [...scope.key, "receipts"] }); return result;
  }
  const [drawers, setDrawers] = useState<Awaited<ReturnType<typeof receiptDrawers>>>([]);
  const [shiftId, setShiftId] = useState("");
  async function prepareReview(signal: AbortSignal) {
    draftInput(form, true); const current = await persist(signal);
    const quote = await quoteReceipt(current.receipt.receiptId, signal);
    if (quote.version !== current.receipt.version) throw new ApiError("Phiếu đã đổi sau khi lưu. Đọc lại và so sánh trước khi đối soát.", 409);
    const saved = formFromReceipt(current.receipt);
    const cash = !original && saved.payment === "PAID" && saved.fund === "CASH"
      && saved.lines.some(line => lineAmount(line.quantity, line.price) > 0n);
    setShiftId("");
    setDrawers(cash ? await receiptDrawers(signal) : []);
    setReview(quote);
  }
  async function confirm(signal: AbortSignal) {
    if (!snapshot) throw new ApiError("Cần lưu và đối soát trước khi xác nhận.", 400);
    let pending = getAttempt(confirmSlot);
    if (!pending) {
      if (!review) throw new ApiError("Cần đối soát trước khi xác nhận.", 400);
      if (drawers.length && !drawers.some(row => row.shiftId === shiftId)) {
        throw new ApiError("Chọn két chi tiền mặt đang mở.", 400);
      }
      const fresh = await quoteReceipt(snapshot.receipt.receiptId, signal);
      if (fresh.fingerprint !== review.fingerprint || fresh.version !== snapshot.receipt.version) { setReview(fresh); setGrant(null); setAck(false); throw new ApiError("Giá, cấu hình hoặc phiếu đã thay đổi. Kiểm tra lại cảnh báo và xin phê duyệt mới.", 409); }
      if (fresh.warnings.length && !ack) throw new ApiError("Cần xác nhận các cảnh báo đang hiển thị.", 400);
      if (approvalRequired(fresh) && !validApproval(grant, snapshot.receipt.receiptId, fresh.fingerprint, "RECEIPT_PRICE_VARIANCE")) { setGrant(null); throw new ApiError("Cần phê duyệt giá còn hiệu lực cho đúng nội dung này.", 403); }
      pending = beginAttempt(confirmSlot, { kind: "confirm", target: snapshot.receipt.receiptId, etag: snapshot.etag, body: { confirmKey: crypto.randomUUID(), acknowledgeWarnings: ack, ...(shiftId ? { shiftId } : {}), ...(grant ? { approvalId: grant.requestId } : {}) } });
    }
    if (pending.kind !== "confirm") throw new ApiError("Lần xác nhận không hợp lệ.", 409);
    let receipt: PurchaseReceipt;
    try { receipt = await confirmReceipt(pending.target, pending.etag, pending.body, signal); }
    catch (error) {
      if (definitiveRejection(error)) {
        clearAttempt(confirmSlot); setGrant(null); setReview(null); setAck(false); setShiftId(""); setDrawers([]);
        if (error instanceof ApiError && error.status === 409 && snapshot.receipt.fund === "CASH") {
          setNotice("Kiểm tra lại phiếu và chọn Lưu và đối soát để tải lại các két đang mở.");
        }
      }
      throw error;
    }
    clearAttempt(confirmSlot); confirmed(receipt, "Đã xác nhận kho. Trạng thái tài chính được hiển thị riêng theo kết quả máy chủ.");
    void cache.invalidateQueries({ queryKey: scope.key });
  }
  return <section aria-label="Soạn phiếu nhập"><div className="inventory-title"><h2>{original ? "Nháp thay thế để điều chỉnh" : snapshot ? "Tiếp tục phiếu nháp" : "Tạo phiếu nhập thủ công"}</h2><button disabled={context.busy} onClick={close}>Về danh sách phiếu</button></div>
    {original && <p className="inventory-warning">Phiếu gốc: {original}. Nháp này phải đi qua xác nhận điều chỉnh, không xác nhận kho riêng.</p>}
    {snapshot && context.branch && <ReceiptFacts receipt={snapshot.receipt} timezone={context.branch.timezone} branchName={context.branch.name} />}
    {notice && <MessageBox tone="success">{notice}</MessageBox>}{action.message && <MessageBox tone="error">{action.message}</MessageBox>}
    {(pendingSave || pendingConfirm) && <p role="status" className="inventory-warning">Lần gửi đã có mã/nội dung cố định. Nếu mất phản hồi, chưa thể kết luận chưa ghi. Chỉ chủ động đọc kết quả hoặc thử lại đúng lần gửi này.</p>}
    {stale && <p role="alert" className="inventory-warning">Phiên bản đã thay đổi. Nội dung đang nhập được giữ; đọc bản máy chủ để so sánh, không tự ghi đè.</p>}
    <fieldset disabled={locked || stale}><legend>Nội dung nháp</legend><div className="inventory-form-grid">
      <label>Hình thức thanh toán<select value={form.payment} onChange={event => { const payment = event.target.value; if (payment === "PAID" || payment === "DEBT") change({ ...form, payment }); }}><option value="PAID">Đã trả ngay</option><option value="DEBT">Ghi nợ nhà cung cấp</option></select></label>
      {form.payment === "PAID" && <label>Quỹ thanh toán<select value={form.fund} onChange={event => change({ ...form, fund: event.target.value })}><option value="">Chọn quỹ khi có tiền phải trả</option><option value="CASH">Tiền mặt</option><option value="BANK">Ngân hàng</option></select></label>}
    </div><SupplierChoice value={form.supplier} change={supplier => change({ ...form, supplier })} disabled={locked || stale} legend="Nhà cung cấp của phiếu (bắt buộc khi ghi nợ)" />{form.payment === "DEBT" && <p>Ghi nợ bắt buộc có nhà cung cấp cùng gian hàng; không tạo khoản chi tiền.</p>}</fieldset>
    {!snapshot && !original && !form.lines.length && !form.image && scope.session?.claims.role === "STOREKEEPER" &&
      <ReceiptOcr disabled={locked || stale || !context.online} apply={(image, lines) => change({ ...form, image, lines })} />}
    <ReceiptIngredientLookup disabled={locked || stale} add={ingredient => { try { change({ ...form, lines: [...form.lines, selectedLine(ingredient)] }); } catch (error) { action.setMessage(error instanceof Error ? error.message : "Không chọn được nguyên liệu."); } }} />
    {!form.lines.length && <p role="status">Chưa có dòng nguyên liệu. Có thể lưu nháp rỗng; cần thêm dòng trước khi đối soát.</p>}
    {form.lines.map(line => <ReceiptLineEditor key={line.key} line={line} disabled={locked || stale} change={next => change({ ...form, lines: form.lines.map(row => row.key === line.key ? next : row) })} remove={() => change({ ...form, lines: form.lines.filter(row => row.key !== line.key) })} />)}
    <ReceiptImageUpload path={form.image} disabled={locked || stale} change={image => change({ ...form, image })} />
    <p className="inventory-meta">Lượng quy đổi và thành tiền khi nhập là dự kiến, không phải giá vốn hay tiền đã ghi sổ. Khi xác nhận, hệ thống lưu lại đơn giá và lượng quy đổi tại thời điểm nhập. Nháp không làm thay đổi tồn.</p>
    <div className="cp4-actions"><button disabled={context.busy || !context.online || stale || !!pendingConfirm || !!pendingAdjustment} onClick={() => void action.run(signal => persist(signal).then(() => undefined))}>{action.busy ? "Đang lưu…" : pendingSave ? "Thử lại đúng lần lưu nháp" : "Lưu nháp"}</button>
      <button className="primary" disabled={context.busy || !context.online || stale || !!pendingConfirm || !!pendingAdjustment || !form.lines.length} onClick={() => void action.run(prepareReview)}>Lưu và đối soát</button>
      {snapshot && <button disabled={context.busy} onClick={() => void action.run(async signal => {
        const server = await getReceipt(snapshot.receipt.receiptId, signal);
        if (server.receipt.status === "CONFIRMED") { clearAttempt(confirmSlot); clearAttempt(saveSlot); if (original && server.receipt.replacesReceiptId === original) clearAttempt(adjustmentSlot); confirmed(server.receipt, "Đã đọc được phiếu xác nhận từ máy chủ."); }
        else setComparison(server);
      })}>Đọc bản máy chủ để so sánh</button>}
    </div>
    {pendingConfirm && !review && <button className="primary" disabled={context.busy || !context.online} onClick={() => void action.run(confirm)}>Thử lại cùng mã và nội dung xác nhận</button>}
    {pendingAdjustment && !review && snapshot && original && <ReceiptAdjustment original={original} replacement={snapshot.receipt} quote={null} acknowledged={false} priceGrant={null} confirmed={confirmed} />}
    {comparison && <section className="inventory-warning" aria-label="So sánh phiên bản máy chủ"><h3>Bản máy chủ — phiên bản {comparison.receipt.version}</h3><p>{comparison.receipt.paymentMode} · Nhà cung cấp {comparison.receipt.supplierId ?? "không chọn"}</p><ul>{comparison.receipt.lines.map(line => <li key={line.lineId}>{line.rawName}: {line.quantity} {line.purchaseUnit} × {line.unitPrice} đ</li>)}</ul><p>Bản đang nhập chưa bị thay thế. Chỉ chọn dùng bản máy chủ sau khi đã đối chiếu.</p><button disabled={context.busy || !!pendingConfirm || !!pendingAdjustment} onClick={() => { clearAttempt(saveSlot); setSnapshot(comparison); setForm(formFromReceipt(comparison.receipt)); setComparison(null); setStale(false); setReview(null); setGrant(null); setAck(false); }}>Tôi đã so sánh, dùng bản máy chủ</button></section>}
    {review && snapshot && <section aria-label="Đối soát phiếu trước khi ghi kho"><ReceiptWarnings names={new Map(snapshot.receipt.lines.map(row => [row.ingredientId, row.rawName]))} quote={review} acknowledged={ack} change={setAck} disabled={context.busy || !!pendingConfirm || !!pendingAdjustment} />
      {drawers.length > 0 && <label>Két chi tiền mặt
        <select required value={shiftId} disabled={locked || !context.online} onChange={event => setShiftId(event.target.value)}>
          <option value="">Chọn quầy và mã ca</option>
          {drawers.map(row => <option key={row.shiftId} value={row.shiftId}>{row.label} · Ca {shortCode(row.shiftId)}</option>)}
        </select>
      </label>}
      {approvalRequired(review) && <>{context.branch && <ApprovalStatus grant={grant} timezone={context.branch.timezone} />}<button disabled={context.busy || !context.online || !!pendingConfirm || !!pendingAdjustment} onClick={() => setApprovalOpen(true)}>Xin phê duyệt giá nhập</button></>}
      {original ? <ReceiptAdjustment original={original} replacement={snapshot.receipt} quote={review} acknowledged={ack} priceGrant={grant} confirmed={confirmed} /> : <button className="primary" disabled={context.busy || !context.online || !!pendingSave || (!pendingConfirm && ((drawers.length > 0 && !shiftId) || (review.warnings.length > 0 && !ack)))} onClick={() => void action.run(confirm)}>{action.busy ? "Đang xác nhận…" : pendingConfirm ? "Thử lại cùng mã và nội dung xác nhận" : "Xác nhận nhập kho"}</button>}
    </section>}
    {approvalOpen && review && snapshot && <ReceiptApprovalDialog target={{ id: snapshot.receipt.receiptId, fingerprint: review.fingerprint, action: "RECEIPT_PRICE_VARIANCE" }} close={() => setApprovalOpen(false)} approved={setGrant} />}
  </section>;
}
