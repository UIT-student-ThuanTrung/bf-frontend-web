import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useOutletContext } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  BellOff,
  Check,
  ChevronRight,
  ChevronsRight,
  Clock,
  History,
  LogOut,
  Printer,
  RefreshCw,
  RotateCcw,
  Settings,
  UtensilsCrossed,
  X,
  XCircle,
} from "lucide-react";
import {
  acknowledgeItemAlert,
  advanceItemStatus,
  enqueueCupLabelsPrint,
  isDishAvailable,
  listKitchenTickets,
  listMyStations,
  listPrepAreaDishesStatus,
  markDishOutOfStock,
  resumeDish,
  sendStationHeartbeat,
  serveKitchenItem,
  syncStationTickets,
  ticketLocation,
  undoItemStatus,
  type KitchenTicketItemResponse,
  type KitchenTicketResponse,
} from "@/features/kds/api/kds-api";
import { KdsDishAvailabilityModal } from "@/features/kds/components/KdsDishAvailabilityModal";
import type { KdsLayoutContext } from "@/features/kds/KdsLayout";
import { ChangeNotice } from "@/features/kds/ChangeNotice";
import { ApiError } from "@/shared/api/client";
import { useSession } from "@/shared/auth/useSession";
import { Button } from "@/shared/ui/Button";

type PendingViewTab = "priority" | "by-dish" | "by-table";

interface FlatTicketItem {
  ticket: KitchenTicketResponse;
  item: KitchenTicketItemResponse;
  location: string;
  waitMinutes: number;
}

function servingLocation(ticket: KitchenTicketResponse, item: KitchenTicketItemResponse, fallback: string) {
  return ticket.orderType === "TAKEAWAY" ? fallback : item.servingTableName?.trim() || fallback;
}

function ticketHeadingLocation(ticket: KitchenTicketResponse, fallback: string) {
  const destinations = new Set(
    ticket.items
      .filter((item) => item.status !== "SERVED" && item.status !== "CANCELLED")
      .map((item) => servingLocation(ticket, item, fallback)),
  );
  if (destinations.size > 1) return "Nhiều bàn";
  return destinations.values().next().value ?? fallback;
}

function computeWaitMinutes(receivedAt?: string): number {
  if (!receivedAt) return 0;
  const diff = Date.now() - new Date(receivedAt).getTime();
  return Math.max(0, Math.floor(diff / 60000));
}

function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // AudioContext may be blocked before user interaction
  }
}

function waitTimeBadgeClass(minutes: number): string {
  if (minutes >= 15) return "bg-red-100 text-red-700 border-red-200";
  if (minutes >= 10) return "bg-amber-100 text-amber-800 border-amber-200";
  return "bg-slate-100 text-slate-600 border-slate-200";
}

/**
 * KDS Bếp / Pha Chế — Giao diện 2 cột phong cách KiotViet (Chờ chế biến | Đã xong / Chờ cung ứng).
 */
export function KitchenPage() {
  const queryClient = useQueryClient();
  const session = useSession();
  const layoutCtx = useOutletContext<KdsLayoutContext | undefined>();

  const [selectedStationId, setSelectedStationId] = useState<string>("");
  const [pendingTab, setPendingTab] = useState<PendingViewTab>("priority");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showOutOfStockModal, setShowOutOfStockModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [, setTick] = useState(0);

  const prevPendingIdsRef = useRef<Set<string> | null>(null);

  const isManagerOrOwner = session?.claims.role === "OWNER" || session?.claims.role === "MANAGER";

  const stationsQuery = useQuery({
    queryKey: ["kitchen", "my-stations"],
    queryFn: () => listMyStations(),
  });

  const stations = stationsQuery.data ?? [];
  const activeStation = stations.find((s) => s.id === selectedStationId) ?? stations[0] ?? null;

  const ticketsQuery = useQuery({
    queryKey: ["kitchen", "tickets", activeStation?.id],
    enabled: !!activeStation && !stationsQuery.isError,
    queryFn: () => listKitchenTickets(activeStation?.id),
    refetchInterval: 8000,
  });

  const dishesStatusQuery = useQuery({
    queryKey: ["kitchen", "dishes-status", activeStation?.id],
    queryFn: () => listPrepAreaDishesStatus(activeStation!.id),
    enabled: Boolean(activeStation?.id),
    refetchInterval: showOutOfStockModal ? 15000 : 60000,
  });

  // Update waiting timers every 30s
  useEffect(() => {
    const t = window.setInterval(() => setTick((n) => n + 1), 30000);
    return () => window.clearInterval(t);
  }, []);

  // Station heartbeat
  useEffect(() => {
    if (!activeStation?.id) return;
    const stationId = activeStation.id;
    const send = () => void sendStationHeartbeat(stationId, "web-kds").catch(() => undefined);
    send();
    const interval = window.setInterval(send, 30000);
    return () => window.clearInterval(interval);
  }, [activeStation?.id]);

  const tickets = useMemo(() => ticketsQuery.data ?? [], [ticketsQuery.data]);
  const dishes = useMemo(() => dishesStatusQuery.data ?? [], [dishesStatusQuery.data]);
  const outOfStockCount = useMemo(() => dishes.filter((d) => !isDishAvailable(d)).length, [dishes]);

  // Flatten items into KiotViet buckets: Pending (QUEUED/IN_PROGRESS/unack CANCELLED), Ready (DONE), History (SERVED/ack CANCELLED)
  const { pendingItems, readyItems, servedItems, activeTicketsForTableView } = useMemo(() => {
    const pending: FlatTicketItem[] = [];
    const ready: FlatTicketItem[] = [];
    const served: FlatTicketItem[] = [];
    const activeTicketList: KitchenTicketResponse[] = [];

    for (const ticket of tickets) {
      const fallbackLocation = ticketLocation(ticket);
      const waitMinutes = computeWaitMinutes(ticket.receivedAt);
      let hasPendingInTicket = false;

      for (const item of ticket.items) {
        const location = servingLocation(ticket, item, fallbackLocation);
        const entry: FlatTicketItem = { ticket, item, location, waitMinutes };
        const isUnackCancel = item.status === "CANCELLED" && !item.alertAcknowledgedAt;

        if (item.status === "QUEUED" || item.status === "IN_PROGRESS" || isUnackCancel) {
          pending.push(entry);
          hasPendingInTicket = true;
        } else if (item.status === "DONE") {
          ready.push(entry);
        } else {
          served.push(entry);
        }
      }

      if (hasPendingInTicket) {
        activeTicketList.push(ticket);
      }
    }

    // Sort pending: unacknowledged alerts first, then oldest FIFO
    pending.sort((a, b) => {
      const aAlert = (a.item.modified || a.item.status === "CANCELLED") && !a.item.alertAcknowledgedAt ? 1 : 0;
      const bAlert = (b.item.modified || b.item.status === "CANCELLED") && !b.item.alertAcknowledgedAt ? 1 : 0;
      if (aAlert !== bAlert) return bAlert - aAlert;
      return b.waitMinutes - a.waitMinutes;
    });

    return {
      pendingItems: pending,
      readyItems: ready,
      servedItems: served,
      activeTicketsForTableView: activeTicketList,
    };
  }, [tickets]);

  // Group pending items by dish for KiotViet "Theo món" tab
  const groupedByDish = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        productName: string;
        variantName?: string | null;
        note?: string | null;
        totalQty: number;
        entries: FlatTicketItem[];
      }
    >();

    for (const entry of pendingItems) {
      if (entry.item.status === "CANCELLED") continue;
      const key = `${entry.item.productName}|${entry.item.variantName ?? ""}|${entry.item.note ?? ""}`;
      const existing = map.get(key);
      if (existing) {
        existing.totalQty += entry.item.quantity;
        existing.entries.push(entry);
      } else {
        map.set(key, {
          key,
          productName: entry.item.productName,
          variantName: entry.item.variantName,
          note: entry.item.note,
          totalQty: entry.item.quantity,
          entries: [entry],
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => b.totalQty - a.totalQty);
  }, [pendingItems]);

  // Play chime when genuinely new pending items arrive
  useEffect(() => {
    const currentIds = new Set(pendingItems.map((e) => e.item.id));
    if (prevPendingIdsRef.current !== null && soundEnabled) {
      for (const id of currentIds) {
        if (!prevPendingIdsRef.current.has(id)) {
          playNotificationChime();
          break;
        }
      }
    }
    prevPendingIdsRef.current = currentIds;
  }, [pendingItems, soundEnabled]);

  function flashNotice(msg: string) {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3000);
  }

  const invalidateTickets = () => void queryClient.invalidateQueries({ queryKey: ["kitchen", "tickets"] });

  const advanceOneStepMut = useMutation({
    mutationFn: (item: KitchenTicketItemResponse) =>
      item.status === "DONE" ? serveKitchenItem(item.id) : advanceItemStatus(item.id),
    onSuccess: invalidateTickets,
    onError: (err) => flashNotice(err instanceof ApiError ? err.message : "Không thể cập nhật trạng thái món."),
  });

  const finishImmediatelyMut = useMutation({
    mutationFn: async (item: KitchenTicketItemResponse) => {
      if (item.status === "QUEUED") {
        await advanceItemStatus(item.id);
        return advanceItemStatus(item.id);
      }
      if (item.status === "IN_PROGRESS") {
        return advanceItemStatus(item.id);
      }
      return serveKitchenItem(item.id);
    },
    onSuccess: invalidateTickets,
    onError: (err) => flashNotice(err instanceof ApiError ? err.message : "Không thể hoàn tất nhanh món."),
  });

  const serveAllMut = useMutation({
    mutationFn: async (items: KitchenTicketItemResponse[]) => {
      for (const it of items) {
        await serveKitchenItem(it.id);
      }
    },
    onSuccess: () => {
      invalidateTickets();
      flashNotice("Đã chuyển toàn bộ món xong sang Đã phục vụ.");
    },
    onError: (err) => flashNotice(err instanceof ApiError ? err.message : "Không thể ra tất cả món."),
  });

  const undoMut = useMutation({
    mutationFn: undoItemStatus,
    onSuccess: invalidateTickets,
    onError: (err) => flashNotice(err instanceof ApiError ? err.message : "Hết thời gian hoàn tác (30s)."),
  });

  const ackMut = useMutation({
    mutationFn: acknowledgeItemAlert,
    onSuccess: invalidateTickets,
  });

  const toggleDishMut = useMutation({
    mutationFn: ({
      productId,
      available,
      reasonCode,
      reasonDetail,
    }: {
      productId: string;
      available: boolean;
      reasonCode: "OUT_OF_STOCK" | "EQUIPMENT" | "OVERLOAD" | "OTHER";
      reasonDetail: string;
    }) => (available ? markDishOutOfStock(productId, reasonDetail, reasonCode) : resumeDish(productId)),
    onSuccess: (_, vars) => {
      void queryClient.invalidateQueries({ queryKey: ["kitchen", "dishes-status"] });
      flashNotice(vars.available ? "Đã báo tạm hết món và đồng bộ sang POS." : "Đã mở bán lại món.");
    },
    onError: (err) => flashNotice(err instanceof ApiError ? err.message : "Không thể cập nhật trạng thái món."),
  });

  async function handleSyncFifo() {
    if (!activeStation || stationsQuery.isError) return;
    try {
      await syncStationTickets(activeStation.id);
      await ticketsQuery.refetch();
      flashNotice("Đã đồng bộ phiếu mới nhất từ bếp.");
    } catch (err) {
      flashNotice(err instanceof ApiError ? err.message : "Không thể đồng bộ trạm KDS.");
    }
  }

  const isMutatingItem =
    advanceOneStepMut.isPending || finishImmediatelyMut.isPending || undoMut.isPending || serveAllMut.isPending;

  return (
    <div className="h-full flex flex-col bg-[#eef2f6]">
      <header className="grid shrink-0 grid-cols-1 items-center gap-2 border-b border-slate-700 bg-slate-950 px-3 py-2 text-white sm:px-5 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-400 text-slate-950">
            <UtensilsCrossed aria-hidden="true" className="h-5 w-5" />
          </div>

          <div className="shrink-0">
            <h1 className="font-bold leading-tight">Bếp &amp; Bar</h1>
            <p className={stationsQuery.isError || ticketsQuery.isError ? "text-xs text-rose-300" : "text-xs text-slate-300"}>
              {stationsQuery.isError ? "Lỗi tải danh sách trạm"
                : stationsQuery.isPending ? "Đang tải trạm…"
                : ticketsQuery.isError ? "Lỗi đồng bộ phiếu"
                : ticketsQuery.isFetching ? "Đang đồng bộ phiếu…"
                : activeStation ? "Đồng bộ mỗi 8 giây" : "Chưa có trạm"}
            </p>
          </div>

          {!stationsQuery.isError && stations.length > 0 && (
            <div role="group" aria-label="Trạm chế biến" className="flex w-full min-w-0 items-center gap-1 overflow-x-auto rounded-lg bg-slate-800 p-1 lg:w-auto lg:flex-1">
              {stations.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  aria-pressed={st.id === activeStation?.id}
                  onClick={() => setSelectedStationId(st.id)}
                  className={`min-h-11 shrink-0 rounded-md px-3 text-sm font-semibold transition-colors ${
                    st.id === activeStation?.id
                      ? "bg-amber-100 text-amber-950"
                      : "text-slate-100 hover:bg-white/10"
                  }`}
                >
                  {st.areaName}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 [&_button]:min-h-11 [&_button]:min-w-11 [&_button]:justify-center [&_a]:min-h-11 [&_a]:min-w-11 [&_a]:justify-center">
          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            aria-label="Chuông khi có món mới"
            aria-pressed={soundEnabled}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              soundEnabled ? "bg-white/15 text-white hover:bg-white/25" : "bg-slate-900/40 text-blue-200 hover:bg-slate-900/60"
            }`}
            title="Bật / Tắt chuông khi có món mới"
          >
            {soundEnabled ? <Bell className="w-3.5 h-3.5 text-amber-300" /> : <BellOff className="w-3.5 h-3.5" />}
            <span className="hidden md:inline">{soundEnabled ? "Chuông: Bật" : "Chuông: Tắt"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHistoryModal(true)}
            aria-label={"Đã ra món " + servedItems.length}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold transition-colors"
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Đã ra món</span>
            <span className="rounded-full bg-white/25 px-1.5 py-0.2 text-[11px]">{servedItems.length}</span>
          </button>

          <button
            type="button"
            disabled={!activeStation || stationsQuery.isError}
            onClick={() => setShowOutOfStockModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-xs font-semibold transition-colors shadow-sm"
          >
            <XCircle className="w-3.5 h-3.5" />
            <span>Báo hết món</span>
            {outOfStockCount > 0 && (
              <span className="rounded-full bg-white text-red-700 px-1.5 text-[11px] font-bold">{outOfStockCount}</span>
            )}
          </button>

          <button
            type="button"
            disabled={!activeStation || stationsQuery.isError}
            onClick={() => void handleSyncFifo()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold transition-colors"
            aria-label="Đồng bộ phiếu mới nhất"
            title="Đồng bộ phiếu mới nhất"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${ticketsQuery.isFetching ? "animate-spin" : ""}`} />
          </button>

          {isManagerOrOwner && (
            <Link
              to="/admin/kitchen-stations"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold transition-colors"
              title="Về trang Cấu hình Trạm KDS"
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Cấu hình</span>
            </Link>
          )}

          {layoutCtx && (
            <button
              type="button"
              disabled={layoutCtx.loggingOut}
              onClick={() => void layoutCtx.logout()}
              aria-label="Đăng xuất / Đổi nhân viên"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/40 hover:bg-slate-900/65 text-xs font-semibold text-blue-100 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Đổi nhân viên</span>
            </button>
          )}
        </div>
      </header>

      {notice && (
        <div className="bg-blue-600 text-white text-xs font-medium px-4 py-1.5 flex items-center justify-between shrink-0">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="hover:opacity-80">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {stationsQuery.isPending ? (
        <p role="status" className="p-6 text-sm text-slate-600">Đang tải danh sách trạm…</p>
      ) : stationsQuery.isError ? (
        <div className="space-y-2 p-6" role="alert">
          <p className="text-sm font-medium text-red-700">Không tải được danh sách trạm chế biến.</p>
          <Button disabled={stationsQuery.isFetching} onClick={() => void stationsQuery.refetch()}>
            Tải lại danh sách trạm
          </Button>
        </div>
      ) : !activeStation ? (
        <p role="status" className="p-6 text-sm text-slate-600">
          Chưa có trạm chế biến được phép sử dụng. Nhờ quản lý kiểm tra phân công.
        </p>
      ) : ticketsQuery.isLoading ? (
        <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
          Đang tải phiếu chế biến...
        </div>
      ) : ticketsQuery.isError ? (
        <div className="p-6 space-y-2" role="alert">
          <p className="text-sm font-medium text-red-700">
            Chưa xác minh được trạng thái phiếu. Tải lại trước khi tiếp tục chế biến.
          </p>
          <Button disabled={ticketsQuery.isFetching} onClick={() => void ticketsQuery.refetch()}>
            Tải lại phiếu
          </Button>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto p-3 lg:grid-cols-2 lg:overflow-hidden [&>section]:min-h-72 lg:[&>section]:min-h-0">
          {/* LEFT COLUMN: Chờ chế biến */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col min-h-0 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">Chờ chế biến</h2>
                <span className="rounded-full bg-[#0052a3] text-white px-2.5 py-0.5 text-xs font-bold">
                  {pendingItems.length}
                </span>
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setPendingTab("priority")}
                  className={`px-3 py-1 rounded-md transition-colors ${
                    pendingTab === "priority" ? "bg-[#0052a3] text-white" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Ưu tiên
                </button>
                <button
                  type="button"
                  onClick={() => setPendingTab("by-dish")}
                  className={`px-3 py-1 rounded-md transition-colors ${
                    pendingTab === "by-dish" ? "bg-[#0052a3] text-white" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Theo món
                </button>
                <button
                  type="button"
                  onClick={() => setPendingTab("by-table")}
                  className={`px-3 py-1 rounded-md transition-colors ${
                    pendingTab === "by-table" ? "bg-[#0052a3] text-white" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Theo phòng/bàn
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {pendingItems.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center p-10 text-center text-slate-400 space-y-2">
                  <UtensilsCrossed className="w-10 h-10 opacity-30" />
                  <p className="text-sm font-semibold text-slate-600">Không còn món nào chờ chế biến</p>
                  <p className="text-xs">Đơn mới từ POS sẽ tự động hiện ngay tại đây.</p>
                </div>
              ) : pendingTab === "priority" ? (
                pendingItems.map(({ ticket, item, location, waitMinutes }) => {
                  const needsAck = (item.modified || item.status === "CANCELLED") && !item.alertAcknowledgedAt;
                  return (
                    <div
                      key={item.id}
                      className={`px-4 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                        needsAck
                          ? "bg-red-50/80 border-l-4 border-l-red-500"
                          : item.status === "IN_PROGRESS"
                            ? "bg-amber-50/50 border-l-4 border-l-amber-400"
                            : "hover:bg-slate-50/70"
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <ChangeNotice item={item} />
                        <div className="flex items-center gap-2.5">
                          <span className="inline-flex items-center justify-center min-w-[34px] h-7 px-2 rounded-lg bg-blue-100 text-[#00468c] font-extrabold text-sm">
                            {item.quantity}
                          </span>
                          <span className="text-base font-bold text-slate-900 truncate">
                            {item.productName}
                            {item.variantName ? (
                              <span className="text-slate-500 font-semibold text-sm"> ({item.variantName})</span>
                            ) : null}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 pl-[44px]">
                          <span className="font-semibold text-slate-700">{location}</span>
                          <span>•</span>
                          <span className="font-mono">{ticket.orderCode}</span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${waitTimeBadgeClass(waitMinutes)}`}
                          >
                            <Clock className="w-3 h-3" /> {waitMinutes}p
                          </span>
                          {item.status === "IN_PROGRESS" && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                              Đang nấu
                            </span>
                          )}
                        </div>

                        {item.note && (
                          <p className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-1 ml-[44px] inline-block">
                            Ghi chú: {item.note}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {needsAck && (
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={ackMut.isPending}
                            onClick={() => ackMut.mutate(item.id)}
                          >
                            Xác nhận
                          </Button>
                        )}

                        {item.status !== "CANCELLED" && (
                          <>
                            {item.canUndo && (
                              <button
                                type="button"
                                disabled={isMutatingItem}
                                onClick={() => undoMut.mutate(item.id)}
                                title="Hoàn tác (30s)"
                                className="h-10 w-10 rounded-full border border-slate-300 bg-white hover:bg-slate-100 text-slate-600 flex items-center justify-center transition-colors disabled:opacity-40"
                              >
                                <RotateCcw className="w-4 h-4" />
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isMutatingItem}
                              onClick={() => advanceOneStepMut.mutate(item)}
                              title={item.status === "QUEUED" ? "Bắt đầu nấu" : "Hoàn tất món"}
                              className="h-10 px-3 rounded-full border-2 border-[#0052a3] text-[#0052a3] hover:bg-blue-50 font-bold text-xs inline-flex items-center gap-1 transition-colors disabled:opacity-40"
                            >
                              <span>{item.status === "QUEUED" ? "Nấu" : "Xong"}</span>
                              <ChevronRight className="w-4 h-4" />
                            </button>

                            {item.status === "QUEUED" && (
                              <button
                                type="button"
                                disabled={isMutatingItem}
                                onClick={() => finishImmediatelyMut.mutate(item)}
                                title="Hoàn tất ngay (chuyển sang Chờ cung ứng)"
                                className="h-10 w-10 rounded-full bg-[#0052a3] hover:bg-[#003e7e] text-white flex items-center justify-center shadow-sm transition-colors disabled:opacity-40"
                              >
                                <ChevronsRight className="w-5 h-5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : pendingTab === "by-dish" ? (
                groupedByDish.map((group) => (
                  <div key={group.key} className="px-4 py-3.5 space-y-2 hover:bg-slate-50/70">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="inline-flex items-center justify-center min-w-[40px] h-9 px-2.5 rounded-xl bg-[#0052a3] text-white font-extrabold text-base">
                          {group.totalQty}
                        </span>
                        <div className="min-w-0">
                          <p className="text-base font-bold text-slate-900 truncate">
                            {group.productName}
                            {group.variantName ? (
                              <span className="text-slate-500 font-semibold text-sm"> ({group.variantName})</span>
                            ) : null}
                          </p>
                          {group.note && <p className="text-xs text-amber-700 font-medium">Ghi chú: {group.note}</p>}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isMutatingItem}
                        onClick={() => finishImmediatelyMut.mutate(group.entries[0].item)}
                        className="h-9 px-3.5 rounded-full bg-[#0052a3] hover:bg-[#003e7e] text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 disabled:opacity-40"
                      >
                        <span>Xong 1 đơn</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pl-[52px]">
                      {group.entries.map(({ item, location, waitMinutes }) => (
                        <button
                          key={item.id}
                          type="button"
                          disabled={isMutatingItem}
                          onClick={() => finishImmediatelyMut.mutate(item)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-100 text-xs font-medium text-slate-700 transition-colors"
                          title="Bấm để hoàn tất phần của bàn này"
                        >
                          <strong>{location}</strong>
                          <span>×{item.quantity}</span>
                          <span className="text-slate-400">({waitMinutes}p)</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-3 space-y-3">
                  {activeTicketsForTableView.map((ticket) => {
                    const fallbackLocation = ticketLocation(ticket);
                    const location = ticketHeadingLocation(ticket, fallbackLocation);
                    const waitMinutes = computeWaitMinutes(ticket.receivedAt);
                    const ticketPending = ticket.items.filter(
                      (i) => i.status === "QUEUED" || i.status === "IN_PROGRESS" || (i.status === "CANCELLED" && !i.alertAcknowledgedAt),
                    );
                    return (
                      <div key={ticket.id} className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm">
                        <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-slate-900">{location}</span>
                            <span className="text-xs font-mono text-slate-500">#{ticket.orderCode}</span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${waitTimeBadgeClass(waitMinutes)}`}
                            >
                              <Clock className="w-3 h-3" /> {waitMinutes}p
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void enqueueCupLabelsPrint(ticket.id).then(() => flashNotice("Đã gửi lệnh in tem ly TSPL."))
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-blue-700 hover:bg-blue-50 transition-colors"
                          >
                            <Printer className="w-3.5 h-3.5" /> In tem ly
                          </button>
                        </div>

                        <div className="divide-y divide-slate-100">
                          {ticketPending.map((item) => (
                            <div key={item.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900">
                                  <span className="text-[#0052a3] font-extrabold mr-1.5">{item.quantity}x</span>
                                  {item.productName} {item.variantName ? `(${item.variantName})` : ""}
                                </p>
                                {ticket.orderType !== "TAKEAWAY" && item.servingTableName?.trim() && (
                                  <p className="text-xs text-slate-600">{servingLocation(ticket, item, fallbackLocation)}</p>
                                )}
                                {item.note && <p className="text-xs text-amber-700">Ghi chú: {item.note}</p>}
                              </div>
                              {item.status !== "CANCELLED" && (
                                <button
                                  type="button"
                                  disabled={isMutatingItem}
                                  onClick={() => finishImmediatelyMut.mutate(item)}
                                  className="h-8 px-3 rounded-full bg-[#0052a3] hover:bg-[#003e7e] text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 disabled:opacity-40"
                                >
                                  Xong <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* RIGHT COLUMN: Đã xong / Chờ cung ứng */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col min-h-0 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-emerald-50/70 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-emerald-950">Đã xong / Chờ cung ứng</h2>
                <span className="rounded-full bg-emerald-600 text-white px-2.5 py-0.5 text-xs font-bold">
                  {readyItems.length}
                </span>
              </div>

              {readyItems.length > 0 && (
                <button
                  type="button"
                  disabled={isMutatingItem}
                  onClick={() => serveAllMut.mutate(readyItems.map((e) => e.item))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-40"
                >
                  <span>Ra tất cả</span>
                  <ChevronsRight className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {readyItems.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center p-10 text-center text-slate-400 space-y-2">
                  <Check className="w-10 h-10 opacity-30" />
                  <p className="text-sm font-semibold text-slate-600">Chưa có món nào chờ cung ứng</p>
                  <p className="text-xs">Món hoàn tất bên cột trái sẽ xuất hiện tại đây để phục vụ bưng ra bàn.</p>
                </div>
              ) : (
                readyItems.map(({ ticket, item, location }) => (
                  <div
                    key={item.id}
                    className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-emerald-50/30 transition-colors"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex items-center justify-center min-w-[34px] h-7 px-2 rounded-lg bg-emerald-100 text-emerald-800 font-extrabold text-sm">
                          {item.quantity}
                        </span>
                        <span className="text-base font-bold text-slate-900 truncate">
                          {item.productName}
                          {item.variantName ? (
                            <span className="text-slate-500 font-semibold text-sm"> ({item.variantName})</span>
                          ) : null}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 pl-[44px]">
                        <span className="font-semibold text-slate-700">{location}</span>
                        <span>•</span>
                        <span className="font-mono">{ticket.orderCode}</span>
                        {item.prepDurationSeconds != null && (
                          <span className="text-emerald-700 font-semibold">
                            • Chế biến: {item.prepDurationSeconds}s
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.canUndo && (
                        <button
                          type="button"
                          disabled={isMutatingItem}
                          onClick={() => undoMut.mutate(item.id)}
                          title="Hoàn tác về Đang nấu"
                          className="h-10 w-10 rounded-full border border-slate-300 bg-white hover:bg-slate-100 text-slate-600 flex items-center justify-center transition-colors disabled:opacity-40"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isMutatingItem}
                        onClick={() => advanceOneStepMut.mutate(item)}
                        className="h-10 px-4 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-1 shadow-sm transition-colors disabled:opacity-40"
                      >
                        <span>Ra món</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* Out-of-stock / Resume Modal (US-12) */}
      {showOutOfStockModal && activeStation && (
        <KdsDishAvailabilityModal
          stationName={activeStation.areaName}
          dishes={dishes}
          isLoading={dishesStatusQuery.isLoading}
          isUpdating={toggleDishMut.isPending}
          onToggle={(params) => toggleDishMut.mutate(params)}
          onClose={() => setShowOutOfStockModal(false)}
        />
      )}

      {/* Served History Modal */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold">Lịch sử món đã ra bàn ({servedItems.length})</h2>
                <p className="text-xs text-slate-300">Các món đã chuyển sang SERVED / đã hủy xác nhận</p>
              </div>
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {servedItems.length === 0 ? (
                <p className="text-sm text-slate-500 py-10 text-center">Chưa có món nào trong lịch sử.</p>
              ) : (
                servedItems.map(({ ticket, item, location }) => (
                  <div key={item.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 text-sm">
                        {item.quantity}x {item.productName} {item.variantName ? `(${item.variantName})` : ""}
                      </p>
                      <p className="text-slate-500">
                        {location} • {ticket.orderCode}
                        {item.prepDurationSeconds != null ? ` • Chế biến: ${item.prepDurationSeconds}s` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          item.status === "CANCELLED"
                            ? "bg-red-100 text-red-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {item.status === "CANCELLED" ? "Đã hủy" : "Đã phục vụ"}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void enqueueCupLabelsPrint(ticket.id).then(() => flashNotice("Đã gửi lệnh in lại tem ly."))
                        }
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                        title="In lại tem ly"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <Button variant="secondary" onClick={() => setShowHistoryModal(false)}>
                Đóng
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
