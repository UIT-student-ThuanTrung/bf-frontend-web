import { useEffect } from "react";
import { orderDrawers } from "../api/tickets";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DiningTableResponse } from "@/features/tables/api/table-api";
import { getSessionEpoch } from "@/shared/auth/session";
import { useSession } from "@/shared/auth/useSession";
import { createStompClient } from "@/shared/realtime/stomp-client";
import { WaiterPush } from "./WaiterPush";
import { readReady } from "../api/ready";

export function WaiterReady({ tables, open, shift }: {
  shift: string;
  tables: DiningTableResponse[];
  open: (table: DiningTableResponse) => void;
}) {
  const session = useSession();
  const token = session?.claims.role === "WAITER" ? session.accessToken : undefined;
  const tenant = session?.claims.tenantId;
  const branch = session?.claims.branchId;
  const epoch = getSessionEpoch();
  const cache = useQueryClient();
  const counters = useQuery({
    queryKey: ["waiter-counters", epoch, branch, tenant, shift],
    enabled: !!token && !!tenant && !!branch && !!shift,
    queryFn: ({ signal }) => orderDrawers(signal), retry: false, gcTime: 0, refetchInterval: 15000,
  });
  const authorized = !counters.isError && !counters.isPaused && counters.data?.some(c => c.shiftId === shift);
  const visible = tables.filter(t => authorized && token && tenant && branch && t.tenantId === tenant && t.branchId === branch &&
    t.currentOrderId && (t.status === "OCCUPIED" || t.status === "BILLING"));
  const results = useQueries({ queries: visible.map(t => ({
    queryKey: ["waiter-ready", epoch, tenant, branch, shift, t.id, t.currentOrderId],
    retry: false, gcTime: 0, refetchInterval: 15000,
    queryFn: ({ signal }: { signal: AbortSignal }) => {
      if (!tenant || !branch || !t.currentOrderId || epoch !== getSessionEpoch()) throw new Error("Phiên đã thay đổi");
      return readReady(tenant, branch, t.id, t.currentOrderId, shift, signal);
    },
  })) });

  useEffect(() => {
    if (!token || !tenant || !branch) return;
    let active = true;
    let pending: ReturnType<typeof setTimeout> | undefined;
    const current = () => active && epoch === getSessionEpoch();
    const refresh = () => {
      if (!current() || pending !== undefined) return;
      pending = setTimeout(async () => {
        pending = undefined;
        if (!current()) return;
        await cache.invalidateQueries({ queryKey: ["waiter-counters", epoch, branch, tenant] });
        if (!current()) return;
        await cache.invalidateQueries({ queryKey: ["tables", "overview", epoch, tenant, branch] });
        if (current()) await cache.invalidateQueries({ queryKey: ["waiter-ready", epoch, tenant, branch] });
      }, 150);
    };
    const client = createStompClient({
      token, channel: "kitchen",
      onConnect() {
        if (!current()) return;
        client.subscribe("/topic/tenants/" + tenant + "/branches/" + branch + "/kitchen/refresh", refresh);
        refresh();
      },
    });
    client.activate();
    navigator.serviceWorker?.addEventListener("message", refresh);
    return () => { navigator.serviceWorker?.removeEventListener("message", refresh); active = false; clearTimeout(pending); void client.deactivate(); };
  }, [branch, cache, epoch, tenant, token]);

  const rows = results.flatMap((r, i) => {
    const table = visible[i];
    if (!table || r.isError || r.isPaused || !navigator.onLine) return [];
    return (r.data?.ready ?? []).map(item => (
      <button key={item.orderItemId} type="button" onClick={() => open(table)}
        className="min-h-12 break-words rounded-lg border bg-white px-3 text-left font-semibold">
        {table.tableName} · {item.name} · Cần phục vụ
      </button>
    ));
  });
  const watches = results.flatMap(r => !r.isError && !r.isPaused ? r.data?.watches ?? [] : []);
  return <>
    {authorized && <WaiterPush key={shift} watches={watches} />}
    <div role="status" aria-label="Món cần phục vụ" aria-relevant="additions"
    className={rows.length ? "grid max-h-36 shrink-0 gap-2 overflow-y-auto sm:grid-cols-2" : "sr-only"}>
    {rows}
  </div></>;
}
