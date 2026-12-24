import { MessageBox } from "@/shared/ui/MessageBox";
import { ArrowLeft } from "lucide-react";
import { formatVnd } from "@/shared/lib/format";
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
    if (quote.version !== current.receipt.version) throw new ApiError("Phiếu đã đổi sau khi lưu. Đọc lại và so sánh trước khi kiểm tra phiếu.", 409);
    const saved = formFromReceipt(current.receipt);
    const cash = !original && saved.payment === "PAID" && saved.fund === "CASH"
      && saved.lines.some(line => lineAmount(line.quantity, line.price) > 0n);
    setShiftId("");
    setDrawers(cash ? await receiptDrawers(signal) : []);
    setReview(quote);
  }
  async function confirm(signal: AbortSignal) {
    if (!snapshot) throw new ApiError("Cần lưu và kiểm tra phiếu trước khi xác nhận.", 400);
    let pending = getAttempt(confirmSlot);
    if (!pending) {
      if (!review) throw new ApiError("Cần kiểm tra phiếu trước khi xác nhận.", 400);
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
          setNotice("Kiểm tra lại phiếu và chọn Lưu và kiểm tra phiếu để tải lại các két đang mở.");
        }
      }
      throw error;
    }
    clearAttempt(confirmSlot); confirmed(receipt, "Đã nhập kho. Xem tình trạng thanh toán trong chi tiết phiếu.");
    void cache.invalidateQueries({ queryKey: scope.key });
  }
  const estimatedTotal = form.lines.reduce((sum, line) => {
    try { return sum + Number(lineAmount(line.quantity, line.price)); } catch { return sum; }
  }, 0);
  return <section aria-label="Soạn phiếu nhập" className="space-y-4"><div className="inventory-title"><h2 className="!m-0">{original ? "Nháp thay thế để điều chỉnh" : snapshot ? "Tiếp tục phiếu nháp" : "Tạo phiếu nhập thủ công"}</h2><button disabled={context.busy} onClick={close}><ArrowLeft className="h-4 w-4" aria-hidden="true" />Về danh sách phiếu</button></div>
    {original && <p className="inventory-warning">Phiếu gốc: {original}. Nháp này phải đi qua xác nhận điều chỉnh, không xác nhận kho riêng.</p>}
    {snapshot && context.branch && <ReceiptFacts receipt={snapshot.receipt} timezone={context.branch.timezone} branchName={context.branch.name} />}
    {notice && <MessageBox tone="success">{notice}</MessageBox>}{action.message && <MessageBox tone="error">{action.message}</MessageBox>}
    {(pendingSave || pendingConfirm) && <p role="status" className="inventory-warning">Chưa rõ kết quả lưu phiếu. Hãy kiểm tra trạng thái trước khi thử lại. Không tạo phiếu mới để tránh nhập trùng.</p>}
    {stale && <p role="alert" className="inventory-warning">Phiếu đã được cập nhật. Nội dung bạn nhập vẫn được giữ. Hãy xem lại phiếu mới nhất trước khi lưu.</p>}
    <div className="grid items-start gap-5 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-8">
        <fieldset disabled={locked || stale}><legend>Nội dung nháp</legend><div className="inventory-form-grid">
          <label>Hình thức thanh toán<select value={form.payment} onChange={event => { const payment = event.target.value; if (payment === "PAID" || payment === "DEBT") change({ ...form, payment }); }}><option value="PAID">Đã trả ngay</option><option value="DEBT">Ghi nợ nhà cung cấp</option></select></label>
          {form.payment === "PAID" && <label>Quỹ thanh toán<select value={form.fund} onChange={event => change({ ...form, fund: event.target.value })}><option value="">Chọn quỹ khi có tiền phải trả</option><option value="CASH">Tiền mặt</option><option value="BANK">Ngân hàng</option></select></label>}
        </div><SupplierChoice value={form.supplier} change={supplier => change({ ...form, supplier })} disabled={locked || stale} legend="Nhà cung cấp của phiếu (bắt buộc khi ghi nợ)" />{form.payment === "DEBT" && <p className="m-0 text-xs text-amber-800">Ghi nợ bắt buộc có nhà cung cấp cùng gian hàng; không tạo khoản chi tiền.</p>}</fieldset>
        {!snapshot && !original && !form.lines.length && !form.image && scope.session?.claims.role === "STOREKEEPER" &&
          <ReceiptOcr disabled={locked || stale || !context.online} apply={(image, lines) => change({ ...form, image, lines })} />}
        <ReceiptIngredientLookup disabled={locked || stale} add={ingredient => { try { change({ ...form, lines: [...form.lines, selectedLine(ingredient)] }); } catch (error) { action.setMessage(error instanceof Error ? error.message : "Không chọn được nguyên liệu."); } }} />
        {!form.lines.length && <p role="status" className="rounded-xl border border-dashed border-slate-200 bg-white py-6 text-center text-sm text-slate-500">Chưa có dòng nguyên liệu. Có thể lưu nháp rỗng; cần thêm dòng trước khi kiểm tra phiếu.</p>}
        {form.lines.map(line => <ReceiptLineEditor key={line.key} line={line} disabled={locked || stale} change={next => change({ ...form, lines: form.lines.map(row => row.key === line.key ? next : row) })} remove={() => change({ ...form, lines: form.lines.filter(row => row.key !== line.key) })} />)}
        <ReceiptImageUpload path={form.image} disabled={locked || stale} change={image => change({ ...form, image })} />
      </div>
      <aside className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-20 lg:col-span-4">
        <h3 className="!m-0 text-base font-bold text-slate-900">Tóm tắt phiếu nhập</h3>
        <dl className="space-y-2 border-y border-slate-100 py-3 text-sm">
          <div className="flex justify-between gap-2"><dt className="text-slate-500">Số dòng nguyên liệu</dt><dd className="!m-0 font-semibold text-slate-900">{form.lines.length}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-slate-500">Thanh toán</dt><dd className="!m-0 font-semibold text-slate-900">{form.payment === "PAID" ? (form.fund === "CASH" ? "Tiền mặt" : form.fund === "BANK" ? "Ngân hàng" : "Đã trả ngay") : "Ghi nợ NCC"}</dd></div>
          <div className="flex justify-between gap-2 pt-1 text-base"><dt className="font-semibold text-slate-700">Tổng dự kiến</dt><dd className="!m-0 font-bold tabular-nums text-blue-700">{formatVnd(estimatedTotal)}</dd></div>
        </dl>
        <p className="inventory-meta !m-0 text-xs">Lượng quy đổi và thành tiền khi nhập là dự kiến, không phải giá vốn hay tiền đã ghi sổ. Khi xác nhận, hệ thống lưu lại đơn giá và lượng quy đổi tại thời điểm nhập. Nháp không làm thay đổi tồn.</p>
        <div className="flex flex-col gap-2">
          <button className="primary w-full" disabled={context.busy || !context.online || stale || !!pendingConfirm || !!pendingAdjustment || !form.lines.length} onClick={() => void action.run(prepareReview)}>Lưu và kiểm tra phiếu</button>
          {!form.lines.length && (
            <p className="m-0 text-xs text-amber-700">Cần thêm ít nhất 1 dòng nguyên liệu trước khi kiểm tra phiếu.</p>
          )}
          <button className="w-full" disabled={context.busy || !context.online || stale || !!pendingConfirm || !!pendingAdjustment} onClick={() => void action.run(signal => persist(signal).then(() => undefined))}>{action.busy ? "Đang lưu…" : pendingSave ? "Thử lưu lại bản nháp" : "Lưu nháp"}</button>
          {snapshot && <button className="w-full" disabled={context.busy} onClick={() => void action.run(async signal => {
            const server = await getReceipt(snapshot.receipt.receiptId, signal);
            if (server.receipt.status === "CONFIRMED") { clearAttempt(confirmSlot); clearAttempt(saveSlot); if (original && server.receipt.replacesReceiptId === original) clearAttempt(adjustmentSlot); confirmed(server.receipt, "Phiếu đã được xác nhận."); }
            else setComparison(server);
          })}>Xem phiếu mới nhất để so sánh</button>}
        </div>
        {pendingConfirm && !review && <button className="primary w-full" disabled={context.busy || !context.online} onClick={() => void action.run(confirm)}>Thử lại cùng mã và nội dung xác nhận</button>}
        {pendingAdjustment && !review && snapshot && original && <ReceiptAdjustment original={original} replacement={snapshot.receipt} quote={null} acknowledged={false} priceGrant={null} confirmed={confirmed} />}
        {comparison && <section className="inventory-warning" aria-label="So sánh với phiếu mới nhất"><h3>Phiếu đã lưu · Lần cập nhật {comparison.receipt.version}</h3><p>{comparison.receipt.paymentMode} · Nhà cung cấp {comparison.receipt.supplierId ?? "không chọn"}</p><ul>{comparison.receipt.lines.map(line => <li key={line.lineId}>{line.rawName}: {line.quantity} {line.purchaseUnit} × {line.unitPrice} đ</li>)}</ul><p>Bản đang nhập chưa bị thay thế. Chỉ chọn dùng phiếu mới nhất sau khi đã đối chiếu.</p><button disabled={context.busy || !!pendingConfirm || !!pendingAdjustment} onClick={() => { clearAttempt(saveSlot); setSnapshot(comparison); setForm(formFromReceipt(comparison.receipt)); setComparison(null); setStale(false); setReview(null); setGrant(null); setAck(false); }}>Tôi đã so sánh, dùng phiếu mới nhất</button></section>}
        {review && snapshot && <section aria-label="Đối soát phiếu trước khi ghi kho" className="space-y-3 border-t border-slate-200 pt-3"><ReceiptWarnings names={new Map(snapshot.receipt.lines.map(row => [row.ingredientId, row.rawName]))} quote={review} acknowledged={ack} change={setAck} disabled={context.busy || !!pendingConfirm || !!pendingAdjustment} />
          {drawers.length > 0 && <label>Két chi tiền mặt
            <select required value={shiftId} disabled={locked || !context.online} onChange={event => setShiftId(event.target.value)}>
              <option value="">Chọn quầy và mã ca</option>
              {drawers.map(row => <option key={row.shiftId} value={row.shiftId}>{row.label} · Ca {shortCode(row.shiftId)}</option>)}
            </select>
          </label>}
          {approvalRequired(review) && <>{context.branch && <ApprovalStatus grant={grant} timezone={context.branch.timezone} />}<button className="w-full" disabled={context.busy || !context.online || !!pendingConfirm || !!pendingAdjustment} onClick={() => setApprovalOpen(true)}>Xin phê duyệt giá nhập</button></>}
          {original ? <ReceiptAdjustment original={original} replacement={snapshot.receipt} quote={review} acknowledged={ack} priceGrant={grant} confirmed={confirmed} /> : <button className="primary w-full" disabled={context.busy || !context.online || !!pendingSave || (!pendingConfirm && ((drawers.length > 0 && !shiftId) || (review.warnings.length > 0 && !ack)))} onClick={() => void action.run(confirm)}>{action.busy ? "Đang xác nhận…" : pendingConfirm ? "Thử lại cùng mã và nội dung xác nhận" : "Xác nhận nhập kho"}</button>}
        </section>}
      </aside>
    </div>
    {approvalOpen && review && snapshot && <ReceiptApprovalDialog target={{ id: snapshot.receipt.receiptId, fingerprint: review.fingerprint, action: "RECEIPT_PRICE_VARIANCE" }} close={() => setApprovalOpen(false)} approved={setGrant} />}
  </section>;
}
