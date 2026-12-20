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
        setNotice("Đã ghi giảm công nợ. Xem trạng thái phiếu chi bên dưới.");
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
      <p>Dư nợ hiện tại <strong>{formatVnd(balance)}</strong></p>
      {pending && <p role="alert">Cần đối chiếu lần gửi trước. Xác nhận lại dùng cùng mã thanh toán để tránh ghi trùng.</p>}
      {(balance > 0 || pending) && <>
        <fieldset className="inventory-controls" disabled={busy || !!pending || review}>
          <label>Số tiền trả (đồng)<input inputMode="numeric" value={amount} onChange={e => setAmount(e.target.value)} /></label>
          <button onClick={() => setAmount(String(balance))}>Trả toàn bộ</button>
          <label>Quỹ chi<select value={fund} onChange={e => { setFund(e.target.value); setShift(""); }}>
            <option value="">Chọn quỹ</option><option value="BANK">Ngân hàng</option><option value="CASH">Tiền mặt</option>
          </select></label>
          {fund === "CASH" && (drawers.isError ? <button onClick={() => void drawers.refetch()}>Tải lại ngăn kéo</button>
            : drawers.isPending ? <p>Đang kiểm tra ngăn kéo…</p> : drawers.data.length > 0 &&
            <label>Ngăn kéo đang mở<select value={shift} onChange={e => setShift(e.target.value)}>
              <option value="">Chọn ngăn kéo</option>{drawers.data.map(row => <option key={row.shiftId} value={row.shiftId}>{row.label}</option>)}
            </select></label>)}
        </fieldset>
        {amount && !valid && !pending && <p role="alert">Nhập số nguyên dương không vượt dư nợ.</p>}
        {review || pending ? <div className="cp4-actions">
          <p>Trả {formatVnd(Number(amount))} cho <SupplierName id={id} /> tại {context.branch?.name} từ quỹ {fund === "BANK" ? "ngân hàng" : "tiền mặt"} {drawers.data?.find(row => row.shiftId === shift)?.label}</p>
          {!pending && <button disabled={busy} onClick={() => setReview(false)}>Quay lại</button>}
          <button className="primary" disabled={busy || !context.online || (!pending && !ready)} onClick={submit}>Xác nhận thanh toán</button>
        </div> : <button disabled={busy || !context.online || !ready} onClick={() => setReview(true)}>Kiểm tra thanh toán</button>}
      </>}
      <h3>Lịch sử thanh toán (tối đa 50 lần gần nhất)</h3>
      {!history.data.length && <p>Chưa ghi nhận khoản trả nào.</p>}
      <ul>{history.data.map(row => <li key={row.paymentId}>{branchDate(row.createdAt, context.branch?.timezone ?? "Asia/Ho_Chi_Minh")} · {formatVnd(row.amount)} · {row.fund === "BANK" ? "Ngân hàng" : "Tiền mặt"} · {row.status === "DELIVERED" ? "Đã ghi Sổ quỹ" : row.status === "DEAD" ? "Cần quản lý kiểm tra đồng bộ, không trả lại" : "Chờ đồng bộ phiếu chi"}</li>)}</ul>
    </>}
  </>;
}
