import { MessageBox } from "@/shared/ui/MessageBox";
import { shortCode } from "@/shared/auth/useStaffNames";
import { OrderList } from "@/features/orders/OrderList";
import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import {
  canRefund, completedPayments, pendingRefunds, refundMethod, refundOrderId, submitRefund,
  useRefundOrder, useRefundPosting, type RefundCommand,
} from "@/features/pos/api/refund";
import { ApiError, errorMessage } from "@/shared/api/client";
import { getSessionEpoch, getSessionSignal } from "@/shared/auth/session";
import { useSession } from "@/shared/auth/useSession";
import { formatVnd } from "@/shared/lib/format";
import { Button } from "@/shared/ui/Button";
import { Dialog } from "@/shared/ui/Dialog";
import { Input } from "@/shared/ui/Input";
import { ReadError } from "@/shared/ui/ReadFeedback";

const labels = {
  DRAFT: "Đơn nháp", PENDING: "Đang xử lý", PAID: "Đã thanh toán",
  PARTIALLY_REFUNDED: "Đã hoàn một phần", REFUNDED: "Đã hoàn tiền", CANCELLED: "Đã hủy",
};
const methods: Record<string, string> = { CASH: "Tiền mặt", VIETQR: "VietQR", CARD: "Thẻ", OTHER: "Khác" };
const date = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short",
});
const touch = "min-h-12 text-base";

export function PosRefundPage({ admin = false, initialOrderId }: { admin?: boolean; initialOrderId?: string }) {
  const claims = useSession()?.claims;
  if (claims?.profile !== "tenant" || !claims.branchId || !canRefund(claims.role))
    return <p role="alert" className="p-4">Cần quyền chủ cửa hàng hoặc quản lý tại chi nhánh để hoàn tiền.</p>;
  return <RefundWorkspace admin={admin} initialOrderId={initialOrderId} key={getSessionEpoch() + ":" + (initialOrderId ?? "")} />;
}

function RefundWorkspace({ admin, initialOrderId }: { admin: boolean; initialOrderId?: string }) {
  const [prefix, setPrefix] = useState("");
  const [browse, setBrowse] = useState(admin && !initialOrderId);
  const [code, setCode] = useState(initialOrderId ? shortCode(initialOrderId) : "");
  const [selected, select] = useState(initialOrderId ?? "");
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const [confirming, confirm] = useState(false);
  const [chosen, choose] = useState<string[]>([]);
  const [pin, setPin] = useState("");
  const role = useSession()?.claims?.role;
  const [busy, setBusy] = useState(false);
  const [problem, warn] = useState("");
  const [receipt, setReceipt] = useState("");
  const lock = useRef(false);
  const query = useRefundOrder(selected);
  const posting = useRefundPosting(selected, receipt);
  const singleOrder = admin && initialOrderId && role === "OWNER";
  const order = query.data;
  const retry = pendingRefunds.get(selected);
  const method = order && refundMethod(order);
  const overdue = order?.refundApprovalRequired === true;
  const eligible = (!overdue || role === "MANAGER") && !!method && !query.isFetching && !query.isError;
  const lines = order?.totals?.groups.flatMap(group => group.lines) ?? [];
  const refunded = order?.refundedItemIds ?? [];
  const remaining = (order?.paidTotal ?? 0) - lines.reduce((sum, line) =>
    sum + (refunded.includes(line.orderItemId) ? line.gross : 0), 0);
  const ids = retry?.orderItemIds ?? chosen;
  const amount = ids.length ? lines.reduce((sum, line) =>
    sum + (ids.includes(line.orderItemId) ? line.gross : 0), 0) : remaining;
  const payments = order ? completedPayments(order) : [];
  const cash = payments.reduce((sum, p) => sum + (p.paymentMethod === "CASH" ? p.amount : 0), 0);
  const cashLeft = Math.max(0, cash - ((order?.paidTotal ?? 0) - remaining));
  const cashRefund = Math.min(amount, cashLeft);
  const bankRefund = amount - cashRefund;
  const qr = retry ? !!retry.manualQrRefundReference : bankRefund > 0;
  const mixed = qr && cashRefund > 0;
  const canSubmit = eligible && (!overdue || /^[0-9]{4}$/.test(pin)) && amount > 0 && amount <= remaining && !!reason.trim() && (!qr || !!reference.trim());

  function find(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const result = refundOrderId.safeParse(code.trim().toLowerCase());
    if (!result.success) {
      const search = code.trim().replace(/^#/, "");
      if (!/^[a-zA-Z0-9_-]{1,36}$/.test(search)) { warn("Kiểm tra lại mã đơn hoặc số mang đi."); return; }
      setPrefix(search); setBrowse(true); select(""); warn(""); return;
    }
    openOrder(result.data);
  }

  function openOrder(id: string) {
    if (lock.current) return;
    setBrowse(false); setCode(shortCode(id));
    setPin(""); choose([]); warn(""); setReceipt(""); setReason(""); setReference("");
    if (selected === id) void query.refetch();
    else select(id);
  }

  async function submit(command: RefundCommand) {
    if (lock.current) return;
    if (!navigator.onLine) { warn("Mất kết nối. Kiểm tra mạng rồi gửi lại."); return; }
    lock.current = true;
    setBusy(true); setPin(""); warn("");
    pendingRefunds.set(command.orderId, command);
    const signal = getSessionSignal();
    try {
      const id = await submitRefund(command, signal, overdue && !retry ? pin : undefined);
      if (signal.aborted) return;
      pendingRefunds.delete(command.orderId);
      setReceipt(id); choose([]); confirm(false); setReason(""); setReference("");
      await query.refetch();
    } catch (error) {
      if (signal.aborted) return;
      const approval = error instanceof ApiError && (error.code ?? error.fieldErrors?.errorCode?.[0]);
      warn(approval === "REFUND_PIN_LOCKED" ? "PIN phê duyệt đã bị khóa trong 5 phút."
        : approval === "REFUND_PIN_DENIED" ? "PIN chủ cửa hàng không hợp lệ."
        : approval === "REFUND_OWNER_REQUIRED" ? "Đã quá hạn hoàn. Cần chủ cửa hàng phê duyệt trên POS của quản lý."
        : errorMessage(error));
      if (approval === "REFUND_PIN_LOCKED" || (error instanceof ApiError && [400, 403, 404, 409, 412, 422, 428].includes(error.status)
          && approval !== "IDEMPOTENCY_IN_PROGRESS")) {
        pendingRefunds.delete(command.orderId);
        choose([]); confirm(false);
        await query.refetch();
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return <section className="mx-auto h-full max-w-2xl overflow-auto p-4 text-base">
    {!admin && <Link to="/pos/tables" className="inline-flex min-h-12 items-center underline">Quay lại sơ đồ bàn</Link>}
    <h2 className="mb-4 text-xl font-semibold">{admin ? "Đơn hàng và hoàn tiền" : "Hoàn tiền POS"}</h2>
    {!singleOrder && <Button disabled={busy} variant="secondary" onClick={() => { setPrefix(""); setBrowse(!browse); select(""); warn(""); }}>{browse ? "Ẩn danh sách" : "Tra cứu đơn tại chi nhánh"}</Button>}
    {browse ? <OrderList initialSearch={prefix} action={row => <Button disabled={busy} onClick={() => openOrder(row.orderId)}>Xem đơn</Button>} /> : <>
    {!singleOrder && <form className="grid gap-2" onSubmit={find}>
      <Input id="pos-refund-order" label="Mã đơn" value={code} onChange={e => { setCode(e.target.value); select(""); warn(""); }} required
        maxLength={37} spellCheck={false} className={touch} disabled={busy} />
      <Button type="submit" className={touch} disabled={busy || query.isFetching}>Tìm đơn</Button>
    </form>}
    {query.isFetching && <p role="status">Đang tải đơn…</p>}
    {!selected && <p className="mt-4">Nhập mã đơn, đầu mã hoặc số mang đi, rồi chọn đúng đơn cần xem.</p>}</>}
    {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
    {order && !query.isError && <section className="mt-4 grid gap-2 rounded-md border p-4">
      <h3 className="select-text break-all font-semibold">Đơn {shortCode(order.orderId)}</h3>
      <p>{date.format(new Date(order.createdAt))} · {labels[order.status]}</p>
      <p className="select-text">Đã thu {formatVnd(order.paidTotal)}</p>
      {payments.length > 0 && <ul aria-label="Thanh toán gốc">
        {payments.map((payment, index) => <li key={index}>
          {methods[payment.paymentMethod] ?? "Phương thức khác"} · {formatVnd(payment.amount)}
        </li>)}
      </ul>}
      {overdue && <p role="status">Đã quá hạn hoàn tiền. Chủ cửa hàng cần nhập PIN phê duyệt trên POS
        của quản lý tại chi nhánh này.</p>}
      {order.status === "PAID" && !method &&
        <p>Chỉ hỗ trợ hoàn tiền mặt, một giao dịch VietQR hoặc kết hợp hai phương thức này.</p>}
      {eligible && !retry && lines.length > 0 &&
        <fieldset className="grid gap-2" disabled={busy || confirming}>
          <legend>Chọn món cần hoàn hoặc để trống để hoàn toàn bộ số dư</legend>
          {lines.map(line => {
            const item = order.items?.find(entry => entry.orderItemId === line.orderItemId);
            if (!item || !line.gross) return null;
            const done = refunded.includes(line.orderItemId);
            return <label key={line.orderItemId} className="flex min-h-12 items-center gap-2">
              <input type="checkbox" checked={chosen.includes(line.orderItemId)} disabled={done}
                onChange={e => choose(e.target.checked ? [...chosen, line.orderItemId]
                  : chosen.filter(id => id !== line.orderItemId))} />
              {item.quote.productName || "Món chưa rõ tên"} {item.quote.variantName} × {item.quantity}
              {" · "}{formatVnd(line.gross)}{done && " · Đã hoàn"}
            </label>;
          })}
          <p>Còn có thể hoàn {formatVnd(remaining)}</p>
        </fieldset>}
      {eligible && !retry &&
        <Button type="button" className={touch} disabled={busy} onClick={() => { warn(""); confirm(true); }}>
          {chosen.length ? "Hoàn món đã chọn" : refunded.length && !mixed ? (qr ? "Ghi nhận hoàn số dư VietQR" : "Hoàn số dư tiền mặt")
            : mixed ? "Hoàn tiền mặt và VietQR" : qr ? "Ghi nhận hoàn VietQR" : "Hoàn toàn bộ tiền mặt"}
        </Button>}
    </section>}
    {!confirming && problem && <MessageBox tone="error">{problem}</MessageBox>}
    {!confirming && retry && <div className="mt-4 grid gap-2">
      <p>Đang chờ xác nhận kết quả. Gửi lại cùng yêu cầu để kiểm tra.</p>
      <Button type="button" className={touch} disabled={busy} onClick={() => void submit(retry)}>
        {busy ? "Đang gửi…" : "Gửi lại đúng yêu cầu"}
      </Button>
    </div>}
    {receipt && <div className="mt-4 grid gap-2">
      <div role="status">
        <p>Đã xác nhận hoàn tiền cho đơn hàng.</p>
        <p className="select-text break-all">Mã thao tác {receipt}</p>
        {posting.data === "ACKNOWLEDGED" && <p>Đã ghi khoản chi vào sổ quỹ.</p>}
        {posting.data === "PENDING" && <p>Đang chờ sổ quỹ ghi nhận khoản chi.</p>}
        {posting.data === "ATTENTION" && <p>Khoản chi cần được kiểm tra trên sổ quỹ.</p>}
        {!posting.data && posting.isFetching && <p>Đang kiểm tra ghi sổ…</p>}
      </div>
      {posting.isError ? <ReadError error={posting.error} retry={() => void posting.refetch()} />
        : posting.data && posting.data !== "ACKNOWLEDGED" &&
          <Button type="button" className={touch} disabled={posting.isFetching} onClick={() => void posting.refetch()}>
            Kiểm tra lại sổ quỹ
          </Button>}
    </div>}
    {confirming && order && <Dialog title={mixed ? "Hoàn tiền mặt và VietQR" : qr ? "Ghi nhận hoàn VietQR thủ công" : "Xác nhận hoàn tiền mặt"}
      onClose={() => { setPin(""); confirm(false); }} busy={busy}>
      <p className="mb-2 select-text">{formatVnd(amount)} · {mixed ? "Tiền mặt và VietQR" : qr ? "VietQR" : "Tiền mặt"}</p>
      {mixed && <>
        <p>Trả tiền mặt · {formatVnd(cashRefund)}</p>
        <p>Đã chuyển trả qua VietQR · {formatVnd(bankRefund)}</p>
      </>}
      <form className="grid gap-2" onSubmit={event => {
        event.preventDefault();
        if (retry) { void submit(retry); return; }
        if (!canSubmit) return;
        void submit({
          orderId: order.orderId, version: order.version, key: crypto.randomUUID(), reason: reason.trim(),
          orderItemIds: chosen.length ? chosen : undefined,
          manualQrRefundReference: qr ? reference.trim() : undefined,
        });
      }}>
        <Input id="pos-refund-reason" label="Lý do hoàn tiền" value={reason} onChange={e => setReason(e.target.value)}
          maxLength={500} required disabled={busy || !!retry} className={touch} />
        {qr && <Input id="pos-refund-qr-reference" label="Mã giao dịch hoàn tiền"
          hint="Nhập mã sau khi đã chuyển trả qua ngân hàng."
          value={reference} onChange={e => setReference(e.target.value)} maxLength={128} required
          disabled={busy || !!retry} className={touch} />}
        {overdue && !retry && <Input id="pos-refund-pin" label="PIN chủ cửa hàng" type="password"
          inputMode="numeric" autoComplete="off" maxLength={4} required value={pin}
          onChange={e => setPin(e.target.value)} disabled={busy} className={touch} />}
        {problem && <MessageBox tone="error">{problem}</MessageBox>}
        {retry && !busy && <p>Đang chờ xác nhận kết quả. Gửi lại cùng yêu cầu để kiểm tra.</p>}
        <Button type="submit" className={touch} disabled={busy || (!retry && !canSubmit)}>
          {busy ? "Đang gửi…" : retry ? "Gửi lại đúng yêu cầu" : mixed ? "Xác nhận hoàn cả hai khoản" : qr ? "Xác nhận đã hoàn qua ngân hàng" : "Xác nhận hoàn tiền"}
        </Button>
      </form>
    </Dialog>}
  </section>;
}
