import { MessageBox } from "@/shared/ui/MessageBox";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { EqualBills } from "./EqualBills";
import { formatVnd } from "@/shared/lib/format";
import { paymentQrImage } from "@/shared/lib/payment-qr";
import { errorMessage } from "@/shared/api/client";
import { getSessionEpoch, getSessionSignal, registerSessionCleanup } from "@/shared/auth/session";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { checkoutBranch, type CheckoutBranch, activeQr, reviewCredit, printReceipt, qrStatus, type Command, type QrSession, type Ticket } from "../api/tickets";

const methods = { CASH: "Tiền mặt", CARD: "Thẻ POS", OTHER: "Ví điện tử", VIETQR: "VietQR" };
const attempted = new Set<string>();
registerSessionCleanup(() => attempted.clear());
type Props = { tableName?: string; substitute: boolean; order: Ticket; disabled: boolean; submit: (command: Command) => void; refresh: () => void };

export function Checkout(props: Props) {
  if (!props.order.tableId) return <PaymentForm {...props} />;
  return <EqualBills {...props}>
    {(billNumber, due, last) => <PaymentForm {...props} key={billNumber ?? 0}
      billNumber={billNumber} billDue={due} last={last} />}
  </EqualBills>;
}

function PaymentForm({ tableName, substitute, order, disabled, submit, refresh, billNumber, billDue, last }: Props & {
  billNumber?: number; billDue?: number; last?: boolean;
}) {
  const [method, choose] = useState<keyof typeof methods>("CASH");
  const [amount, enter] = useState(String(billDue ?? order.balanceDue));
  const [cash, tender] = useState("");
  const [problem, warn] = useState("");
  const [confirm, review] = useState<Command>();
  const branch = useQuery({
    queryKey: ["checkout-branch", getSessionEpoch(), order.tenantId, order.branchId],
    enabled: !substitute, retry: false, gcTime: 0, staleTime: 0,
    queryFn: ({ signal }) => checkoutBranch(order, signal),
  });
  const ready = !branch.isError && !branch.isFetching && branch.data?.vietQrReady === true;
  const qr = activeQr(order.orderId);
  const [reason, explain] = useState("");
  const [bankReview, switchReview] = useState(false);
  const value = Number(amount);
  const due = billDue ?? order.balanceDue;
  const valid = /^[1-9]\d{0,13}$/.test(amount) && value <= due;
  const change = Number(cash) - value;
  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || confirm) return;
    const transactionReference = String(new FormData(event.currentTarget).get("reference") ?? "").trim();
    if (substitute && !reason.trim()) return warn("Nhập lý do thu thay.");
    if (!valid || (method === "CASH" && change < 0)) return warn("Kiểm tra số tiền và số dư còn lại.");
    if (method !== "CASH" && !transactionReference) return warn("Nhập mã giao dịch.");
    warn("");
    review({ kind: "pay", orderId: order.orderId, tableId: order.tableId, shiftId: order.shiftId,
      version: order.version, key: crypto.randomUUID(),
      body: { billNumber, substituteReason: substitute ? reason.trim() : undefined, paymentMethod: method, amount: value, transactionReference: transactionReference || undefined } });
  }
  return <section className="cp4-panel">
    <h3>Thanh toán · {formatVnd(order.finalPayable)}</h3>
    {order.payments.map(p => <p key={p.paymentId}>{methods[p.paymentMethod]} · {formatVnd(p.amount)} · {p.status === "COMPLETED" ? "Đã ghi nhận" : p.status === "PENDING" ? "Đang chờ" : "Thất bại"} {p.transactionReference}</p>)}
    <p>Đã thu {formatVnd(order.paidTotal)} · <strong>Còn lại {formatVnd(order.balanceDue)}</strong></p>
    {billNumber && <p>Đang thu bill {billNumber} · Còn {formatVnd(due)}</p>}
    {order.status === "PAID" && due === 0 ? substitute ? <p>Đã thanh toán đủ</p> : <Receipt tableName={tableName} branch={branch.data} order={order} disabled={disabled || branch.isFetching} /> :
      !["DRAFT","PENDING"].includes(order.status) || !due ? <p>Đơn không thể thu thêm.</p> :
      substitute && bankReview ? <ReviewCredit order={order} refresh={refresh} disabled={disabled} back={() => switchReview(false)} /> :
      qr ? <BankSession qr={qr} disabled={disabled} refresh={refresh} /> : <>
        <div className="cp4-actions">
          {substitute && <button disabled={disabled || !!confirm} onClick={() => switchReview(true)}>Đối soát VietQR</button>}
          {(["CASH","CARD","OTHER","VIETQR"] as const).filter(m => (!substitute && last !== false) || m !== "VIETQR").map(m => <button key={m} disabled={disabled || !!confirm || (m === "VIETQR" && !ready)} aria-pressed={m === method}
            className={m === method ? "primary" : ""} onClick={() => { choose(m); warn(""); tender(""); }}>{methods[m]}</button>)}
        </div>
        {!substitute && last !== false && !ready && <div role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
          {branch.isFetching ? "Đang kiểm tra VietQR…" : !branch.isError && branch.data?.vietQrReady === false
            ? "Chi nhánh chưa bật hoặc chưa xác minh VietQR. Vui lòng liên hệ chủ quán hoặc chọn cách thanh toán khác."
            : "Chưa kiểm tra được VietQR. Bạn vẫn có thể chọn cách thanh toán khác."}
          {!branch.isFetching && <button type="button" disabled={disabled} onClick={() => void branch.refetch()}>Kiểm tra lại VietQR</button>}
        </div>}
        {method === "VIETQR" ? <button disabled={disabled || !ready} onClick={() => submit({ kind: "vietqr", orderId: order.orderId, tableId: order.tableId,
          shiftId: order.shiftId, version: order.version, key: crypto.randomUUID(), amount: due })}>Tạo mã cho {formatVnd(due)}</button> :
          <form onSubmit={prepare}>
            <fieldset disabled={disabled || !!confirm}>
              {substitute && <label>Lý do thu thay<input required maxLength={255} value={reason} onChange={e => explain(e.target.value)} /></label>}
              <label>Số tiền thu (₫)<input required inputMode="numeric" pattern="[1-9][0-9]{0,13}" maxLength={14} value={amount} onChange={e => enter(e.target.value)} /></label>
              {method === "CASH" ? <>
                <label>Khách đưa (₫)<input required inputMode="numeric" pattern="[1-9][0-9]{0,13}" maxLength={14} value={cash} onChange={e => tender(e.target.value)} /></label>
                {valid && cash && <p>{change >= 0 ? "Tiền thối " + formatVnd(change) : "Tiền khách đưa chưa đủ cho khoản này."}</p>}
              </> : <label>Mã giao dịch<input key={method} required name="reference" maxLength={128} autoComplete="off" /></label>}
              {problem && <MessageBox tone="error">{problem}</MessageBox>}
              <button disabled={!valid || (method === "CASH" && !(change >= 0))}>Kiểm tra khoản thu</button>
            </fieldset>
          </form>}
        {confirm?.kind === "pay" && <div className="cp4-actions">
          <p>{billNumber && `Bill ${billNumber} · `}{confirm.body.substituteReason} {methods[method]} · {formatVnd(confirm.body.amount)} {confirm.body.transactionReference} · Còn lại sau thu {formatVnd(due - confirm.body.amount)}</p>
          <button className="primary" disabled={disabled} onClick={() => { review(undefined); submit(confirm); }}>Xác nhận thu</button>
          <button disabled={disabled} onClick={() => review(undefined)}>Sửa khoản thu</button>
        </div>}
      </>}
  </section>;
}

function BankSession({ qr, disabled, refresh }: { qr: QrSession; disabled: boolean; refresh: () => void }) {
  const [url, image] = useState("");
  const [problem, warn] = useState("");
  const [busy, setBusy] = useState(false);
  const latest = useQuery({ queryKey: ["vietqr", getSessionEpoch(), qr.orderId, qr.reference], retry: false, staleTime: 0,
    queryFn: ({ signal }) => qrStatus(qr, signal), refetchInterval: q => q.state.data?.status === "PENDING" ? 4000 : false });
  const code = latest.data?.status === "PENDING" ? latest.data.qrCode : undefined;
  useEffect(() => {
    let current = true;
    image("");
    if (code) void paymentQrImage(code, 288).then(value => { if (current) image(value); }).catch(() => { if (current) warn("Không thể hiển thị mã."); });
    return () => { current = false; };
  }, [code]);
  useEffect(() => { if (latest.data?.status === "PAID") refresh(); }, [latest.data?.status, refresh]);
  async function cancel() {
    if (disabled || busy || !navigator.onLine) return;
    setBusy(true); warn("");
    try { await qrStatus(qr, getSessionSignal(), true); await latest.refetch(); refresh(); }
    catch (error) { warn(errorMessage(error)); }
    finally { setBusy(false); }
  }
  const state = latest.data?.status;
  return <div>
    <p>VietQR · {formatVnd(qr.amount)} · {qr.reference}</p>
    {latest.isError ? <ReadError error={latest.error} retry={() => void latest.refetch()} /> : state && <>
      <p role="status">{{ PENDING: "Đang chờ báo có", PAID: "Đang đối chiếu lại đơn", CANCELED: "Mã đã hủy", EXPIRED: "Mã đã hết hạn", REVIEW: "Giao dịch cần quản lý đối soát" }[state]}</p>
      {code && url && !disabled && Date.parse(qr.expiresAt) > Date.now() && <img src={url} referrerPolicy="no-referrer" alt="Mã VietQR cho số dư còn lại" />}
      {state !== "REVIEW" && state !== "PAID" && <button disabled={disabled || busy} onClick={() => void cancel()}>{state === "PENDING" ? "Hủy mã VietQR" : "Chọn lại phương thức"}</button>}
    </>}
    {state === "PENDING" && <button disabled={busy || latest.isFetching} onClick={() => void latest.refetch()}>Kiểm tra báo có</button>}
    {problem && <MessageBox tone="error">{problem}</MessageBox>}
  </div>;
}

function Receipt({ order, disabled, tableName, branch }: { order: Ticket; disabled: boolean; tableName?: string; branch?: CheckoutBranch }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof printReceipt>>>();
  const [problem, warn] = useState("");
  const lock = useRef(false);
  async function print() {
    if (disabled || lock.current) return;
    const signal = getSessionSignal();
    lock.current = true; setBusy(true); warn("");
    const reprint = attempted.has(order.orderId);
    attempted.add(order.orderId);
    try { const data = await printReceipt(order, reprint, signal, tableName, branch); if (!signal.aborted) setResult(data); }
    catch (error) { if (!signal.aborted) warn(errorMessage(error)); }
    finally { lock.current = false; setBusy(false); }
  }
  return <>
    <p role="status">Đã thanh toán đủ</p>
    <button disabled={disabled || busy} onClick={() => void print()}>{attempted.has(order.orderId) ? "In lại biên nhận" : "In biên nhận"}</button>
    {problem && <p role="alert">Chưa xác nhận in. {problem} Không thu lại tiền.</p>}
    {result && <><p>{result.printJobId ? "Đã gửi lệnh in." : "Chưa xác nhận gửi máy in. Kiểm tra thiết bị."}</p>
      <pre className="whitespace-pre-wrap">{result.printContent}</pre></>}
  </>;
}

function ReviewCredit({ order, refresh, disabled, back }: Pick<Props, "order" | "refresh" | "disabled"> & { back: () => void }) {
  const [reference, setReference] = useState("");
  const [reason, explain] = useState("");
  const [credit, setCredit] = useState<Awaited<ReturnType<typeof reviewCredit>>>();
  const [problem, warn] = useState("");
  const [busy, working] = useState(false);
  async function check() {
    if (busy || disabled || !navigator.onLine) return;
    working(true); warn("");
    try {
      const result = await reviewCredit(order, reference.trim(), getSessionSignal(), credit ? reason : undefined, credit?.transactionId);
      if (credit) {
        setCredit(undefined); refresh();
        warn("Đã gửi đối soát. Kiểm tra trạng thái đơn trước khi thu tiếp.");
      } else setCredit(result);
    } catch (error) { warn(errorMessage(error)); setCredit(undefined); refresh(); }
    finally { working(false); }
  }
  return <fieldset disabled={disabled || busy}>
    <label>Mã tham chiếu VietQR<input value={reference} onChange={e => { setReference(e.target.value); setCredit(undefined); }} /></label>
    {credit && <><p>{credit.transactionId} · {formatVnd(credit.amount)}</p>
      <label>Lý do đối soát<input required maxLength={255} value={reason} onChange={e => explain(e.target.value)} /></label></>}
    {problem && <MessageBox tone="error">{problem}</MessageBox>}
    <button disabled={!reference.trim() || (!!credit && !reason.trim())} onClick={() => void check()}>{credit ? "Xác nhận đối soát" : "Tra cứu báo có"}</button>
    <button onClick={back}>Quay lại</button>
  </fieldset>;
}
