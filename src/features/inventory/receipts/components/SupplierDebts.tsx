import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { formatVnd } from "@/shared/lib/format";
import { useInventoryScope } from "../../api/use-inventory";
import { MissingBranch, useInventoryAction, useInventoryContext } from "../../components/InventoryContext";
import { SupplierChoice } from "../../components/InventoryControls";
import { SupplierName } from "../../components/SupplierName";
import { branchDate } from "../../lib/inventory-format";
import { paySupplier, receiptDrawers, supplierPayments } from "../api/receipt-api";
import { useReceiptDebt } from "../api/use-receipts";
import { attemptSlot, beginAttempt, clearAttempt, getAttempt } from "../lib/receipt-attempts";
import { definitiveRejection } from "../lib/receipt-input";

export function SupplierDebts() {
  const [id, select] = useState("");
  const context = useInventoryContext();
  const scope = useInventoryScope();
  if (!context.ready || !context.branch) return <MissingBranch />;
  if (!["OWNER", "STOREKEEPER"].includes(scope.session?.claims.role ?? "")) return null;
  return <section className="receipt-workspace">
    <h2>Công nợ nhà cung cấp · {context.branch.name}</h2>
    <SupplierChoice value={id} change={select} disabled={context.busy} legend="Nhà cung cấp cần đối chiếu" />
    {id && <PaymentForm key={id + scope.branchId} id={id} />}
  </section>;
}

function PaymentForm({ id }: { id: string }) {
  const scope = useInventoryScope();
  const context = useInventoryContext();
  const action = useInventoryAction();
  const cache = useQueryClient();
  const debt = useReceiptDebt(id);
  const slot = attemptSlot("payment", id);
  const prior = getAttempt(slot);
  const pending = prior?.kind === "payment" ? prior.body : undefined;
  const [amount, setAmount] = useState(pending ? String(pending.amount) : "");
  const [fund, setFund] = useState(pending?.fund ?? "");
  const [shift, setShift] = useState(pending?.shiftId ?? "");
  const [review, setReview] = useState(false);
  const [notice, setNotice] = useState("");
  const history = useQuery({ queryKey: [...scope.key, "supplier-payments", id], retry: false,
    queryFn: ({ signal }) => supplierPayments(id, signal) });
  const drawers = useQuery({ queryKey: [...scope.key, "payment-drawers"], enabled: fund === "CASH", retry: false,
    queryFn: ({ signal }) => receiptDrawers(signal) });
  const balance = debt.data?.payableBalance ?? 0;
  const valid = /^[1-9][0-9]{0,13}$/.test(amount) && Number(amount) <= balance;
  const ready = valid && (fund === "BANK" || (fund === "CASH" && drawers.isSuccess &&
    (!drawers.data.length || drawers.data.some(row => row.shiftId === shift))));
  const refresh = () => cache.invalidateQueries({ queryKey: scope.key });
  function submit() {
    if (!pending && (!review || !ready)) return;
    void action.run(async signal => {
      const body = pending ?? { requestId: crypto.randomUUID(), amount: Number(amount), fund, shiftId: shift || undefined };
      beginAttempt(slot, { kind: "payment", target: id, body });
      setNotice("");
      try {
        await paySupplier(id, body, signal);
        clearAttempt(slot);
        setAmount(""); setFund(""); setShift(""); setReview(false);
        setNotice("Đã ghi nhận thanh toán. Xem trạng thái phiếu chi bên dưới.");
      } catch (error) {
        if (definitiveRejection(error)) { clearAttempt(slot); setReview(false); }
        throw error;
      } finally { await refresh(); }
    });
  }
  const busy = context.busy || history.isFetching || debt.isFetching;
  return <>
    <h3><SupplierName id={id} /></h3>
    <button disabled={busy} onClick={() => void refresh()}>Tải lại công nợ</button>
    {notice && <p role="status">{notice}</p>}
    {action.message && <p role="alert">{action.message}</p>}
    {debt.isError || history.isError ? <p role="alert">Chưa thể đối chiếu công nợ. Hãy tải lại trước khi thanh toán.</p>
      : debt.isPending || history.isPending ? <p role="status">Đang tải công nợ…</p> : <>
      <p>Số tiền còn nợ <strong>{formatVnd(balance)}</strong></p>
      {pending && <p role="alert">Chưa rõ kết quả lần trả trước. Hãy kiểm tra thanh toán. Nếu cần thử lại, dùng yêu cầu cũ để tránh trả trùng.</p>}
      {(balance > 0 || pending) && <>
        <fieldset className="inventory-controls" disabled={busy || !!pending || review}>
          <label>Số tiền trả (đồng)<input inputMode="numeric" value={amount} onChange={e => setAmount(e.target.value)} /></label>
          <button onClick={() => setAmount(String(balance))}>Trả toàn bộ</button>
          <label>Nguồn tiền thanh toán<select value={fund} onChange={e => { setFund(e.target.value); setShift(""); }}>
            <option value="">Chọn quỹ</option><option value="BANK">Ngân hàng</option><option value="CASH">Tiền mặt</option>
          </select></label>
          {fund === "CASH" && (drawers.isError ? <button onClick={() => void drawers.refetch()}>Cập nhật danh sách két tiền</button>
            : drawers.isPending ? <p>Đang kiểm tra két tiền…</p> : drawers.data.length > 0 &&
            <label>Két tiền đang sử dụng<select value={shift} onChange={e => setShift(e.target.value)}>
              <option value="">Chọn két tiền</option>{drawers.data.map(row => <option key={row.shiftId} value={row.shiftId}>{row.label}</option>)}
            </select></label>)}
        </fieldset>
        {amount && !valid && !pending && <p role="alert">Nhập số tiền tròn đồng, lớn hơn 0 và không vượt quá số tiền còn nợ.</p>}
        {review || pending ? <div className="cp4-actions">
          <p>Trả {formatVnd(Number(amount))} cho <SupplierName id={id} /> tại {context.branch?.name} từ quỹ {fund === "BANK" ? "ngân hàng" : "tiền mặt"} {drawers.data?.find(row => row.shiftId === shift)?.label}</p>
          {!pending && <button disabled={busy} onClick={() => setReview(false)}>Quay lại</button>}
          <button className="primary" disabled={busy || !context.online || (!pending && !ready)} onClick={submit}>Xác nhận thanh toán</button>
        </div> : <button disabled={busy || !context.online || !ready} onClick={() => setReview(true)}>Kiểm tra thanh toán</button>}
      </>}
      <h3>Lịch sử thanh toán (tối đa 50 lần gần nhất)</h3>
      {!history.data.length && <p>Chưa ghi nhận khoản trả nào.</p>}
      <ul>{history.data.map(row => <li key={row.paymentId}>{branchDate(row.createdAt, context.branch?.timezone ?? "Asia/Ho_Chi_Minh")} · {formatVnd(row.amount)} · {row.fund === "BANK" ? "Ngân hàng" : "Tiền mặt"} · {row.status === "DELIVERED" ? "Đã cập nhật sổ quỹ" : row.status === "DEAD" ? "Đã ghi nhận thanh toán nhưng chưa cập nhật được sổ quỹ. Không thanh toán lại. Hãy báo quản lý." : "Đã thanh toán, đang cập nhật sổ quỹ"}</li>)}</ul>
    </>}
  </>;
}
