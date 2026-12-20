import { MessageBox } from "@/shared/ui/MessageBox";
import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { ApiError, apiClient, errorMessage } from "@/shared/api/client";
import { getSessionEpoch, getSessionSignal, registerSessionCleanup } from "@/shared/auth/session";
import { readDemoApprovers } from "../api/demo-discounts";
import type { Ticket } from "../api/tickets";

const facts = z.array(z.object({
  partId: z.uuid(), state: z.enum(["QUEUED", "IN_PROGRESS", "DONE"]),
})).min(1);
const labels = { QUEUED: "Chưa làm", IN_PROGRESS: "Đang làm", DONE: "Đã làm xong" };
const reasons = { CUSTOMER_CHANGED_MIND: "Khách đổi ý", INPUT_ERROR: "Nhập sai", OUT_OF_STOCK: "Hết món",
  PREPARATION_ERROR: "Chế biến sai", OTHER: "Khác" };
type Attempt = { line: string; key: string; operation?: string; body: {
  reason: string; quantity?: number; note?: string; expected: z.infer<typeof facts>; approverId?: string;
  actuals: { partId: string; used: { ingredientId: string; quantity: number }[] }[];
} };
const pending = new Map<string, Attempt>();
registerSessionCleanup(() => pending.clear());

export function SentLineChange({ order, disabled, lock, done }: {
  order: Ticket; disabled: boolean; lock: (busy: boolean) => void; done: (released: boolean) => void;
}) {
  const origin = "/api/v1/orders/" + order.orderId;
  const previous = pending.get(order.orderId);
  const [line, select] = useState(previous?.line ?? "");
  const [reason, choose] = useState("");
  const [edit, replace] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const [reviewer, review] = useState("");
  const [pin, setPin] = useState("");
  const [usage, record] = useState<Record<string, string>>({});
  const [notice, show] = useState("");
  const sending = useRef(false);
  const options = order.items.filter(i => ["QUEUED", "IN_PROGRESS", "DONE"].includes(i.status));
  const item = options.find(i => i.orderItemId === line);
  const epoch = getSessionEpoch();
  const read = useQuery({
    queryKey: ["pos-preparation", epoch, order.orderId, order.version, line],
    queryFn: async ({ signal }) => facts.parse(await apiClient(origin + "/items/" + line + "/preparation",
      { signal, cache: "no-store" })),
    enabled: !!item && !previous, retry: false, gcTime: 0, refetchOnWindowFocus: false,
  });
  const parts = previous?.body.expected ?? read.data ?? [];
  const approval = parts.some(part => part.state !== "QUEUED");
  const approvers = useQuery({
    queryKey: ["pos-line-approvers", epoch, order.orderId, order.version],
    queryFn: ({ signal }) => readDemoApprovers(order.orderId, signal),
    enabled: approval && !previous, retry: false, gcTime: 0,
  });
  if (!options.length && !previous) return null;
  async function submit() {
    if (sending.current || disabled || !navigator.onLine || !item) return;
    const signal = getSessionSignal();
    let attempt = previous;
    if (!attempt) {
      if (!reason || !read.isSuccess || read.isFetching || !parts.length) return;
      if (approval && (!approvers.data?.some(row => row.approverId === reviewer) || !/^\d{4}$/.test(pin))) {
        show("Chọn người duyệt và nhập đủ 4 số PIN."); return;
      }
      const actuals: Attempt["body"]["actuals"] = [];
      for (const part of parts.filter(row => row.state === "IN_PROGRESS")) {
        const value = usage[part.partId]?.trim();
        if (!value) { show("Xác nhận nguyên liệu đã dùng của từng phần."); return; }
        const used = [];
        if (value !== "0") {
          for (const row of value.split("\n")) {
            const [id, qty, more] = row.trim().split(/\s+/);
            if (more || !z.uuid().safeParse(id).success || !/^\d+(?:[.,]\d{1,3})?$/.test(qty ?? "") ||
                !(Number(qty.replace(",", ".")) > 0)) {
              show("Mỗi dòng cần mã nguyên liệu và lượng thực dùng theo đơn vị kho."); return;
            }
            used.push({ ingredientId: id, quantity: Number(qty.replace(",", ".")) });
          }
        }
        actuals.push({ partId: part.partId, used });
      }
      attempt = { key: crypto.randomUUID(), line, body: { reason, expected: parts, actuals,
        approverId: approval ? reviewer : undefined, quantity: edit ? quantity : undefined,
        note: edit ? note.trim() : undefined } };
      pending.set(order.orderId, attempt);
    }
    sending.current = true; lock(true); setPin(""); show("Đang chờ bếp xác nhận…");
    try {
      if (!attempt.operation) {
        const result = z.object({ operationId: z.uuid(), order: z.object({ orderId: z.literal(order.orderId),
          tenantId: z.literal(order.tenantId), branchId: z.literal(order.branchId) }) }).parse(await apiClient(
          origin + "/items/" + attempt.line + "/cancel", { method: "POST", signal, idempotencyKey: attempt.key,
            headers: { "If-Match": '"' + order.version + '"' }, body: { ...attempt.body, pin: pin || undefined } }));
        attempt.operation = result.operationId;
      }
      for (let n = 0; n < 15; n++) {
        if (signal.aborted) return;
        const result = z.object({ orderId: z.literal(order.orderId), operationId: z.literal(attempt.operation),
          status: z.string(), deliveries: z.array(z.object({ errorCode: z.string().nullish() })) }).parse(
          await apiClient(origin + "/operations/" + attempt.operation, { signal, cache: "no-store" }));
        if (result.status === "ACKNOWLEDGED") {
          pending.delete(order.orderId);
          const released = !attempt.body.quantity && order.items.every(i => i.orderItemId === line || i.status === "CANCELLED");
          show(attempt.body.quantity ? "Bếp đã hủy dòng cũ. Kiểm tra dòng nháp rồi gửi bếp." : "Bếp đã xác nhận hủy.");
          select(""); done(released); return;
        }
        if (result.deliveries.some(row => row.errorCode === "PREPARATION_CHANGED")) {
          pending.delete(order.orderId); select(""); show("Bếp đã đổi trạng thái. Chọn lại món để kiểm tra."); return;
        }
        if (result.status === "ATTENTION_REQUIRED") break;
        await new Promise(resolve => setTimeout(resolve, 700));
      }
      show("Chưa đủ xác nhận. Kiểm tra lại trước khi tiếp tục.");
    } catch (err) {
      if (signal.aborted) return;
      if (!attempt.operation && err instanceof ApiError && [400,403,404,409,412,422,428,429].includes(err.status)) {
        pending.delete(order.orderId);
        void read.refetch();
      }
      show(errorMessage(err));
    } finally {
      sending.current = false; lock(false);
    }
  }

  return <fieldset className="grid gap-2" disabled={disabled}>
    <legend>Sửa hoặc hủy món đã gửi</legend>
    <label>Dòng đã gửi<select value={line} disabled={!!previous} onChange={event => {
      const id = event.target.value;
      const row = options.find(i => i.orderItemId === id);
      select(id); replace(false); choose(""); review(""); setPin(""); record({}); show("");
      setQuantity(row?.quantity ?? 1); setNote(row?.note ?? "");
    }}><option value="">Chọn món</option>
      {options.map((i, n) => <option key={i.orderItemId} value={i.orderItemId}>
        {n+1}. {i.quantity} × {i.quote.productName ?? i.quote.variantName ?? "Món chưa có tên"}
      </option>)}
    </select></label>
    {item && !previous && read.isError && <button type="button" onClick={() => void read.refetch()}>Đọc lại trạng thái bếp</button>}
    {item && !previous && read.isSuccess && <>
      {parts.map((part, n) => <div key={part.partId}>Phần {n+1} · {labels[part.state]}
        {part.state === "IN_PROGRESS" && <label>Nguyên liệu thực dùng · mã UUID và lượng theo đơn vị kho, mỗi dòng một loại. Nhập 0 nếu chưa dùng.
          <textarea value={usage[part.partId] ?? ""} onChange={e => record({ ...usage, [part.partId]: e.target.value })} />
        </label>}
      </div>)}
      <label>Thao tác<select value={edit ? "edit" : "cancel"} onChange={e => replace(e.target.value === "edit")}>
        <option value="cancel">Hủy món</option><option value="edit">Thay bằng dòng nháp</option>
      </select></label>
      {edit && <><label>Số lượng mới<input type="number" min={1} value={quantity}
        onChange={e => setQuantity(Number(e.target.value))} /></label>
        <label>Ghi chú mới<input maxLength={200} value={note} onChange={e => setNote(e.target.value)} /></label></>}
      <label>Lý do thay đổi<select value={reason} onChange={e => choose(e.target.value)}>
        <option value="">Chọn lý do</option>{Object.entries(reasons).map(([code, text]) =>
          <option key={code} value={code}>{text}</option>)}</select></label>
      {approval && <><label>Người duyệt<select value={reviewer} onChange={e => review(e.target.value)}>
        <option value="">Chọn người duyệt</option>{approvers.data?.map(a =>
          <option key={a.approverId} value={a.approverId}>{a.displayName}</option>)}</select></label>
        <label>PIN phê duyệt<input type="password" autoComplete="off" inputMode="numeric" value={pin}
          maxLength={4} onChange={e => setPin(e.target.value.replace(/\D/g, ""))} /></label></>}
    </>}
    {item && (previous || read.isSuccess) && <button type="button"
      disabled={!previous && (!reason || read.isFetching || (edit && (!Number.isInteger(quantity) || quantity < 1)))}
      onClick={() => void submit()}>{previous ? "Kiểm tra lại yêu cầu" : edit ? "Xác nhận thay món" : "Xác nhận hủy món"}</button>}
    {notice && <MessageBox tone="success">{notice}</MessageBox>}
  </fieldset>;
}
