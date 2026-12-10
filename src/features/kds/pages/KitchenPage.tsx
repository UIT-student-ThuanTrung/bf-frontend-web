import { useEffect, useState } from "react";
import { AlertTriangle, Check, Printer, RefreshCw, RotateCcw, Wifi, WifiOff, XCircle } from "lucide-react";
import {
  acknowledgeKdsAlert,
  sendKdsHeartbeat,
  syncKdsTickets,
  toggleKdsProductAvailability,
  undoKdsItemStatus,
  updateKdsItemStatus,
  type KdsMenuItemAvailability,
} from "@/features/kds/api/kds-api";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";

type StationId = "BEP-NONG" | "QUAY-BAR";
type ItemStatus = "PENDING" | "COOKING" | "DONE" | "SERVED";

interface EnhancedTicketItem {
  id: string;
  name: string;
  quantity: number;
  note?: string;
  status: ItemStatus;
  startedAt?: number;
  prepDurationSeconds?: number;
  canUndo?: boolean;
}

interface EnhancedTicket {
  id: string;
  fifoOrder: number;
  stationId: StationId;
  orderCode: string;
  tableName: string;
  createdAt: string;
  alertMessage?: string;
  alertAcknowledged?: boolean;
  items: EnhancedTicketItem[];
}

const INITIAL_TICKETS: EnhancedTicket[] = [
  {
    id: "tk-1",
    fifoOrder: 1,
    stationId: "BEP-NONG",
    orderCode: "ORD-0001",
    tableName: "Bàn 05",
    createdAt: "14:20",
    items: [
      { id: "it-1", name: "Phở bò tái nạm (Tô lớn)", quantity: 1, note: "Không hành, ít béo", status: "PENDING" },
      { id: "it-2", name: "Bún bò Huế đặc biệt", quantity: 1, note: "Ít cay, thêm chanh", status: "PENDING" },
    ],
  },
  {
    id: "tk-2",
    fifoOrder: 2,
    stationId: "BEP-NONG",
    orderCode: "ORD-0004",
    tableName: "Bàn 02 (Chuyển từ Bàn 01)",
    createdAt: "14:24",
    alertMessage: "Thu ngân vừa HỦY 1x Chả giò hải sản & CHUYỂN BÀN 01 → Bàn 02",
    alertAcknowledged: false,
    items: [
      {
        id: "it-3",
        name: "Cơm tấm sườn bì chả",
        quantity: 2,
        note: "Thêm mỡ hành",
        status: "COOKING",
        startedAt: Date.now() - 185000,
      },
    ],
  },
  {
    id: "tk-3",
    fifoOrder: 1,
    stationId: "QUAY-BAR",
    orderCode: "ORD-0001",
    tableName: "Bàn 05",
    createdAt: "14:20",
    items: [
      { id: "it-4", name: "Trà đào cam sả (Size L)", quantity: 2, note: "Ít đá, 70% đường", status: "COOKING", startedAt: Date.now() - 62000 },
      { id: "it-5", name: "Cà phê sữa đá Sài Gòn", quantity: 1, status: "PENDING" },
    ],
  },
];

const INITIAL_AVAILABILITY: KdsMenuItemAvailability[] = [
  { productId: "p-1", productCode: "SP001", name: "Phở bò tái nạm", stationName: "Bếp Nóng", status: "ACTIVE" },
  { productId: "p-2", productCode: "SP002", name: "Bún bò Huế đặc biệt", stationName: "Bếp Nóng", status: "ACTIVE" },
  {
    productId: "p-4",
    productCode: "SP004",
    name: "Bạc xỉu kem muối",
    stationName: "Quầy Bar",
    status: "OUT_OF_STOCK",
    updatedNote: "Đã khóa trên POS lúc 14:12 bởi Hùng",
  },
  { productId: "p-5", productCode: "SP005", name: "Trà đào cam sả", stationName: "Quầy Bar", status: "ACTIVE" },
];

/**
 * Figma KDS-01, KDS-02 & KDS-03 — Màn hình Bếp Nóng / Quầy Bar (US-10, US-11, US-12, US-31).
 */
export function KitchenPage() {
  const [station, setStation] = useState<StationId>("BEP-NONG");
  const [online, setOnline] = useState(true);
  const [fallbackPrintActive, setFallbackPrintActive] = useState(true);
  const [tickets, setTickets] = useState<EnhancedTicket[]>(INITIAL_TICKETS);
  const [showOutOfStockModal, setShowOutOfStockModal] = useState(false);
  const [menuAvailability, setMenuAvailability] = useState<KdsMenuItemAvailability[]>(INITIAL_AVAILABILITY);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (!online) return;
      void sendKdsHeartbeat(station).catch(() => undefined);
    }, 30000);
    return () => window.clearInterval(interval);
  }, [station, online]);

  const stationTickets = tickets.filter((t) => t.stationId === station);

  async function handleSyncFifo() {
    setSyncNotice("Đang đồng bộ phiếu FIFO từ kitchen-service...");
    try {
      await syncKdsTickets(station);
      setSyncNotice("Đã đồng bộ FIFO mới nhất.");
    } catch {
      setSyncNotice("Đã đồng bộ trạng thái cục bộ (FIFO #1 → #2).");
    }
    window.setTimeout(() => setSyncNotice(null), 2500);
  }

  async function handleAcknowledgeAlert(ticketId: string) {
    setTickets((prev) => prev.map((t) => (t.id === ticketId ? { ...t, alertAcknowledged: true } : t)));
    try {
      await acknowledgeKdsAlert(ticketId);
    } catch {
      // Optimistic
    }
  }

  async function handleAdvanceItem(ticketId: string, item: EnhancedTicketItem) {
    const next: ItemStatus =
      item.status === "PENDING" ? "COOKING" : item.status === "COOKING" ? "DONE" : "SERVED";
    const now = Date.now();
    const prepDurationSeconds =
      next === "DONE" && item.startedAt ? Math.max(1, Math.round((now - item.startedAt) / 1000)) : item.prepDurationSeconds;

    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticketId
          ? {
              ...t,
              items: t.items.map((it) =>
                it.id === item.id
                  ? {
                      ...it,
                      status: next,
                      startedAt: next === "COOKING" ? now : it.startedAt,
                      prepDurationSeconds,
                      canUndo: next === "COOKING" || next === "DONE",
                    }
                  : it,
              ),
            }
          : t,
      ),
    );
    try {
      await updateKdsItemStatus(item.id, next);
    } catch {
      // Optimistic
    }
  }

  async function handleUndoItem(ticketId: string, item: EnhancedTicketItem) {
    const prevStatus: ItemStatus = item.status === "DONE" ? "COOKING" : "PENDING";
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticketId
          ? {
              ...t,
              items: t.items.map((it) =>
                it.id === item.id ? { ...it, status: prevStatus, canUndo: false } : it,
              ),
            }
          : t,
      ),
    );
    try {
      await undoKdsItemStatus(item.id);
    } catch {
      // Optimistic
    }
  }

  async function handleToggleAvailability(item: KdsMenuItemAvailability) {
    const nextStatus = item.status === "ACTIVE" ? "OUT_OF_STOCK" : "ACTIVE";
    setMenuAvailability((prev) =>
      prev.map((m) =>
        m.productId === item.productId
          ? {
              ...m,
              status: nextStatus,
              updatedNote:
                nextStatus === "OUT_OF_STOCK"
                  ? `Đã khóa trên POS lúc ${new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}`
                  : undefined,
            }
          : m,
      ),
    );
    try {
      await toggleKdsProductAvailability(item.productId, nextStatus);
    } catch {
      // Optimistic
    }
  }

  return (
    <div className="min-h-full bg-[var(--color-bg-canvas,#f8fafc)] flex flex-col">
      {/* Dark KDS Top Bar (Figma KDS-01) */}
      <div className="bg-[#0f1729] text-white px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-lg font-semibold">
            KDS • {station === "BEP-NONG" ? "Trạm Bếp Nóng" : "Trạm Quầy Bar (TSPL)"}
          </h1>
          <div className="flex bg-slate-800 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setStation("BEP-NONG")}
              className={`px-3 py-1 rounded-md text-xs font-semibold ${
                station === "BEP-NONG" ? "bg-[var(--color-bg-primary,#0070f4)] text-white" : "text-slate-300"
              }`}
            >
              Bếp Nóng
            </button>
            <button
              type="button"
              onClick={() => setStation("QUAY-BAR")}
              className={`px-3 py-1 rounded-md text-xs font-semibold ${
                station === "QUAY-BAR" ? "bg-[var(--color-bg-primary,#0070f4)] text-white" : "text-slate-300"
              }`}
            >
              Quầy Bar
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setOnline((v) => !v);
              setFallbackPrintActive((v) => !v);
            }}
          >
            <Badge status={online ? "success" : "danger"}>
              {online ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {online ? "Online • Heartbeat OK" : "Offline • Đã bật In dự phòng"}
            </Badge>
          </button>
          <Badge status="info">QĐ-11: Đã cách ly trạm</Badge>
        </div>

        <div className="flex items-center gap-2.5">
          <Button variant="secondary" size="sm" onClick={() => void handleSyncFifo()}>
            <RefreshCw className="w-3.5 h-3.5" /> Đồng bộ lại (Sync)
          </Button>
          <Button variant="danger" size="sm" onClick={() => setShowOutOfStockModal(true)}>
            <XCircle className="w-3.5 h-3.5" /> Báo hết món (US-12)
          </Button>
        </div>
      </div>

      {/* Fallback Print Warning Banner */}
      {fallbackPrintActive && (
        <div className="bg-[var(--color-bg-warning-soft,#fffbeb)] border-b border-amber-200 px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-900">
          <span className="font-medium flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            Phát hiện trạm phụ mất Heartbeat — Hệ thống tự động kích hoạt In dự phòng (Fallback Print) sang máy in nhiệt.
          </span>
          <Badge status="warning">Fallback Print Active</Badge>
        </div>
      )}

      {syncNotice && (
        <div className="bg-blue-50 text-blue-800 text-xs font-medium px-6 py-2 border-b border-blue-100">
          {syncNotice}
        </div>
      )}

      {/* Tickets Grid (FIFO) */}
      <div className="p-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {stationTickets.map((ticket) => {
          const allDone = ticket.items.every((i) => i.status === "DONE" || i.status === "SERVED");
          return (
            <div
              key={ticket.id}
              className={`bg-white rounded-[var(--radius-xl,16px)] border-2 p-5 shadow-sm flex flex-col gap-3.5 ${
                ticket.alertMessage && !ticket.alertAcknowledged
                  ? "border-red-400"
                  : allDone
                    ? "border-emerald-400"
                    : "border-slate-300"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    {ticket.tableName} • {ticket.orderCode}
                  </h2>
                  <p className="text-xs text-slate-500">
                    FIFO #{ticket.fifoOrder} • Nhận lúc {ticket.createdAt}
                  </p>
                </div>
                <Badge status={allDone ? "success" : "neutral"}>{allDone ? "HOÀN TẤT" : "QUEUED"}</Badge>
              </div>

              {/* US-10 Cancel / Edit / Move Table Alert */}
              {ticket.alertMessage && !ticket.alertAcknowledged && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 space-y-2">
                  <p className="text-xs font-semibold text-red-700">{ticket.alertMessage}</p>
                  <Button size="sm" variant="danger" onClick={() => void handleAcknowledgeAlert(ticket.id)}>
                    Xác nhận đã xem (acknowledge-alert)
                  </Button>
                </div>
              )}

              {/* Items List — 1-Touch US-11 */}
              <div className="space-y-2.5 flex-1">
                {ticket.items.map((item) => (
                  <div
                    key={item.id}
                    className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {item.quantity}x {item.name}
                        </p>
                        {item.note && <p className="text-xs text-slate-600">{item.note}</p>}
                        {item.prepDurationSeconds !== undefined && (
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
                              : item.status === "COOKING"
                                ? "warning"
                                : "neutral"
                        }
                      >
                        {item.status === "PENDING"
                          ? "Chờ làm"
                          : item.status === "COOKING"
                            ? "Đang nấu"
                            : item.status === "DONE"
                              ? "Xong"
                              : "Đã ra món"}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {item.status !== "SERVED" && (
                        <Button
                          size="sm"
                          variant={item.status === "PENDING" ? "primary" : item.status === "COOKING" ? "ghost" : "secondary"}
                          onClick={() => void handleAdvanceItem(ticket.id, item)}
                          className="flex-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          {item.status === "PENDING"
                            ? "1 chạm: Bắt đầu làm"
                            : item.status === "COOKING"
                              ? "1 chạm: Hoàn tất (DONE)"
                              : "Xác nhận đã ra món (SERVED)"}
                        </Button>
                      )}
                      {item.canUndo && (
                        <Button size="sm" variant="secondary" onClick={() => void handleUndoItem(ticket.id, item)}>
                          <RotateCcw className="w-3.5 h-3.5" /> Undo
                        </Button>
                      )}
                      {station === "QUAY-BAR" && (
                        <Button size="sm" variant="secondary" onClick={() => window.print()}>
                          <Printer className="w-3.5 h-3.5" /> Tem TSPL
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* KDS-03 Modal: Báo Hết Món / Mở Bán Lại (US-12) */}
      {showOutOfStockModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl bg-white rounded-[var(--radius-xl,16px)] p-6 space-y-4 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-bold text-slate-900">
                Quản lý Trạng thái Món tại KDS (US-12)
              </h2>
              <Badge status="danger">Đồng bộ khóa bán tức thì sang Catalog &amp; POS</Badge>
            </div>

            <div className="bg-amber-50 border border-amber-300 rounded-lg px-4 py-2.5 text-xs text-slate-800">
              ⚠ Khi đầu bếp báo hết món, <code>kitchen-service</code> sẽ gọi nội bộ cập nhật <code>OUT_OF_STOCK</code>{" "}
              tại <code>catalog-service</code> theo chi nhánh và phát sự kiện khóa món realtime tới POS.
            </div>

            <div className="space-y-2.5 max-h-[55vh] overflow-y-auto">
              {menuAvailability.map((m) => (
                <div
                  key={m.productId}
                  className={`flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border ${
                    m.status === "OUT_OF_STOCK" ? "bg-red-50/70 border-red-300" : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {m.productCode} • {m.name}
                    </p>
                    <p className="text-xs text-slate-600">
                      {m.stationName} • {m.updatedNote ?? "Đang mở bán"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Badge status={m.status === "ACTIVE" ? "success" : "danger"}>
                      {m.status === "ACTIVE" ? "Còn món" : "HẾT MÓN (OUT_OF_STOCK)"}
                    </Badge>
                    <Button
                      size="sm"
                      variant={m.status === "ACTIVE" ? "danger" : "primary"}
                      onClick={() => void handleToggleAvailability(m)}
                    >
                      {m.status === "ACTIVE" ? "Báo Hết món" : "Mở bán lại"}
                    </Button>
                  </div>
                </div>
              ))}
            </div>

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
