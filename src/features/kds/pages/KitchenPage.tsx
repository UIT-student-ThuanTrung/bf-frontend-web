import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Printer, RefreshCw, RotateCcw, Wifi, XCircle } from "lucide-react";
import {
  acknowledgeItemAlert,
  advanceItemStatus,
  enqueueCupLabelsPrint,
  listKitchenTickets,
  ticketLocation,
  listMyStations,
  listPrepAreaDishesStatus,
  markDishOutOfStock,
  resumeDish,
  sendStationHeartbeat,
  serveKitchenItem,
  syncStationTickets,
  undoItemStatus,
  type KitchenTicketItemResponse,
} from "@/features/kds/api/kds-api";
import { ChangeNotice, lineStyle } from "../ChangeNotice";
import { ApiError } from "@/shared/api/client";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";

/**
 * Figma KDS-01, KDS-02 & KDS-03 — Màn hình Bếp Nóng / Quầy Bar (US-10, US-11, US-12, US-31), nối trực tiếp kitchen-service.
 */
export function KitchenPage() {
  const queryClient = useQueryClient();
  const [selectedStationId, setSelectedStationId] = useState<string>("");
  const [showOutOfStockModal, setShowOutOfStockModal] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const stationsQuery = useQuery({
    queryKey: ["kitchen", "my-stations"],
    queryFn: () => listMyStations(),
  });

  const stations = stationsQuery.data ?? [];
  const activeStation = stations.find((s) => s.id === selectedStationId) ?? stations[0] ?? null;

  const ticketsQuery = useQuery({
    queryKey: ["kitchen", "tickets", activeStation?.id],
    queryFn: () => listKitchenTickets(activeStation?.id),
    refetchInterval: 10000,
  });

  const dishesStatusQuery = useQuery({
    queryKey: ["kitchen", "dishes-status", activeStation?.id],
    queryFn: () => listPrepAreaDishesStatus(activeStation!.id),
    enabled: Boolean(showOutOfStockModal && activeStation?.id),
  });

  useEffect(() => {
    if (!activeStation?.id) return;
    const stationId = activeStation.id;
    const send = () => void sendStationHeartbeat(stationId, "web-kds").catch(() => undefined);
    send();
    const interval = window.setInterval(send, 30000);
    return () => window.clearInterval(interval);
  }, [activeStation?.id]);

  const invalidateTickets = () => void queryClient.invalidateQueries({ queryKey: ["kitchen", "tickets"] });

  const advanceMut = useMutation({
    mutationFn: (item: KitchenTicketItemResponse) =>
      item.status === "DONE" ? serveKitchenItem(item.id) : advanceItemStatus(item.id),
    onSuccess: invalidateTickets,
    onError: (err) => setNotice(err instanceof ApiError ? err.message : "Không thể cập nhật trạng thái món."),
  });

  const undoMut = useMutation({
    mutationFn: undoItemStatus,
    onSuccess: invalidateTickets,
    onError: (err) => setNotice(err instanceof ApiError ? err.message : "Hết thời gian Undo (30s)."),
  });

  const ackMut = useMutation({
    mutationFn: acknowledgeItemAlert,
    onSuccess: invalidateTickets,
  });

  const toggleDishMut = useMutation({
    mutationFn: ({ productId, isAvailable }: { productId: string; isAvailable: boolean }) =>
      isAvailable ? markDishOutOfStock(productId, "Hết nguyên liệu tại bếp") : resumeDish(productId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["kitchen", "dishes-status"] }),
    onError: (err) => setNotice(err instanceof ApiError ? err.message : "Không thể cập nhật trạng thái món."),
  });

  async function handleSyncFifo() {
    if (!activeStation) {
      await ticketsQuery.refetch();
      return;
    }
    try {
      await syncStationTickets(activeStation.id);
      await ticketsQuery.refetch();
      setNotice("Đã đồng bộ FIFO mới nhất từ kitchen-service.");
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : "Không thể đồng bộ trạm KDS.");
    }
  }

  const tickets = ticketsQuery.data ?? [];
  const dishes = dishesStatusQuery.data ?? [];

  return (
    <div className="min-h-full bg-[var(--color-bg-canvas,#f8fafc)] flex flex-col">
      {/* Dark KDS Top Bar */}
      <div className="bg-[#0f1729] text-white px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-lg font-semibold">
            KDS • {activeStation ? activeStation.areaName : "Chưa có trạm chế biến"}
          </h1>
          {stations.length > 0 && (
            <div className="flex bg-slate-800 rounded-lg p-0.5">
              {stations.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedStationId(st.id)}
                  className={`px-3 py-1 rounded-md text-xs font-semibold ${
                    st.id === activeStation?.id ? "bg-[var(--color-bg-primary,#0070f4)] text-white" : "text-slate-300"
                  }`}
                >
                  {st.areaName}
                </button>
              ))}
            </div>
          )}
          <Badge status="success">
            <Wifi className="w-3.5 h-3.5" /> Heartbeat Active
          </Badge>
          <Badge status="info">QĐ-11</Badge>
        </div>

        <div className="flex items-center gap-2.5">
          <Button variant="secondary" size="sm" onClick={() => void handleSyncFifo()}>
            <RefreshCw className="w-3.5 h-3.5" /> Đồng bộ lại (Sync)
          </Button>
          <Button variant="danger" size="sm" disabled={!activeStation} onClick={() => setShowOutOfStockModal(true)}>
            <XCircle className="w-3.5 h-3.5" /> Báo hết món (US-12)
          </Button>
        </div>
      </div>

      {notice && (
        <div className="bg-blue-50 text-blue-800 text-xs font-medium px-6 py-2 border-b border-blue-100">{notice}</div>
      )}

      {/* Tickets Grid */}
      {ticketsQuery.isLoading ? (
        <p className="text-sm text-slate-500 py-12 text-center">Đang tải phiếu chế biến từ kitchen-service...</p>
      ) : ticketsQuery.isError ? (
        <div className="p-6 space-y-2" role="alert">
          <p>Chưa xác minh được trạng thái phiếu. Tải lại trước khi tiếp tục chế biến.</p>
          <Button disabled={ticketsQuery.isFetching} onClick={() => void ticketsQuery.refetch()}>Tải lại phiếu</Button>
        </div>
      ) : tickets.length === 0 ? (
        <div className="m-6 bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center space-y-1">
          <p className="text-sm font-semibold text-slate-700">Hiện chưa có phiếu chế biến nào đang chờ.</p>
          <p className="text-xs text-slate-500">Khi POS gửi đơn sang bếp, phiếu sẽ tự động hiển thị theo thứ tự FIFO.</p>
        </div>
      ) : (
        <div className="p-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {tickets.map((ticket) => (
            <div
              key={ticket.id}
              className={`bg-white rounded-[var(--radius-xl,16px)] border-2 p-5 shadow-sm flex flex-col gap-3.5 ${
                ticket.hasUnacknowledgedAlert ? "border-red-400" : "border-slate-300"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    {ticketLocation(ticket)} • {ticket.orderCode}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Phiếu #{ticket.ticketNumber} • {ticket.prepAreaName}
                  </p>
                </div>
                <Badge status={ticket.status === "READY" ? "success" : "neutral"}>{ticket.status}</Badge>
              </div>

              <div className="space-y-2.5 flex-1">
                {ticket.items.map((item) => (
                  <div key={item.id} className={`border rounded-lg p-3 space-y-2 ${lineStyle(item)}`}>
                    <ChangeNotice item={item} />
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {item.quantity}x {item.productName} {item.variantName ? `(${item.variantName})` : ""}
                        </p>
                        {ticket.orderType !== "TAKEAWAY" && item.servingTableName &&
                          <p className="text-sm font-semibold">{item.servingTableName}</p>}
                        {item.note && <p className="text-xs text-slate-600">{item.note}</p>}
                        {item.prepDurationSeconds != null && (
                          <p className="text-[11px] text-emerald-700 font-medium">
                            Thời gian chế biến: {item.prepDurationSeconds}s
                          </p>
                        )}
                      </div>
                      <Badge
                        status={
                          item.status === "SERVED"
                            ? "info"
                            : item.status === "DONE"
                              ? "success"
                              : item.status === "IN_PROGRESS"
                                ? "warning"
                                : item.status === "CANCELLED"
                                  ? "danger"
                                  : "neutral"
                        }
                      >
                        {item.status}
                      </Badge>
                    </div>

                    {(item.modified || item.status === "CANCELLED") && !item.alertAcknowledgedAt && (
                      <Button size="sm" variant="danger" disabled={ackMut.isPending} onClick={() => ackMut.mutate(item.id)}>
                        Xác nhận cảnh báo hủy/sửa
                      </Button>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {item.status !== "SERVED" && item.status !== "CANCELLED" && (
                        <Button
                          size="sm"
                          variant={item.status === "QUEUED" ? "primary" : "secondary"}
                          onClick={() => advanceMut.mutate(item)}
                          className="flex-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          {item.status === "QUEUED"
                            ? "1 chạm: Bắt đầu làm"
                            : item.status === "IN_PROGRESS"
                              ? "1 chạm: Hoàn tất (DONE)"
                              : "Đã ra món (SERVED)"}
                        </Button>
                      )}
                      {item.status !== "CANCELLED" && item.canUndo && (
                        <Button size="sm" variant="secondary" onClick={() => undoMut.mutate(item.id)}>
                          <RotateCcw className="w-3.5 h-3.5" /> Undo
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void enqueueCupLabelsPrint(ticket.id).then(() => setNotice("Đã tạo lệnh in tem ly TSPL."))}
                >
                  <Printer className="w-3.5 h-3.5" /> In tem ly (TSPL)
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* KDS-03 Modal: Báo Hết Món / Mở Bán Lại (US-12) */}
      {showOutOfStockModal && activeStation && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl bg-white rounded-[var(--radius-xl,16px)] p-6 space-y-4 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-bold text-slate-900">
                Trạng thái Món tại {activeStation.areaName} (US-12)
              </h2>
              <Badge status="danger">Đồng bộ khóa bán tức thì sang Catalog &amp; POS</Badge>
            </div>

            {dishesStatusQuery.isLoading ? (
              <p className="text-sm text-slate-500 py-8 text-center">Đang tải danh sách món của trạm...</p>
            ) : dishes.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                Trạm này chưa có món ăn nào được ánh xạ.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[55vh] overflow-y-auto">
                {dishes.map((m) => (
                  <div
                    key={m.productId}
                    className={`flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border ${
                      !m.isAvailable ? "bg-red-50/70 border-red-300" : "bg-slate-50 border-slate-200"
                    }`}
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {m.productCode ? `${m.productCode} • ` : ""}
                        {m.productName}
                      </p>
                      {m.unavailableReason && <p className="text-xs text-slate-600">{m.unavailableReason}</p>}
                    </div>
                    <div className="flex items-center gap-2.5">
                      <Badge status={m.isAvailable ? "success" : "danger"}>
                        {m.isAvailable ? "Đang bán" : "TẠM HẾT"}
                      </Badge>
                      <Button
                        size="sm"
                        variant={m.isAvailable ? "danger" : "primary"}
                        disabled={toggleDishMut.isPending}
                        onClick={() => toggleDishMut.mutate({ productId: m.productId, isAvailable: m.isAvailable })}
                      >
                        {m.isAvailable ? "Báo Hết món" : "Mở bán lại"}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-2">
              <Button variant="secondary" onClick={() => setShowOutOfStockModal(false)}>
                Đóng
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
