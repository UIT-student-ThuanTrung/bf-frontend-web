import { MessageBox } from "@/shared/ui/MessageBox";
import { useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { ApiError, errorMessage } from "@/shared/api/client";
import { getSessionEpoch, getSessionSignal, registerSessionCleanup } from "@/shared/auth/session";
import { formatVnd } from "@/shared/lib/format";
import { commitDemoDiscount, readDemoApprovers, readDemoDiscountAvailability, type DiscountInput } from "../api/demo-discounts";
import type { Ticket } from "../api/tickets";

type Attempt = { key: string; version: number; discount: DiscountInput; approver?: string };
const unresolved = new Map<string, Attempt>();
registerSessionCleanup(() => unresolved.clear());
export function hasUnresolvedDiscount(orderId: string) { return unresolved.has(orderId); }

export function DemoDiscount({ order, disabled, lock, refresh }: {
  order: Ticket; disabled: boolean; lock: (busy: boolean) => void; refresh: () => void;
}) {
  const [target, choose] = useState("");
  const [kind, setKind] = useState<"PERCENT" | "AMOUNT">("PERCENT");
  const [value, setValue] = useState("");
  const [reason, explain] = useState("");
  const [approval, requestApproval] = useState<DiscountInput | null>(() => {
    const previous = unresolved.get(order.orderId);
    return previous?.approver ? previous.discount : null;
  });
  const [approver, selectApprover] = useState("");
  const [pin, setPin] = useState("");
  const [message, notify] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(() => unresolved.get(order.orderId));
  const locked = useRef(false);
  const epoch = getSessionEpoch();
  const editable = ["DRAFT", "PENDING"].includes(order.status) && !order.payments.length;
  const availability = useQuery({
    queryKey: ["pos-demo-discount", epoch, order.tenantId, order.branchId, order.orderId, order.version],
    queryFn: ({ signal }) => readDemoDiscountAvailability(order.orderId, signal),
    enabled: editable, retry: false, staleTime: 0, gcTime: 0,
  });
  const approvers = useQuery({
    queryKey: ["pos-demo-discount-approvers", epoch, order.tenantId, order.branchId, order.orderId, order.version],
    queryFn: ({ signal }) => readDemoApprovers(order.orderId, signal),
    enabled: editable && !!approval && !pending && availability.data === true, retry: false, staleTime: 0, gcTime: 0,
  });

  function discountInput(): DiscountInput | undefined {
    const requestedValue = Number(value);
    if (!/^\d+(?:\.\d{1,4})?$/.test(value) || !Number.isFinite(requestedValue) || requestedValue <= 0 || !reason.trim()) return;
    const adjustment = { type: kind, requestedValue, reason: reason.trim() };
    const lines = (order.lineDiscounts ?? []).filter(line => line.requestedValue > 0 && line.orderItemId !== target
      && order.items.some(item => item.orderItemId === line.orderItemId && item.status !== "CANCELLED"))
      .map(({ orderItemId, type, requestedValue, reason }) => ({ orderItemId, adjustment: { type, requestedValue, reason } }));
    if (target) lines.push({ orderItemId: target, adjustment });
    const existing = order.orderDiscount;
    return {
      orderDiscount: target ? (existing && { type: existing.type, requestedValue: existing.requestedValue, reason: existing.reason }) || undefined : adjustment,
      lineDiscounts: lines,
    };
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = pending?.approver ?? (approval ? approver : undefined);
    if (disabled || locked.current || !navigator.onLine || (!pending && availability.data !== true)) return;
    if (approval && (!id || !/^\d{4}$/.test(pin))) return;
    if (approval && !pending && !approvers.data?.some(option => option.approverId === id)) return;
    const discount = pending?.discount ?? approval ?? discountInput();
    if (!discount) return notify("Nhập giá trị giảm và lý do hợp lệ.");
    const attempt = pending ?? { key: crypto.randomUUID(), version: order.version, discount, approver: id };
    const signal = getSessionSignal();
    const body = id ? { discount, approverId: id, pin } : discount;
    setPin("");
    setPending(attempt);
    unresolved.set(order.orderId, attempt);
    locked.current = true;
    setBusy(true);
    lock(true);
    notify("");
    void (async () => {
      function resolved() {
        unresolved.delete(order.orderId);
        setPending(undefined);
      }
      try {
        await commitDemoDiscount({ orderId: order.orderId, version: attempt.version }, attempt.key, body, signal);
        if (signal.aborted) return;
        resolved();
        requestApproval(null);
        setValue("");
        explain("");
        refresh();
        notify("Đã ghi nhận giảm giá.");
      } catch (error) {
        if (signal.aborted) return;
        if (error instanceof ApiError && error.status < 500) {
          resolved();
          if (!id && (error.code === "DISCOUNT_APPROVAL_REQUIRED" || error.fieldErrors?.errorCode?.includes("DISCOUNT_APPROVAL_REQUIRED"))) {
            requestApproval(discount);
            return;
          }
          if ([409, 412, 428].includes(error.status)) {
            requestApproval(null);
            refresh();
          }
          if (id && error.status === 429 && (error.code === "DISCOUNT_PIN_LOCKED" || error.fieldErrors?.errorCode?.includes("DISCOUNT_PIN_LOCKED"))) {
            notify("PIN phê duyệt của người này đang bị khóa tạm thời. Thử lại sau hoặc chọn người duyệt khác.");
            return;
          }
          notify(errorMessage(error));
        } else {
          notify("Chưa rõ kết quả giảm giá. Gửi lại đúng yêu cầu trước khi thay đổi đơn.");
        }
      } finally {
        locked.current = false;
        setBusy(false);
        lock(false);
      }
    })();
  }

  if (!pending && (!editable || availability.data !== true)) return null;
  return <section className="cp4-panel">
    <h3>Giảm giá</h3>
    {order.orderDiscount && <p>Giảm cả đơn · {formatVnd(order.orderDiscount.appliedAmount)}</p>}
    {!!order.lineDiscounts?.length && <p>Giảm theo món và phân bổ từ đơn · {formatVnd(order.lineDiscounts.reduce((total, line) => total + line.totalDiscount, 0))}</p>}
    <form onSubmit={submit}>
      {!approval && !pending && <fieldset disabled={disabled || busy}>
        <label>Phạm vi <select value={target} onChange={event => choose(event.target.value)}>
          <option value="">Cả đơn</option>
          {order.items.filter(line => line.status !== "CANCELLED").map(line => (
            <option key={line.orderItemId} value={line.orderItemId}>{line.quote.productName ?? line.quote.variantName ?? "Món chưa có tên"} {line.quote.productName && line.quote.variantName}</option>
          ))}
        </select></label>
        <label>Kiểu giảm <select value={kind} onChange={event => setKind(event.target.value === "AMOUNT" ? "AMOUNT" : "PERCENT")}>
          <option value="PERCENT">Phần trăm</option>
          <option value="AMOUNT">Số tiền</option>
        </select></label>
        <label>Giá trị giảm<input required inputMode="decimal" maxLength={16} value={value} onChange={event => setValue(event.target.value)} /></label>
        <label>Lý do giảm<input required maxLength={255} value={reason} onChange={event => explain(event.target.value)} /></label>
      </fieldset>}
      {approval && <fieldset disabled={disabled || busy}>
        <ul aria-label="Yêu cầu giảm giá đang phê duyệt">
          {approval.orderDiscount && <li>Cả đơn · {approval.orderDiscount.requestedValue}{approval.orderDiscount.type === "PERCENT" ? "%" : " ₫"} · {approval.orderDiscount.reason}</li>}
          {approval.lineDiscounts?.map(line => <li key={line.orderItemId}>
            {order.items.find(item => item.orderItemId === line.orderItemId)?.quote.productName ?? line.orderItemId}
            {" · "}{line.adjustment?.requestedValue}{line.adjustment?.type === "PERCENT" ? "%" : " ₫"} · {line.adjustment?.reason}
          </li>)}
        </ul>
        <p>Cần người duyệt đủ quyền xác nhận yêu cầu giảm giá của đơn này.</p>
        {!pending && <label>Người duyệt<select required value={approver} onChange={event => selectApprover(event.target.value)}>
          <option value="">Chọn người duyệt</option>
          {approvers.data?.map(person => <option key={person.approverId} value={person.approverId}>{person.displayName}</option>)}
        </select></label>}
        {!pending && approvers.isError && <button type="button" onClick={() => void approvers.refetch()}>Tải lại người duyệt</button>}
        <label>PIN phê duyệt<input required type="password" autoComplete="off" inputMode="numeric" pattern="[0-9]{4}" maxLength={4}
          value={pin} onChange={event => setPin(event.target.value.replace(/[^0-9]/g, ""))} /></label>
      </fieldset>}
      {message && <MessageBox>{message}</MessageBox>}
      <button className="primary" disabled={disabled || busy || (!!approval && !pending && !approvers.data?.length)}>
        {pending ? "Gửi lại yêu cầu giảm giá" : approval ? "Xác nhận phê duyệt" : "Áp dụng giảm giá"}
      </button>
      {approval && !pending && <button type="button" disabled={disabled || busy} onClick={() => {
        requestApproval(null); selectApprover(""); setPin("");
      }}>Sửa yêu cầu giảm giá</button>}
    </form>
  </section>;
}
