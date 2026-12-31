import { Link } from "react-router";
import { useState, type ComponentProps } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { getTableOverview, type DiningTableResponse } from "@/features/tables/api/table-api";
import { ApiError } from "@/shared/api/client";
import { getSessionEpoch, getSessionSnapshot } from "@/shared/auth/session";
import { readTicket, takeawayQueue } from "../api/tickets";
import { OrderModal } from "../components/OrderModal";

type Target = ComponentProps<typeof OrderModal>["table"];
const id = z.string().uuid();
const blocker = z.object({
  orderId: id, tableId: id.nullish(), queueNo: z.string().regex(/^\d{3,10}$/).nullish(),
  reason: z.enum(["DRAFT", "PENDING", "POSTING"]),
});
type Blocker = z.infer<typeof blocker>;
const details = z.object({ shiftId: id, orders: blocker.array().min(1).max(50), more: z.boolean() });
const labels = { DRAFT: "Đơn nháp", PENDING: "Chưa thanh toán", POSTING: "Đang ghi sổ · Không thu lại tiền" };

export function isOrderConflict(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status === 409 &&
    (error.code === "SHIFT_ORDERS_PENDING" || error.message === "Còn đơn chưa thanh toán hoặc đang ghi sổ.");
}

async function tablesForBranch() {
  const user = getSessionSnapshot()?.claims;
  if (user?.profile !== "tenant" || user.role !== "CASHIER" || !user.branchId) return [];
  const result = await getTableOverview(user.branchId);
  const matches = (row: { tenantId?: string; branchId?: string }) =>
    row.tenantId === user.tenantId && row.branchId === user.branchId;
  if (!matches(result) || !result.areas.every(matches)) return [];
  return result.areas.flatMap(a => a.tables ?? []).filter(matches);
}

// Older Cashflow versions return only a message. Verify the drawer of each visible
// ticket before naming it. A missing ticket is never evidence of a payment.
async function visibleOrders(tables: DiningTableResponse[], shiftId: string, signal: AbortSignal) {
  const queue = await takeawayQueue(signal).catch(() => []);
  const candidates = [
    ...tables.flatMap(t => t.currentOrderId ? [{ orderId: t.currentOrderId, tableId: t.id }] : []),
    ...queue.map(t => ({ orderId: t.orderId, tableId: null })),
  ].slice(0, 50);
  const orders: Blocker[] = [];
  for (let i = 0; i < candidates.length && !signal.aborted; i += 4) {
    const batch = await Promise.all(candidates.slice(i, i + 4).map(t =>
      readTicket({ ...t, shiftId }, signal).catch(() => null)));
    for (const t of batch) if (t && (t.status === "DRAFT" || t.status === "PENDING"))
      orders.push({ orderId: t.orderId, tableId: t.tableId, queueNo: t.queueNo, reason: t.status });
  }
  return orders;
}

function describe(row: Blocker, tables: DiningTableResponse[]) {
  const table = tables.find(t => t.id === row.tableId);
  let target: Target | undefined;
  if (row.reason !== "POSTING") {
    if (table && table.currentOrderId === row.orderId) {
      target = { id: table.id, name: table.tableName, area: table.areaName, orderId: row.orderId,
        status: "SERVING", billing: table.status === "BILLING", locked: table.isLocked ?? undefined };
    } else if (!row.tableId && row.queueNo) {
      target = { id: null, name: "Mang đi", area: "#" + row.queueNo, orderId: row.orderId, status: "OCCUPIED", locked: false };
    }
  }
  const title = table ? [table.tableName, table.areaName].filter(Boolean).join(" · ") :
    !row.tableId && row.queueNo ? "Mang đi #" + row.queueNo : "Chưa xác định được bàn";
  return { ...row, title, target };
}

export function ClosingOrders({ shift, error, disabled, retry }: {
  shift: string; error: ApiError; disabled: boolean; retry: () => void;
}) {
  const [selected, select] = useState<Target>();
  const legacy = error.code !== "SHIFT_ORDERS_PENDING";
  const list = useQuery({
    queryKey: ["closing-orders", getSessionEpoch(), shift, legacy, error.shiftBlockers],
    retry: false, refetchOnWindowFocus: false, gcTime: 0,
    queryFn: async ({ signal }) => {
      const data = legacy ? undefined : details.parse(error.shiftBlockers);
      if (data && data.shiftId !== shift) throw new Error("Ca không khớp");
      const tables = !data || data.orders.some(o => o.tableId) ? await tablesForBranch().catch(() => []) : [];
      const orders = data?.orders ?? await visibleOrders(tables, shift, signal);
      const unique = new Map(orders.map(o => [o.orderId, o]));
      return { rows: [...unique.values()].map(o => describe(o, tables)), more: data?.more };
    },
  });
  const rows = list.data?.rows;
  return <section className="grid gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
    <strong role="alert" className="text-amber-950">Chưa thể chốt ca</strong>
    {list.isPending ? <p>Đang tìm đơn cần kiểm tra…</p> : list.isError || !rows?.length ?
      <p>Chưa xác định được đơn. Hệ thống có thể đang ghi sổ. Không thu lại tiền nếu khách đã trả.</p> : <>
      <p>{legacy ? "Các đơn tìm thấy trong ca" : list.data.more ? "50 đơn đầu tiên cần kiểm tra" : rows.length + " đơn cần kiểm tra"}</p>
      <ul className="grid max-h-72 gap-2 overflow-y-auto">
        {rows.map(({ orderId, title, reason, target }) => <li key={orderId}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white p-3">
          <div><strong>{title}</strong><p className="text-sm text-slate-700">{labels[reason]}</p></div>
          {target ? <button className="primary !min-h-11 !w-auto !px-4" type="button" disabled={disabled || list.isFetching} aria-label={"Mở đơn " + title}
            onClick={() => select(target)}>Mở đơn</button> :
            reason !== "POSTING" && <span>Kiểm tra lại sơ đồ bàn</span>}
        </li>)}
      </ul>
      {rows.some(o => o.reason === "POSTING") && <p>Đợi hệ thống ghi sổ xong rồi kiểm tra lại.</p>}
    </>}
    <div className="flex flex-wrap items-center gap-4">
      <button className="!min-h-11 !w-auto !px-4" type="button" disabled={disabled || list.isFetching} onClick={retry}>Kiểm tra lại</button>
      {!list.isPending && (!rows?.length || rows.some(r => !r.target && r.reason !== "POSTING")) &&
        <Link to="/pos/tables" className="font-semibold text-blue-700 underline">Mở sơ đồ bàn</Link>}
    </div>
    {selected && <OrderModal table={selected} onTableUpdate={() => void list.refetch()}
      onClose={() => { select(undefined); retry(); }} />}
  </section>;
}
