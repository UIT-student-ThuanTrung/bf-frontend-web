import { MessageBox } from "@/shared/ui/MessageBox";
import { ServiceProgress } from "./ServiceProgress";
import { OrderMenu } from "./OrderMenu";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { lineDetails } from "../api/ready";
import { ApiError, apiClient, errorMessage } from "@/shared/api/client";
import { getSessionEpoch, getSessionSignal, getSessionSnapshot } from "@/shared/auth/session";
import { Dialog } from "@/shared/ui/Dialog";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { CopyReference } from "@/shared/ui/CopyReference";
import { formatVnd } from "@/shared/lib/format";
import { TakeawayContact } from "./TakeawayContact";
import { SentLineChange } from "./SentLineChange";
import { TableTransfer } from "./TableTransfer";
import { DemoDiscount, hasUnresolvedDiscount } from "./DemoDiscount";
import { Checkout } from "./VietQrCheckoutModal";
import { activeQr, commit, orderDrawers, readTableOrder, readTicket, SubstituteRegisterRequired, unresolved, type Command, type Ticket } from "../api/tickets";
import { change, type Device } from "../api/register";
import type { PosTable } from "../types";
import "./ticket.css";

export function OrderModal({ table, reservationId, tables = [], onClose, onTableUpdate, onWaiterShift, paymentRequested }: { reservationId?: string; onWaiterShift?: (id: string) => void; paymentRequested?: boolean; tables?: PosTable[]; table: PosTable | {
  id: null; name: string; area: string; orderId?: string; status: "AVAILABLE" | "OCCUPIED"; locked: false;
}; onClose: () => void; onTableUpdate: () => void }) {
  const role = getSessionSnapshot()?.claims.role;
  const cashier = role === "CASHIER";
  const waiter = role === "WAITER";
  const substitute = role === "MANAGER" || role === "OWNER";
  const [selected, select] = useState("");
  const epoch = getSessionEpoch();
  const drawer = useQuery({
    queryKey: ["pos-drawer", epoch, table.id, table.orderId],
    enabled: cashier || waiter || substitute,
    queryFn: async ({ signal }) => {
      const timeout = AbortSignal.timeout(12_000);
      try {
        return await orderDrawers(AbortSignal.any([signal, timeout]), table.orderId);
      } catch (error) {
        if (timeout.aborted && !signal.aborted) {
          throw new ApiError("Kiểm tra ca quá thời gian. Hãy thử tải lại.", 408);
        }
        throw error;
      }
    },
    retry: false, staleTime: 0, gcTime: 0,
  });
  const origin = waiter ? drawer.data?.find(d => d.shiftId === selected) : drawer.data?.[0];
  const shift = origin?.shiftId;
  const [orderId, opened] = useState(table.orderId ?? unresolved(table.id, table.orderId)?.orderId);
  const [busy, setBusy] = useState(false);
  const [retry, hold] = useState(() => unresolved(table.id, table.orderId ?? orderId));
  const [online, setOnline] = useState(navigator.onLine);
  const [notice, notify] = useState("");
  const [problem, warn] = useState("");
  const lock = useRef(false);
  const paymentSection = useRef<HTMLDivElement>(null);
  const focusedPayment = useRef(false);
  const { refetch, ...query } = useQuery({
    queryKey: ["pos-ticket", epoch, table.id, orderId, shift], enabled: !!shift && !!orderId && retry?.kind !== "create",
    retry: false, staleTime: 0, gcTime: 0, refetchOnWindowFocus: true,
    queryFn: ({ signal }) => {
      if (!orderId || !shift) throw new ApiError("Cần ca và mã đơn.", 409);
      return readTicket({ tableId: table.id, orderId, shiftId: shift }, signal);
    },
  });
  const tableOrderId = table.id === null ? undefined : table.orderId;
  const preview = useQuery({
    queryKey: ["pos-table-order-preview", epoch, table.id, tableOrderId],
    enabled: !!tableOrderId && (cashier || substitute) && (drawer.isError || query.isError),
    retry: false,
    queryFn: ({ signal }) => {
      if (!table.id || !tableOrderId) throw new ApiError("Bàn chưa có đơn.", 404);
      return readTableOrder(table.id, tableOrderId, signal);
    },
  });
  const refresh = useCallback(() => { void refetch(); }, [refetch]);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update); window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  const disabled = busy || !online || !shift || drawer.isFetching || drawer.isError || query.isFetching;
  async function send(command: Command) {
    if (lock.current || disabled || (orderId && hasUnresolvedDiscount(orderId)) || !navigator.onLine || command.shiftId !== shift) return;
    lock.current = true; setBusy(true); warn(""); notify("");
    const signal = getSessionSignal();
    try {
      await commit(command, signal);
      if (signal.aborted) return;
      hold(undefined);
      if (command.kind === "release-table" || command.kind === "discard" || command.kind === "move-table" || command.kind === "move-items" ||
          command.kind === "merge" || command.kind === "split") {
        onTableUpdate(); onClose(); return;
      }
      if (command.kind === "create") opened(command.orderId);
      else await refetch();
      onTableUpdate();
      notify({ "equal-bills": "Đã chia đều.", create: "Đã mở đơn.", items: "Đã thêm món.", "send-to-kitchen": "Đã ghi nhận yêu cầu gửi bếp.", pay: "Đã ghi nhận khoản thu.", vietqr: "Đã nhận phiên VietQR." }[command.kind]);
    } catch (error) {
      if (signal.aborted) return;
      const pending = unresolved(table.id, table.orderId ?? orderId);
      hold(pending);
      warn(command.kind === "vietqr" && error instanceof ApiError && error.status === 409
        ? "Chưa tạo được mã VietQR. Hãy cập nhật đơn và kiểm tra cấu hình VietQR của chi nhánh."
        : errorMessage(error));
      if (!pending) {
        if (command.kind === "create") opened(undefined);
        else await refetch();
        onTableUpdate();
      }
    } finally { lock.current = false; setBusy(false); }
  }
  function create() {
    if (!shift || orderId || table.status !== "AVAILABLE" || table.locked) return;
    const id = crypto.randomUUID();
    void send({ kind: "create", tableId: table.id, orderId: id, shiftId: shift, version: 0, key: crypto.randomUUID(),
      body: table.id === null ? { shiftId: shift, orderId: id, source: "POS", orderType: "TAKEAWAY" }
        : { shiftId: shift, orderId: id, tableId: table.id, reservationId, source: waiter ? "WAITER_TABLET" : "POS", orderType: "DINE_IN" } });
  }
  const order = query.data;
  const orderDisabled = disabled || (!!order && hasUnresolvedDiscount(order.orderId));
  const canShowPayment = !waiter && !!order?.items.length && !query.isError && !retry && !drawer.isError;
  useEffect(() => {
    if (!paymentRequested || !canShowPayment || focusedPayment.current || !paymentSection.current) return;
    focusedPayment.current = true;
    paymentSection.current.focus({ preventScroll: true });
    paymentSection.current.scrollIntoView?.({ block: "nearest" });
  }, [paymentRequested, canShowPayment]);
  return <Dialog title={table.name + " · " + table.area} busy={busy} onClose={onClose}>
    <div className="sale-ticket">
      {!online && <p role="alert">Mất kết nối. Chưa gửi thao tác mới.</p>}
      {problem && <MessageBox tone="error">{problem}</MessageBox>}
      {busy ? <p role="status">Đang gửi…</p> : notice && <MessageBox tone="success">{notice}</MessageBox>}
      {table.id !== null && <section className="cp4-panel" aria-label="Thông tin bàn">
        <p><strong>{table.billing ? "Đang thanh toán" : table.status === "SERVING" ? "Đang sử dụng" : table.status === "RESERVED" ? "Đã đặt" : "Bàn trống"}</strong>
          {table.orderCode && ` · Đơn ${table.orderCode}`}</p>
        {tableOrderId && !order && <>
          {preview.data ? <TableOrderPreview order={preview.data} /> : <>
            {table.totalAmount != null && <p>Tổng tiền theo sơ đồ · {formatVnd(table.totalAmount)}</p>}
            {preview.isFetching && <p role="status">Đang tải chi tiết đơn…</p>}
            {preview.isError && <ReadError error={preview.error} retry={() => void preview.refetch()} />}
          </>}
        </>}
        {!tableOrderId && table.status === "AVAILABLE" && <p>Chưa có đơn tại bàn.</p>}
      </section>}
      {!cashier && !waiter && !substitute ? <p>Không có quyền thao tác.</p> :
        drawer.isError ? <>
          {drawer.error instanceof SubstituteRegisterRequired
            ? <SubstituteRegister devices={drawer.error.devices} reload={() => void drawer.refetch()} />
            : cashier && drawer.error instanceof ApiError && drawer.error.status === 409
            ? <p role="status">{drawer.error.message}</p>
            : <ReadError error={drawer.error} retry={() => void drawer.refetch()} />}
          {cashier && <Link className="font-semibold text-blue-700 underline" to="/pos/shift" onClick={onClose}>Chọn quầy hoặc mở ca</Link>}
        </> :
        drawer.isPaused ? <p role="status">Đang chờ kết nối để kiểm tra ca.</p> :
        !drawer.data ? <p role="status">Đang kiểm tra ca…</p> : <>
          {waiter && <label>Quầy và ca đang mở<select className="w-full min-h-12" value={selected} disabled={busy || !!retry && !!shift} onChange={e => {
              select(e.target.value);
              onWaiterShift?.(e.target.value);
            }}>
            <option value="">{drawer.data.length ? "Chọn quầy" : "Chưa có quầy đang mở"}</option>
            {drawer.data.map(d => <option key={d.shiftId} value={d.shiftId}>{d.label}</option>)}
          </select></label>}
          {origin && <p>{substitute && "Thu thay · Quầy gốc "}{origin.label} · Ca đang mở</p>}
          {!shift ? <p>Chọn đúng ca của đơn.</p> : retry ? retry.shiftId !== shift ? <p role="alert">Kiểm tra yêu cầu chưa rõ kết quả tại ca gốc.</p> :
            <button disabled={disabled} onClick={() => void send(retry)}>Gửi lại đúng yêu cầu</button> :
            !orderId ? table.status !== "AVAILABLE" || table.locked ? <p>Bàn chưa sẵn sàng. Hãy cập nhật sơ đồ.</p> :
              <button className="primary" disabled={disabled} onClick={create}>{table.id === null ? "Mở đơn mang đi" : reservationId ? "Mở đơn từ đặt bàn" : "Mở đơn tại bàn"}</button> :
            query.isError ? <ReadError error={query.error} retry={refresh} /> : !order ? <p>Đang tải đơn…</p> : <>
              {order.queueNo && <p><strong>#{order.queueNo}</strong> · Đơn mang đi</p>}
              {!waiter && order.status === "PAID" && <CopyReference value={order.orderId} />}
              <button disabled={disabled} onClick={refresh}>Cập nhật đơn</button>
              {cashier && order.orderType === "TAKEAWAY" &&
                <TakeawayContact key={"contact-" + order.version} order={order} disabled={orderDisabled} lock={setBusy} refresh={refresh} />}
              {!substitute && order.tableId && order.holdsTable && !order.paidTotal && !activeQr(order.orderId) &&
                ["DRAFT","PENDING"].includes(order.status) &&
                <TableTransfer key={"transfer-" + order.version} tables={tables} order={order}
                  waiter={waiter} disabled={orderDisabled} submit={send} />}
              {!substitute && <Lines waiter={waiter} key={"lines-" + order.orderId} order={order} disabled={orderDisabled} submit={send} />}
              {(cashier || role === "MANAGER") && order.status === "PENDING" && !activeQr(order.orderId)
                && !order.payments.some(payment => payment.status !== "FAILED") &&
                <SentLineChange key={"sent-" + order.orderId + "-" + order.version} order={order} disabled={orderDisabled}
                  lock={setBusy} done={released => {
                    onTableUpdate();
                    if (released) onClose();
                    else refresh();
                  }} />}
              {cashier && !!order.items.length && !activeQr(order.orderId) &&
                <DemoDiscount key={order.orderId + "-" + order.version} order={order} disabled={disabled} lock={setBusy} refresh={refresh} />}
              {canShowPayment && <div ref={paymentSection} tabIndex={-1} role="region" aria-label="Thanh toán đơn">
                <Checkout tableName={order.tableId === table.id ? table.name : undefined} substitute={substitute} key={order.version} order={order} disabled={orderDisabled} submit={send} refresh={refresh} />
              </div>}
              {paymentRequested && !order.items.length && <p role="status">Đơn chưa có món để thanh toán.</p>}
              {cashier && order.tableId && order.holdsTable && order.status === "PAID" && order.balanceDue === 0 &&
                !order.items.some(item => item.status === "DRAFT") &&
                <ReleaseTable key={order.orderId + order.version} order={order} disabled={orderDisabled} submit={send} />}
            </>}
        </>}
    </div>
  </Dialog>;
}

function SubstituteRegister({ devices, reload }: { devices: Device[]; reload: () => void }) {
  const [selected, select] = useState("");
  const bind = useMutation({
    mutationFn: () => change({ kind: "bind", id: selected }, getSessionSignal()),
    onSuccess: reload,
  });
  return <section className="cp4-panel">
    <p>Đơn thuộc quầy đã thu hồi. Để thu thay, chọn quầy nhận tiền cho phiên POS này.</p>
    <label>Quầy nhận tiền<select value={selected} disabled={bind.isPending} onChange={event => select(event.target.value)}>
      <option value="">Chọn quầy hoạt động</option>
      {devices.map(device => <option key={device.deviceId} value={device.deviceId}>{device.label}</option>)}
    </select></label>
    <button type="button" disabled={bind.isPending || !devices.some(device => device.deviceId === selected)}
      onClick={() => bind.mutate()}>Dùng quầy này để thu thay</button>
    {bind.isError && <MessageBox tone="error">{errorMessage(bind.error)}</MessageBox>}
  </section>;
}

function TableOrderPreview({ order }: { order: Ticket }) {
  return <>
    <p>Tổng đơn · {formatVnd(order.finalPayable)} · Còn phải thu {formatVnd(order.balanceDue)}</p>
    {order.items.length ? <ul className="list-disc pl-5">
      {order.items.map(item => <li key={item.orderItemId}>
        {item.quantity} × {item.quote.productName ?? item.quote.variantName ?? "Món chưa có tên"}
        {item.status === "CANCELLED" && " (đã hủy)"}
      </li>)}
    </ul> : <p>Đơn chưa có món để thanh toán.</p>}
  </>;
}

type TicketProps = { order: Ticket; disabled: boolean; submit: (command: Command) => void };
function ReleaseTable({ order, disabled, submit }: TicketProps) {
  const [confirm, setConfirm] = useState(false);
  if (!confirm) return <button disabled={disabled} onClick={() => setConfirm(true)}>Trả bàn</button>;
  return <>
    <p>Chỉ trả bàn khi đã phục vụ xong và khách đã rời bàn.</p>
    <button disabled={disabled} onClick={() => submit({
      kind: "release-table", orderId: order.orderId, tableId: order.tableId,
      shiftId: order.shiftId, version: order.version, key: crypto.randomUUID(),
    })}>Xác nhận trả bàn</button>
    <button disabled={disabled} onClick={() => setConfirm(false)}>Giữ bàn</button>
  </>;
}

function Lines({ order, disabled, submit, waiter }: TicketProps & { waiter: boolean }) {
  const [discardVersion, confirmDiscard] = useState<number>();
  const [choice, setChoice] = useState("");
  const [detail, setDetail] = useState("");
  const reason = choice === "Khác" ? detail.trim() : choice;
  const discard = discardVersion === order.version;
  const track = !!order.batches?.length;
  const kitchen = useQuery({
    queryKey: ["pos-line-progress", getSessionEpoch(), order.orderId, order.version],
    enabled: track, retry: false, gcTime: 0, refetchInterval: 8000,
    queryFn: async ({ signal }) => lineDetails(order, await apiClient(
      "/api/v1/kitchen/orders/" + order.orderId + "/tickets", { signal, cache: "no-store" })),
  });
  const draft = order.items.filter(item => item.status === "DRAFT");
  const editable = ["DRAFT","PENDING"].includes(order.status) && !order.payments.some(p => p.status === "COMPLETED") && !activeQr(order.orderId);
  return <>
    <ServiceProgress order={order} disabled={disabled} lines={kitchen.data}
      unavailable={kitchen.isPaused || kitchen.isError} refresh={async () => { await kitchen.refetch(); }} />
    {!waiter && editable && order.status === "DRAFT" && !track && (discard ?
      <section className="grid gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
        <strong>Bỏ toàn bộ đơn nháp{order.tableId ? " và nhả bàn" : ""}?</strong>
        <label>Lý do hủy đơn
          <select className="mt-1 w-full rounded-lg border bg-white p-3" disabled={disabled}
            value={choice} onChange={e => setChoice(e.target.value)}>
            <option value="">Chọn lý do</option>
            {["Khách đổi ý", "Nhập nhầm đơn", "Tạo trùng đơn", "Khách không nhận hàng", "Khác"].map(x =>
              <option key={x}>{x}</option>)}
          </select>
        </label>
        {choice === "Khác" && <label>Lý do khác
          <textarea className="mt-1 w-full rounded-lg border bg-white p-3" disabled={disabled}
            maxLength={250} value={detail} onChange={e => setDetail(e.target.value)} />
        </label>}
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={disabled} onClick={() => confirmDiscard(undefined)}>Giữ đơn</button>
          <button type="button" className="rounded-lg bg-red-700 p-3 text-white disabled:opacity-50"
            disabled={disabled || !reason} onClick={() => submit({ kind: "discard", body: { reason },
              tableId: order.tableId, orderId: order.orderId, shiftId: order.shiftId,
              version: order.version, key: crypto.randomUUID() })}>Xác nhận bỏ đơn</button>
        </div>
      </section> :
      <button type="button" disabled={disabled} className="text-red-700" onClick={() => {
        setChoice(""); setDetail(""); confirmDiscard(order.version);
      }}>Bỏ đơn nháp</button>)}
    {!!draft.length && !activeQr(order.orderId) && <div className="grid gap-2 rounded-xl bg-blue-50 p-3">
      <p className="text-sm text-slate-700">Ở trạm không dùng màn hình bếp, gửi món sẽ ghi nhận tiêu hao kho và khóa hủy món.</p>
      <button className="bg-blue-700 text-white" disabled={disabled} onClick={() => submit({
      kind: "send-to-kitchen", tableId: order.tableId, orderId: order.orderId, version: order.version, shiftId: order.shiftId,
      key: crypto.randomUUID(), body: { orderItemIds: draft.slice(0,100).map(item => item.orderItemId) },
    })}>Gửi bếp · {Math.min(draft.length, 100)} dòng nháp</button></div>}
    {editable && <OrderMenu order={order} disabled={disabled} submit={submit} />}
  </>;
}
