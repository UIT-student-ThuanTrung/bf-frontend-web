import { KitchenAccount } from "../KitchenAccount";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { MessageBox } from "@/shared/ui/MessageBox";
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
import { KdsDishAvailabilityModal, type KdsDishToggleParams } from "@/features/kds/components/KdsDishAvailabilityModal";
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
  waitMinutes: number | null;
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

function computeWaitMinutes(receivedAt: string | undefined, now: number): number | null {
  const timestamp = receivedAt ? Date.parse(receivedAt) : NaN;
  return Number.isFinite(timestamp) ? Math.max(0, Math.floor((now - timestamp) / 60000)) : null;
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

const cupLabelHelp = "In một tem cho mỗi phần trong phiếu, kèm tên món, tùy chọn và ghi chú để dán lên ly hoặc hộp.";

function WaitTimeBadge({ minutes }: { minutes: number | null }) {
  const tooltipId = useId();
  return <span className="group relative inline-flex">
    <button type="button" aria-describedby={tooltipId}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${waitTimeBadgeClass(minutes ?? 0)}`}>
      <Clock aria-hidden="true" className="h-3 w-3" /> {minutes === null ? "Chưa rõ giờ nhận" : `Nhận ${minutes} phút trước`}
    </button>
    <span id={tooltipId} role="tooltip" className="pointer-events-none absolute left-0 top-full z-20 mt-1 hidden w-44 rounded-md bg-slate-900 px-2 py-1.5 text-left text-xs font-normal text-white group-hover:block group-focus-within:block">
      {minutes === null ? "Chưa có giờ nhận phiếu." : "Số phút kể từ khi trạm nhận phiếu chế biến."}
    </span>
  </span>;
}

function finishHint(quantity: number) {
  return `Chuyển cả ${quantity} phần của dòng món này sang Chờ cung ứng.`;
}

const historyDate = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh",
});

function historyTime(item: KitchenTicketItemResponse) {
  const timestamp = item.status === "CANCELLED" ? item.cancelledAt ?? item.alertAcknowledgedAt : item.servedAt;
  const time = timestamp ? Date.parse(timestamp) : NaN;
  return Number.isFinite(time) ? time : 0;
}

function formatPrepDuration(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const remaining = total % 60;
  if (total === 0) return "0 phút";
  if (minutes === 0) return "Dưới 1 phút";
  return remaining ? `${minutes} phút ${remaining} giây` : `${minutes} phút`;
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
  const [clock, setClock] = useState(() => Date.now());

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
    const t = window.setInterval(() => setClock(Date.now()), 30000);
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

  const tickets = useMemo(() => (ticketsQuery.data ?? []).filter(ticket =>
    !ticket.items.some(item => item.serviceMode === "MANUAL" || item.serviceMode === "PRINTER")), [ticketsQuery.data]);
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
      const waitMinutes = computeWaitMinutes(ticket.receivedAt, clock);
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
      return (b.waitMinutes ?? 0) - (a.waitMinutes ?? 0);
    });

    return {
      pendingItems: pending,
      readyItems: ready,
      servedItems: served.sort((a, b) => historyTime(b.item) - historyTime(a.item)),
      activeTicketsForTableView: activeTicketList,
    };
  }, [tickets, clock]);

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

  const printLabels = useMutation({
    mutationFn: enqueueCupLabelsPrint,
    onSuccess: (job) => {
      if (job.status === "PRINTED") flashNotice("Máy in đã báo in tem thành công.");
      else if (job.status === "FAILED" || job.status === "CANCELLED") {
        flashNotice(job.errorMessage || "Lệnh in tem chưa hoàn tất. Kiểm tra máy in.");
      } else if (!job.printerId) {
        flashNotice("Đã tạo lệnh in tem. Chưa tìm thấy máy in phù hợp cho trạm.");
      } else {
        flashNotice("Đã gửi lệnh in tem. Chờ máy in xử lý.");
      }
    },
    onError: (error) => flashNotice(error instanceof ApiError ? error.message : "Không gửi được lệnh in tem."),
  });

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

  const [dishModalFeedback, setDishModalFeedback] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [updatingDishId, setUpdatingDishId] = useState<string | null>(null);

  const toggleDishMut = useMutation({
    mutationFn: (params: KdsDishToggleParams) => {
      setUpdatingDishId(params.productId);
      setDishModalFeedback(null);
      return params.available
        ? markDishOutOfStock(params.productId, params.reasonDetail, params.reasonCode, {
            autoResumeOnNewDay: params.autoResumeOnNewDay,
            customResumeTime: params.customResumeTime,
          })
        : resumeDish(params.productId);
    },
    onSuccess: (result, vars) => {
      setUpdatingDishId(null);
      void queryClient.invalidateQueries({ queryKey: ["kitchen", "dishes-status"] });
      const affected = result?.affectedDraftOrdersCount;
      const msg = vars.available
        ? affected && affected > 0
          ? `Đã báo tạm hết món và đồng bộ sang POS (${affected} đơn nháp bị ảnh hưởng).`
          : "Đã báo tạm hết món và đồng bộ sang POS."
        : "Đã mở bán lại món và đồng bộ sang POS.";
      setDishModalFeedback({ tone: "success", text: msg });
      flashNotice(msg);
    },
    onError: (err) => {
      setUpdatingDishId(null);
      const msg = err instanceof ApiError ? err.message : "Không thể cập nhật trạng thái món.";
      setDishModalFeedback({ tone: "error", text: msg });
      flashNotice(msg);
    },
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
      <header className="grid shrink-0 grid-cols-1 items-center gap-2 border-b border-slate-700 bg-slate-950 px-3 py-2 text-white sm:px-5 xl:grid-cols-[minmax(0,1fr)_auto]">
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

          {!stationsQuery.isError && stations.length === 1 && (
            <button
              type="button"
              aria-pressed="true"
              aria-label={stations[0].areaName}
              onClick={() => setSelectedStationId(stations[0].id)}
              title={`Trạm chế biến hiện tại: ${stations[0].areaName}`}
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-amber-300/35 bg-amber-100/15 px-3 py-1.5 text-sm font-semibold text-amber-100"
            >
              <span className="text-xs font-medium text-amber-200/80" aria-hidden="true">Trạm:</span>
              <span>{stations[0].areaName}</span>
            </button>
          )}

          {!stationsQuery.isError && stations.length > 1 && (
            <div role="group" aria-label="Trạm chế biến" className="flex w-fit max-w-full min-w-0 items-center gap-1 overflow-x-auto rounded-lg bg-slate-800 p-1">
              {stations.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  aria-pressed={st.id === activeStation?.id}
                  onClick={() => setSelectedStationId(st.id)}
                  className={`min-h-10 shrink-0 rounded-md px-3 text-sm font-semibold transition-colors ${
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
            <span className="hidden lg:inline">{soundEnabled ? "Chuông: Bật" : "Chuông: Tắt"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHistoryModal(true)}
            aria-label={"Đã ra món " + servedItems.length}
            title="Xem lại món đã phục vụ và các món hủy đã xác nhận"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold transition-colors"
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Đã ra món</span>
            <span className="rounded-full bg-white/25 px-1.5 py-0.2 text-[11px]">{servedItems.length}</span>
          </button>

          <button
            type="button"
            disabled={!activeStation || stationsQuery.isError}
            onClick={() => setShowOutOfStockModal(true)}
            title="Tạm ngừng nhận món này từ POS hoặc mở bán lại"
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

          {layoutCtx && <KitchenAccount {...layoutCtx} />}
        </div>
      </header>

      {notice && <MessageBox onDismiss={() => setNotice(null)}>{notice}</MessageBox>}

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
                <span title="Số dòng món đang chờ, đang nấu hoặc có hủy chưa xác nhận"
                  className="rounded-full bg-[#0052a3] text-white px-2.5 py-0.5 text-xs font-bold">
                  {pendingItems.length}
                </span>
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setPendingTab("priority")}
                  aria-pressed={pendingTab === "priority"}
                  title="Ưu tiên cảnh báo sửa, hủy và phiếu đã nhận lâu"
                  className={`px-3 py-1 rounded-md transition-colors ${
                    pendingTab === "priority" ? "bg-[#0052a3] text-white" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Ưu tiên
                </button>
                <button
                  type="button"
                  onClick={() => setPendingTab("by-dish")}
                  aria-pressed={pendingTab === "by-dish"}
                  title="Gom các dòng món giống nhau từ nhiều phiếu"
                  className={`px-3 py-1 rounded-md transition-colors ${
                    pendingTab === "by-dish" ? "bg-[#0052a3] text-white" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Theo món
                </button>
                <button
                  type="button"
                  onClick={() => setPendingTab("by-table")}
                  aria-pressed={pendingTab === "by-table"}
                  title="Xem các dòng món theo từng phiếu và bàn"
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
                  <p className="text-xs">Chỉ món đã nhấn Gửi bếp trên POS và chuyển đến trạm này mới hiện ở đây.</p>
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
                          <WaitTimeBadge minutes={waitMinutes} />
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
                                aria-label="Hoàn tác chuyển trạng thái trong 30 giây"
                                className="h-10 w-10 rounded-full border border-slate-300 bg-white hover:bg-slate-100 text-slate-600 flex items-center justify-center transition-colors disabled:opacity-40"
                              >
                                <RotateCcw className="w-4 h-4" />
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isMutatingItem}
                              onClick={() => advanceOneStepMut.mutate(item)}
                              title={item.status === "QUEUED" ? "Chuyển dòng món sang Đang nấu" : finishHint(item.quantity)}
                              className="h-10 px-3 rounded-full border-2 border-[#0052a3] text-[#0052a3] hover:bg-blue-50 font-bold text-xs inline-flex items-center gap-1 transition-colors disabled:opacity-40"
                            >
                              <span>{item.status === "QUEUED" ? "Nấu" : `Xong ${item.quantity} phần`}</span>
                              <ChevronRight className="w-4 h-4" />
                            </button>

                            {item.status === "QUEUED" && (
                              <button
                                type="button"
                                disabled={isMutatingItem}
                                onClick={() => finishImmediatelyMut.mutate(item)}
                                title={finishHint(item.quantity)}
                                aria-label={`Hoàn tất ngay ${item.quantity} phần ${item.productName}`}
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
                        title={`Hoàn tất dòng ưu tiên đầu tiên tại ${group.entries[0].location}. ${finishHint(group.entries[0].item.quantity)}`}
                        className="h-9 px-3.5 rounded-full bg-[#0052a3] hover:bg-[#003e7e] text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 disabled:opacity-40"
                      >
                        <span>Xong {group.entries[0].item.quantity} phần</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pl-[52px]">
                      {group.entries.map(({ item, location, waitMinutes }) => (
                        <span key={item.id} className="inline-flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            disabled={isMutatingItem}
                            onClick={() => finishImmediatelyMut.mutate(item)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-blue-100"
                            title={finishHint(item.quantity)}
                          >
                            <strong>{location}</strong> <span>×{item.quantity}</span>
                          </button>
                          <WaitTimeBadge minutes={waitMinutes} />
                        </span>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-3 space-y-3">
                  {activeTicketsForTableView.map((ticket) => {
                    const fallbackLocation = ticketLocation(ticket);
                    const location = ticketHeadingLocation(ticket, fallbackLocation);
                    const waitMinutes = computeWaitMinutes(ticket.receivedAt, clock);
                    const ticketPending = ticket.items.filter(
                      (i) => i.status === "QUEUED" || i.status === "IN_PROGRESS" || (i.status === "CANCELLED" && !i.alertAcknowledgedAt),
                    );
                    return (
                      <div key={ticket.id} className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3.5 py-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm text-slate-900">{location}</span>
                            <span className="text-xs font-mono text-slate-500">#{ticket.orderCode}</span>
                            <WaitTimeBadge minutes={waitMinutes} />
                          </div>
                          <button
                            type="button"
                            disabled={printLabels.isPending}
                            onClick={() => printLabels.mutate(ticket.id)}
                            title={cupLabelHelp}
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
                                  title={finishHint(item.quantity)}
                                  className="h-8 px-3 rounded-full bg-[#0052a3] hover:bg-[#003e7e] text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 disabled:opacity-40"
                                >
                                  Xong {item.quantity} phần <ChevronRight className="w-3.5 h-3.5" />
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
                <span title="Số dòng món đã làm xong đang chờ phục vụ"
                  className="rounded-full bg-emerald-600 text-white px-2.5 py-0.5 text-xs font-bold">
                  {readyItems.length}
                </span>
              </div>

              {readyItems.length > 0 && (
                <button
                  type="button"
                  disabled={isMutatingItem}
                  onClick={() => serveAllMut.mutate(readyItems.map((e) => e.item))}
                  title="Đánh dấu đã phục vụ toàn bộ các dòng món chờ cung ứng ở trạm này"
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
                          <span className="text-emerald-700 font-semibold" title="Thời gian từ lúc bắt đầu chế biến đến khi món làm xong">
                            • Chế biến: {formatPrepDuration(item.prepDurationSeconds)}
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
                        title={`Đánh dấu đã phục vụ cả ${item.quantity} phần của dòng món này`}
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

      {/* Out-of-stock / Resume Modal */}
      {showOutOfStockModal && activeStation && (
        <KdsDishAvailabilityModal
          stationName={activeStation.areaName}
          dishes={dishes}
          isLoading={dishesStatusQuery.isLoading}
          isError={dishesStatusQuery.isError}
          errorMessage={dishesStatusQuery.error instanceof ApiError ? dishesStatusQuery.error.message : null}
          isUpdating={toggleDishMut.isPending}
          updatingProductId={updatingDishId}
          feedback={dishModalFeedback}
          canConfigureStations={isManagerOrOwner}
          onRetry={() => void dishesStatusQuery.refetch()}
          onToggle={(params) => toggleDishMut.mutate(params)}
          onClose={() => {
            setDishModalFeedback(null);
            setShowOutOfStockModal(false);
          }}
        />
      )}

      {/* Served History Modal */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold">Lịch sử món đã ra bàn ({servedItems.length})</h2>
                <p className="text-xs text-slate-300">Món đã phục vụ và món hủy đã xác nhận, mới nhất ở trên</p>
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
                        <span>{location} • {ticket.orderCode}</span>
                        {" • "}{item.status === "CANCELLED" ? "Hủy" : "Ra món"}{" "}
                        {historyTime(item) ? (
                          <time dateTime={new Date(historyTime(item)).toISOString()}>
                            {historyDate.format(historyTime(item))}
                          </time>
                        ) : "chưa ghi giờ"}
                        {item.prepDurationSeconds != null && (
                          <span title="Thời gian từ lúc bắt đầu chế biến đến khi món làm xong">
                            {" • Chế biến: "}{formatPrepDuration(item.prepDurationSeconds)}
                          </span>
                        )}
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
                        disabled={printLabels.isPending}
                        onClick={() => printLabels.mutate(ticket.id)}
                        aria-label="In lại tem ly của phiếu"
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                        title={cupLabelHelp}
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
