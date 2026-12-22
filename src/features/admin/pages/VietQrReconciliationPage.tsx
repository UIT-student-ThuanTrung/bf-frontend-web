import { MessageBox } from "@/shared/ui/MessageBox";
import { useState } from "react";
import { OrderList } from "@/features/orders/OrderList";
import { reviewCredit, readReviewOrder } from "@/features/pos/api/tickets";
import { errorMessage } from "@/shared/api/client";
import { getSessionEpoch, getSessionSignal } from "@/shared/auth/session";
import { Button } from "@/shared/ui/Button";
import { formatVnd } from "@/shared/lib/format";

export function VietQrReconciliationPage() {
  return <section key={getSessionEpoch()}>
    <h1 className="text-2xl font-bold">Đối soát chuyển khoản QR</h1>
    <p>Kiểm tra khoản chuyển tiền với đơn hàng và sao kê ngân hàng trước khi xác nhận.
      Chỉ khoản khớp số tiền từ quầy bị thu hồi mới được xác nhận tại đây.</p>
    <OrderList reviews action={(row, refresh) => row.reference && row.reviewStatus === "REVIEW_COUNTER_REVOKED"
      ? <Review orderId={row.orderId} reference={row.reference} refresh={refresh} />
      : <p>Liên hệ người phụ trách thanh toán để kiểm tra khoản chênh lệch.</p>} />
  </section>;
}

function Review({orderId, reference, refresh}: {orderId: string; reference: string; refresh: () => void}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [credit, setCredit] = useState<Awaited<ReturnType<typeof reviewCredit>>>();
  const [done, setDone] = useState(false);
  if (done) return <MessageBox tone="success">Đã ghi nhận đối soát.</MessageBox>;
  return <form className="grid gap-2" onSubmit={async event => {
    event.preventDefault();
    if (busy) return;
    const reason = credit ? String(new FormData(event.currentTarget).get("reason") ?? "").trim() : undefined;
    setBusy(true); setProblem("");
    const signal = getSessionSignal();
    try {
      const order = await readReviewOrder(orderId, signal);
      const result = await reviewCredit(order, reference, signal, reason, credit?.transactionId);
      if (signal.aborted) return;
      if (credit) { setDone(true); refresh(); }
      else setCredit(result);
    } catch (err) {
      if (!signal.aborted) { setCredit(undefined); setProblem(errorMessage(err)); }
    } finally { setBusy(false); }
  }}>
    {credit && <><p>Giao dịch {credit.transactionId} · {formatVnd(credit.amount)}</p>
      <label>Lý do xác nhận <input name="reason" maxLength={255} required className="rounded border p-2" /></label></>}
    {problem && <MessageBox tone="error">{problem}</MessageBox>}
    <Button type="submit" disabled={busy}>{credit ? "Xác nhận đối soát" : "Kiểm tra khoản nhận"}</Button>
  </form>;
}
