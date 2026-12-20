import { shortCode } from "@/shared/auth/useStaffNames";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getSessionEpoch, getSessionSnapshot } from "@/shared/auth/session";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { takeawayQueue, unresolved } from "../api/tickets";
import { Pickup } from "./Pickup";
import { OrderModal } from "./OrderModal";

type Selection = { orderId: string; queueNo: string } | "new";

export function TakeawayQueue({ back }: { back: () => void }) {
  const [selected, select] = useState<Selection>();
  const cashier = getSessionSnapshot()?.claims.role === "CASHIER";
  const list = useQuery({
    queryKey: ["takeaway-queue", getSessionEpoch()], retry: false, gcTime: 0,
    queryFn: ({ signal }) => takeawayQueue(signal),
  });
  const refresh = () => { void list.refetch(); };
  const control = "min-h-12 rounded-lg border px-4 font-semibold";
  return <section className="flex h-full flex-col gap-4 overflow-auto p-4" aria-label="Hàng đợi mang đi">
    <div className="flex flex-wrap items-center gap-2">
      <button className={control} onClick={back}>Về sơ đồ bàn</button>
      <h2 className="flex-1 text-xl font-bold">{cashier ? "Mang đi" : "Mang đi · Thu thay"}</h2>
      <button className={control} disabled={list.isFetching} onClick={refresh}>Làm mới</button>
    </div>
    {list.isError ? <ReadError error={list.error} retry={refresh} /> : !list.data ? <p role="status">Đang tải hàng đợi…</p> : <>
      {cashier && <button className={control} disabled={list.isFetching} onClick={() => select("new")}>
        {unresolved(null) ? "Kiểm tra đơn chưa rõ kết quả" : "Tạo đơn mang đi"}
      </button>}
      {!list.data.length && <p>{cashier ? "Chưa có đơn mang đi tại quầy." : "Không có đơn chờ thu thay."}</p>}
      {list.data.map(row => <button key={row.orderId} disabled={list.isFetching} onClick={() => select(row)}
        className="min-h-12 rounded-lg border bg-white p-4 text-left">
        <strong className="text-xl">#{row.queueNo}</strong>
        <span className="block break-all">{shortCode(row.orderId)}</span>
        {cashier && <Pickup row={row} />}
      </button>)}
    </>}
    {selected && <OrderModal table={{ id: null, name: "Mang đi", area: selected === "new" ? "Đơn mới" : "#" + selected.queueNo,
      orderId: selected === "new" ? undefined : selected.orderId, status: selected === "new" ? "AVAILABLE" : "OCCUPIED", locked: false }}
      onClose={() => { select(undefined); refresh(); }} onTableUpdate={refresh} />}
  </section>;
}
