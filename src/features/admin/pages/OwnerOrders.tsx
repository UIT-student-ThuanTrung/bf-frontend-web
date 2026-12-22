import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiClient, ApiError } from "@/shared/api/client";
import { getSessionEpoch } from "@/shared/auth/session";
import { shortCode, useStaffNames } from "@/shared/auth/useStaffNames";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { reasonLabels } from "@/shared/lib/cancellation-reasons";
import { formatVnd } from "@/shared/lib/format";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { Button } from "@/shared/ui/Button";
import { getTableOverview } from "@/features/tables/api/table-api";
import { useOrderLookup, type OrderRow } from "@/features/orders/api/order-api";
import { PosRefundPage } from "@/features/pos/pages/PosRefundPage";
import { pendingRefunds } from "@/features/pos/api/refund";

const states: Record<string, string> = { DRAFT: "Đơn nháp", PENDING: "Đang xử lý", PAID: "Đã thanh toán",
  PARTIALLY_REFUNDED: "Đã hoàn một phần", REFUNDED: "Đã hoàn tiền", CANCELLED: "Đã hủy" };
const methods: Record<string, string> = { CASH: "Tiền mặt", VIETQR: "Chuyển khoản QR", CARD: "Thẻ", OTHER: "Khác" };
const progress: Record<string,string> = { DRAFT: "Chưa gửi bếp", QUEUED: "Đã gửi", IN_PROGRESS: "Đang làm", DONE: "Đã xong", SERVED: "Đã phục vụ", CANCELLED: "Đã hủy" };
const stamp = (at: string) => new Date(at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
const field = "block w-full rounded-lg border border-slate-300 bg-white p-2 text-base text-slate-900";
const card = "rounded-2xl border border-slate-200 bg-white p-4";
const caption = "text-sm font-medium text-slate-600";
const heading = "mb-3 text-base font-semibold";
const text = z.string().nullish();
const date = z.iso.datetime({ offset: true });
const adjustment = z.object({ createdAt: date, createdBy: text, reason: text, appliedAmount: z.number() });
const detail = z.object({
  orderId: z.string(), createdAt: date, createdBy: text, status: z.string(), tableId: text, queueNo: text, orderType: text,
  items: z.array(z.object({
    orderItemId: z.string(), status: z.string(), quantity: z.number(), note: text, createdAt: date, createdBy: text,
    quote: z.object({ productName: text, variantName: text, unitPriceSnapshot: z.number(),
      options: z.array(z.object({ optionName: text, priceDeltaSnapshot: z.number() })) }),
  })),
  batches: z.array(z.object({ batchId: z.string(), committedAt: date,
    parts: z.array(z.object({ ticketId: z.string(), orderItemId: z.string(), quantity: z.number() })) })),
  totals: z.object({ vat: z.number() }).nullish(),
  orderDiscount: adjustment.nullish(),
  lineDiscounts: z.array(adjustment.extend({ orderItemId: z.string() })).nullish(),
  serviceFee: z.object({ amount: z.number() }).nullish(),
  payments: z.array(z.object({ paymentMethod: z.string(), amount: z.number(), paidBy: text, paidAt: date.nullish(), status: z.string() })),
  paidTotal: z.number(), balanceDue: z.number(), finalPayable: z.number(), refundApprovalRequired: z.boolean().optional(),
});
type Sale = z.infer<typeof detail>;
const tickets = z.array(z.object({
  id: z.string(), batchId: z.string(), tenantId: z.string(), branchId: z.string(), orderId: z.string(),
  items: z.array(z.object({ orderItemId: z.string(), ticketId: z.string(), status: z.string(),
    receivedAt: date.nullish(), startedAt: date.nullish(), completedAt: date.nullish(), servedAt: date.nullish(),
    cancelledAt: date.nullish(), cancelReason: text })),
}));
function Badge({ status }: { status: string }) {
  const color = status === "PAID" ? "bg-emerald-100 text-emerald-900" : status === "PENDING" ?
    "bg-amber-100 text-amber-900" : status === "DRAFT" ? "bg-slate-100 text-slate-700" : "bg-rose-50 text-rose-800";
  return <span className={"inline-block rounded-full px-3 py-1 text-xs font-semibold " + color}>{states[status] ?? "Chưa rõ"}</span>;
}

type Context = { tenant: string; branch: string; initial?: string };
type Directory = { person: (id?: string | null) => string; place: (row: Pick<Sale, "queueNo" | "tableId" | "orderType">) => string };
function day(offset: number) {
  return new Date(Date.now() + 7 * 3600000 - offset * 86400000).toISOString().slice(0, 10);
}

export function OwnerOrders({ branch, tenant, initial }: Context) {
  const [selected, select] = useState(initial);
  const [page, setPage] = useState(0);
  const [draft, edit] = useState<Record<string,string>>({ search: initial ?? "" });
  const [filters, apply] = useState(draft);
  const query = useOrderLookup(false, filters.search ?? "", page, filters);
  const { names } = useStaffNames();
  const tables = useQuery({
    queryKey: ["order-tables", getSessionEpoch(), tenant, branch], retry: false, gcTime: 0,
    queryFn: async () => {
      const overview = await getTableOverview(branch);
      return overview.areas.flatMap(a => a.tables).filter(t => t.tenantId === tenant && t.branchId === branch);
    },
  });
  const directory: Directory = {
    person: id => (id && names.get(id)) || "Chưa rõ nhân viên",
    place: row => row.orderType === "TAKEAWAY" || row.queueNo ? ("Mang đi " + (row.queueNo ?? "")).trim()
      : tables.data?.find(t => t.id === row.tableId)?.tableName ?? "Chưa rõ bàn",
  };
  const bind = (key: string) => ({ value: draft[key] ?? "", className: field,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => edit({ ...draft, [key]: e.target.value }) });
  const choices = (key: string, title: string, entries: [string,string][]) =>
    <label className={caption}>{title}<select {...bind(key)}><option value="">Tất cả</option>
      {entries.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>;
  const rows = query.data ?? [];
  function run(values: Record<string,string>) {
    const next = { ...values, search: (values.search ?? "").trim().replace(/^(#|ORD-)/i,"") };
    if (!page && JSON.stringify(next) === JSON.stringify(filters)) void query.refetch();
    apply(next); setPage(0);
  }
  return <>
    <form className={card + " space-y-4"} onSubmit={e => { e.preventDefault(); run(draft); }}>
      <div className="flex flex-wrap items-center gap-2">
        <input {...bind("search")} className={field + " min-w-40 flex-1"} aria-label="Tra cứu đơn" maxLength={40}
          placeholder="Mã đơn hoặc số mang đi" pattern="(?:#|ORD-)?[a-zA-Z0-9_\-]{0,36}" />
        {[["Hôm nay",0],["Hôm qua",1],["7 ngày qua",6]].map(([label,n]) =>
          <Button type="button" variant="secondary" key={label} onClick={() => {
            const values = { ...draft, from: day(Number(n)), to: day(n === 1 ? 1 : 0) };
            edit(values); run(values);
          }}>{label}</Button>)}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className={caption}>Tạo từ ngày<input type="date" {...bind("from")} max={draft.to || undefined} /></label>
        <label className={caption}>Đến ngày<input type="date" {...bind("to")} min={draft.from || undefined} /></label>
        {choices("status","Trạng thái",Object.entries(states))}
        {choices("orderType","Loại đơn",[["DINE_IN","Tại bàn"],["TAKEAWAY","Mang đi"]])}
        {choices("tableId","Bàn",(tables.data ?? []).map(t => [t.id,t.tableName + " · " + t.areaName]))}
        {choices("createdBy","Người tạo",[...names])}
        {choices("paidBy","Người thu",[...names])}
        {choices("method","Phương thức thu",Object.entries(methods))}
      </div>
      {tables.isError && <p className={caption}>Chưa tải được danh sách bàn. <button type="button" className="underline" onClick={() => void tables.refetch()}>Tải lại bàn</button></p>}
      <div className="flex flex-wrap items-center gap-3">
        <small className="mr-auto text-slate-600">Giờ Việt Nam · Tiền món trước giảm giá và phí, không tính món đã hủy.</small>
        <Button type="button" variant="secondary" onClick={() => { edit({}); run({}); }}>Xóa lọc</Button>
        <Button type="submit">Tra cứu</Button>
      </div>
    </form>
    <section className={card} aria-label="Danh sách đơn hàng">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Danh sách đơn hàng</h2>
        <span className={caption}>{Math.min(rows.length,20)} đơn trên trang · Mới nhất trước</span>
      </div>
      {query.isError ? <ReadError error={query.error} retry={() => void query.refetch()} /> :
        query.isFetching ? <p role="status">Đang tải đơn…</p> : !rows.length ? <p>Không có đơn phù hợp. Hãy thử thay đổi bộ lọc.</p> :
        <div className="divide-y">
          <div className="hidden grid-cols-7 gap-2 bg-slate-50 p-3 text-sm font-semibold lg:grid">
            {["Mã đơn","Giờ tạo","Bàn / Số","Người tạo","Tiền món","Trạng thái","Thao tác"].map(x => <span key={x}>{x}</span>)}
          </div>
          {rows.slice(0,20).map(row => <article key={row.orderId} className="grid grid-cols-2 items-center gap-2 py-3 text-sm hover:bg-blue-50 lg:grid-cols-7 lg:px-3">
            <strong className="text-blue-800">{shortCode(row.orderId)}</strong><time>{stamp(row.createdAt)}</time>
            <span>{directory.place(row)}</span><span><small className="lg:hidden">Tạo bởi </small>{directory.person(row.createdBy)}</span>
            <strong>{row.itemTotal == null ? "—" : formatVnd(row.itemTotal)}</strong><div><Badge status={row.status} /></div>
            <Button variant="secondary" className="col-span-2 lg:col-span-1 lg:justify-self-start" onClick={() => select(row.orderId)}>Xem đơn</Button>
          </article>)}
        </div>}
      <div className="mt-4 flex items-center justify-between gap-1 text-sm">
        <Button variant="secondary" disabled={!page || query.isFetching} onClick={() => setPage(page-1)}>Trang trước</Button>
        Trang {page+1}
        <Button variant="secondary" disabled={rows.length <= 20 || query.isFetching} onClick={() => setPage(page+1)}>Trang sau</Button>
      </div>
    </section>
    {selected && <OrderDrawer key={selected} id={selected} tenant={tenant} branch={branch} {...directory}
      refresh={() => void query.refetch()} row={rows.find(row => row.orderId === selected)} close={() => { select(undefined); void query.refetch(); }} />}
  </>;
}

type DrawerProps = Context & Directory & { id: string; row?: OrderRow; refresh: () => void; close: () => void };
function OrderDrawer(props: DrawerProps) {
  const { id, row, close, branch, tenant, place, person } = props;
  const [refund, setRefund] = useState(false);
  const [preview, setPreview] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const { branch: current } = useActiveBranch();
  const key = [getSessionEpoch(), tenant, branch, id];
  const query = useQuery({
    queryKey: ["owner-detail", ...key], gcTime: 0, retry: false,
    queryFn: async ({ signal }) => {
      const raw = await apiClient("/api/v1/orders/" + id, { signal, cache: "no-store" });
      const scope = z.object({ tenantId: z.string(), branchId: z.string(), orderId: z.string() }).parse(raw);
      if (scope.tenantId !== tenant || scope.branchId !== branch || scope.orderId !== id)
        throw new ApiError("Không tìm thấy đơn tại chi nhánh hiện tại.",404);
      return detail.parse(raw);
    },
  });
  const sale = query.data;
  const kitchen = useQuery({
    queryKey: ["owner-kitchen", ...key], enabled: !!sale?.batches.length, gcTime: 0, retry: false,
    queryFn: async ({ signal }) => {
      const rows = tickets.parse(await apiClient("/api/v1/kitchen/orders/" + id + "/tickets", { signal, cache: "no-store" }));
      if (rows.some(t => t.tenantId !== tenant || t.branchId !== branch || t.orderId !== id))
        throw new Error("Phiếu khác chi nhánh hoặc đơn");
      return rows;
    },
  });
  useEffect(() => {
    const node = dialog.current;
    node?.showModal?.();
    return () => node?.close?.();
  }, []);
  const receipt = useQuery({
    queryKey: ["owner-receipt", ...key], enabled: preview && !!sale, gcTime: 0, retry: false, refetchOnWindowFocus: false,
    queryFn: async ({ signal }) => {
      const result = z.object({ orderId: z.string(), isReprint: z.literal(true), printContent: z.string() })
        .parse(await apiClient("/api/v1/orders/" + id + "/print/receipt", { method: "POST", signal,
          body: { reprint: true, dispatchToPrintHub: false, storeName: current?.branchName,
            tableName: sale?.tableId ? place(sale) : undefined } }));
      if (result.orderId !== id) throw new Error("Sai biên nhận");
      return result.printContent;
    },
  });
  return <dialog ref={dialog} aria-label="Chi tiết đơn hàng" onCancel={e => { e.preventDefault(); close(); }}
    className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-dvh w-full max-w-2xl overflow-y-auto overscroll-contain bg-slate-50 text-slate-900 shadow-xl backdrop:bg-slate-950/35 print:static print:h-auto print:max-h-none print:overflow-visible">
    <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b bg-white p-4 print:hidden">
      <div><h2 className="text-lg font-bold">Đơn {shortCode(id)}</h2><p className={caption}>{current?.branchName}</p></div>
      {sale && <Badge status={sale.status} />}
      <Button variant="secondary" onClick={close}>Đóng</Button>
    </header>
    <div className="space-y-4 p-3 sm:p-5">
      {query.isError ? <ReadError error={query.error} retry={() => void query.refetch()} /> : !sale ?
        <p role="status">Đang mở đơn…</p> : refund ? <>
          <Button variant="secondary" onClick={() => { setRefund(false); props.refresh(); void query.refetch(); }}>Quay lại chi tiết</Button>
          <PosRefundPage admin initialOrderId={id} />
        </> : preview ? <>
          <style>{`@media print {
            body:has(.owner-receipt) :not(:has(.owner-receipt), .owner-receipt, .owner-receipt *) { display:none!important }
            dialog:has(.owner-receipt)::backdrop { background:white }
            dialog:has(.owner-receipt) { width:100%; max-width:none; padding:0; box-shadow:none }
            .owner-receipt { overflow:visible; white-space:pre-wrap }
          }`}</style>
          <div className="flex flex-wrap gap-2 print:hidden">
            <Button variant="secondary" onClick={() => setPreview(false)}>Quay lại chi tiết</Button>
            {receipt.data && <Button onClick={() => window.print()}>In lại / Lưu PDF</Button>}
          </div>
          {receipt.isError ? <ReadError error={receipt.error} retry={() => void receipt.refetch()} /> :
            <pre className="owner-receipt overflow-auto bg-white p-3 text-xs sm:text-sm">{receipt.data ?? "Đang tải biên nhận…"}</pre>}
        </> : <>
          <div className={card + " grid grid-cols-2 gap-3"}>
            <div><p className={caption}>Hình thức</p><strong>{place(sale)}</strong></div>
            <div><p className={caption}>Người tạo đơn</p><strong>{person(sale.createdBy)}</strong></div>
            <div><p className={caption}>Giờ tạo</p>{stamp(sale.createdAt)}</div>
            <div><p className={caption}>Tổng đơn</p><strong className="text-lg text-blue-800">{formatVnd(sale.finalPayable)}</strong></div>
          </div>
          {sale.status === "CANCELLED" && row?.draftDiscard && (
            <section className="grid gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-950">
              <h3 className="font-bold">Thông tin hủy đơn</h3>
              <p>Bỏ đơn nháp · Chưa gửi bếp, chưa thanh toán</p>
              <p className="break-words">Lý do hủy · <strong>{row.draftDiscard.reason || "Chưa ghi nhận"}</strong></p>
              <p>Người hủy · {row.draftDiscard.actorId ? person(row.draftDiscard.actorId) : "Chưa ghi nhận"}</p>
              <p>Giờ hủy · {stamp(row.draftDiscard.occurredAt)}</p>
            </section>
          )}
          {kitchen.isError && <p role="status">Chưa tải được tiến độ bếp. <button className="underline" onClick={() => void kitchen.refetch()}>Thử lại</button></p>}
          <OrderContent sale={sale} row={row} kitchen={kitchen.data ?? []} person={person} />
          <div className="flex flex-wrap gap-3">
            {sale.status === "PAID" && <Button variant="secondary" onClick={() => setPreview(true)}>Xem biên nhận</Button>}
            {(sale.status === "PAID" || sale.status === "PARTIALLY_REFUNDED" || pendingRefunds.has(id)) &&
              <Button variant="secondary" onClick={() => setRefund(true)}>Hoàn tiền</Button>}
          </div>
        </>}
    </div>
  </dialog>;
}

function OrderContent({ sale, row, kitchen, person }: {
  sale: Sale; row?: OrderRow; kitchen: z.infer<typeof tickets>; person: Directory["person"];
}) {
  const events: { at: string; action: string; by?: string | null }[] = [];
  function log(at: string | null | undefined, action: string, by?: string | null) {
    if (at) events.push({ at, action, by });
  }
  log(sale.createdAt,"Tạo đơn", sale.createdBy);
  if (sale.status === "CANCELLED" && row?.draftDiscard)
    log(row.draftDiscard.occurredAt, "Bỏ đơn nháp · " + (row.draftDiscard.reason || "Chưa ghi nhận lý do"), row.draftDiscard.actorId);
  const lines = sale.items.map(item => {
    const q = item.quote;
    const name = [q.productName || "Món chưa lưu tên", q.variantName].filter(Boolean).join(" · ");
    const unit = q.unitPriceSnapshot + q.options.reduce((n, o) => n + o.priceDeltaSnapshot, 0);
    log(item.createdAt, "Thêm " + item.quantity + " × " + name, item.createdBy);
    return { item, name, unit, status: item.status };
  });
  const find = (id?: string | null) => lines.find(l => l.item.orderItemId === id);
  for (const batch of sale.batches) for (const part of batch.parts) {
    const line = find(part.orderItemId);
    if (!line) continue;
    const title = part.quantity + " × " + line.name;
    log(batch.committedAt, "Gửi bếp · " + title);
    const item = kitchen.find(t => t.batchId === batch.batchId && t.id === part.ticketId)
      ?.items.find(i => i.ticketId === part.ticketId && i.orderItemId === part.orderItemId);
    if (!item) continue;
    if (line.item.quantity === part.quantity && line.item.status !== "CANCELLED") line.status = item.status;
    log(item.receivedAt, "Bếp nhận · " + title);
    log(item.startedAt, "Bắt đầu làm · " + title);
    log(item.completedAt, "Đã làm xong · " + title);
    log(item.servedAt, "Đã phục vụ · " + title);
    if (!row?.cancellations?.some(c => c.orderItemId === part.orderItemId))
      log(item.cancelledAt, "Hủy · " + title + " · " + (reasonLabels.get(item.cancelReason ?? "") ?? "Chưa rõ lý do"));
  }
  for (const c of row?.cancellations ?? []) log(c.occurredAt, "Hủy · " + (find(c.orderItemId)?.name ?? "Món")
    + " · " + (reasonLabels.get(c.reason ?? "") ?? "Chưa rõ lý do"), c.actorId);
  const discounts = sale.lineDiscounts ?? [];
  for (const d of discounts) if (d.appliedAmount) log(d.createdAt, "Giảm " + formatVnd(d.appliedAmount)
    + " · " + (find(d.orderItemId)?.name ?? "Món") + " · " + (d.reason ?? ""), d.createdBy);
  const discount = sale.orderDiscount;
  if (discount) log(discount.createdAt, "Giảm đơn " + formatVnd(discount.appliedAmount) + " · " + (discount.reason ?? ""), discount.createdBy);
  const payments = sale.payments.filter(p => p.status === "COMPLETED");
  for (const p of payments) log(p.paidAt, "Thu " + formatVnd(p.amount) + " · " + (methods[p.paymentMethod] ?? "Khác"), p.paidBy);
  const refunds = row?.refunds ?? [];
  for (const r of refunds) log(r.refundedAt, "Hoàn " + formatVnd(r.amount) + " · " +
    (methods[r.paymentMethod] ?? "Kết hợp") + " · " + (r.reason ?? ""), r.refundedBy);
  const saved = discounts.reduce((sum,d) => sum+d.appliedAmount, discount?.appliedAmount ?? 0);
  return <>
    <section className={card}>
      <h3 className={heading}>Chi tiết món · {lines.length} dòng</h3>
      {!lines.length && <p>Đơn chưa có món.</p>}
      {lines.map(({ item, name, unit, status }) => <div key={item.orderItemId} className="border-t py-3">
        <div className="flex justify-between gap-3"><strong className="break-words">{name}</strong>
          <strong>{status === "CANCELLED" ? "Đã hủy" : formatVnd(item.quantity * unit)}</strong></div>
        <p className={caption}>{item.quantity} × {formatVnd(unit)} · {progress[status] ?? "Chưa rõ"}</p>
        {!!item.quote.options.length && <p className={caption}>Giá gốc · {formatVnd(item.quote.unitPriceSnapshot)} / phần</p>}
        {item.quote.options.map((opt,i) => <p key={i} className={caption}>{opt.optionName ?? "Tùy chọn"} · {formatVnd(opt.priceDeltaSnapshot)} / phần</p>)}
        {item.note && <p className="break-words">Ghi chú · {item.note}</p>}
      </div>)}
      {saved > 0 && <p>Giảm giá · {formatVnd(saved)}</p>}
      {!!sale.serviceFee?.amount && <p>Phí dịch vụ · {formatVnd(sale.serviceFee.amount)}</p>}
      {sale.totals && <p className={caption}>Thuế đã bao gồm · {formatVnd(sale.totals.vat)}</p>}
    </section>
    <section className={card}>
      <h3 className={heading}>Thanh toán</h3>
      <div className="flex flex-wrap justify-between gap-2 font-semibold">
        <span>Đã thu {formatVnd(sale.paidTotal)}</span>
        {refunds.length > 0 && <span>Đã hoàn {formatVnd(refunds.reduce((n,r) => n+r.amount,0))}</span>}
        {sale.status !== "CANCELLED" && <span>Còn phải thu {formatVnd(sale.balanceDue)}</span>}
      </div>
      {!payments.length && <p className={caption}>Chưa ghi nhận khoản thu.</p>}
      {payments.map((p,i) => <div key={i} className="mt-3 border-t pt-3">
        <strong>{methods[p.paymentMethod] ?? "Khác"} · {formatVnd(p.amount)}</strong>
        <p className={caption}>Người thu · {person(p.paidBy)}{p.paidAt && " · " + stamp(p.paidAt)}</p>
      </div>)}
    </section>
    <section className={card}>
      <h3 className={heading}>Lịch sử đơn hàng</h3>
      {!row && <p className={caption}>Chưa có dữ liệu lịch sử hủy và hoàn từ danh sách đơn.</p>}
      <ol>{events.sort((a,b) => Date.parse(a.at)-Date.parse(b.at)).map((event,i) =>
        <li className="ml-1 border-l-2 border-blue-200 pb-3 pl-4" key={i}>
          <time className={caption}>{stamp(event.at)}</time>
          <p className="break-words font-medium">{event.action}</p>
          {event.by && <p className={caption}>{person(event.by)}</p>}
        </li>)}</ol>
    </section>
  </>;
}
