import { useState } from "react";
import { Clock, Check, Play, AlertCircle, Printer, Ban } from "lucide-react";
import { mockKitchenTickets } from "@/mocks/kds-tickets";
import type { KitchenTicket, KitchenTicketItem } from "@/features/kds/types";

function nextStatus(status: KitchenTicketItem["status"]): KitchenTicketItem["status"] {
  if (status === "PENDING") return "COOKING";
  return "DONE";
}

export function KitchenPage() {
  const [tickets, setTickets] = useState<KitchenTicket[]>(mockKitchenTickets);
  const [outOfStockItems, setOutOfStockItems] = useState<string[]>([]);

  const advanceItem = (ticketId: string, itemId: string) => {
    setTickets((prev) =>
      prev.map((ticket) => {
        if (ticket.id !== ticketId) return ticket;
        return {
          ...ticket,
          items: ticket.items.map((item) =>
            item.id === itemId ? { ...item, status: nextStatus(item.status) } : item,
          ),
        };
      }),
    );
  };

  const completeTicket = (ticketId: string) => {
    setTickets((prev) =>
      prev.map((ticket) => {
        if (ticket.id !== ticketId) return ticket;
        return {
          ...ticket,
          items: ticket.items.map((item) => ({ ...item, status: "DONE" as const })),
        };
      }),
    );
  };

  const printTicket = (ticket: KitchenTicket) => {
    alert(`[MÁY IN BẾP ESC/POS] Đang in phiếu chế biến ${ticket.orderNumber} (${ticket.tableName})...`);
  };

  const handleReportOutOfStock = () => {
    const dish = prompt("Nhập tên món cần báo tạm hết cho chi nhánh (US-12):", "Cà phê Trứng");
    if (dish && !outOfStockItems.includes(dish)) {
      setOutOfStockItems((prev) => [...prev, dish]);
      alert(`Đã báo tạm hết "${dish}"! Web POS toàn chi nhánh đã được khóa món này.`);
    }
  };

  return (
    <div className="h-full flex flex-col">
      {/* KDS Header bar */}
      <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs">
        <div className="flex items-center gap-3">
          <span className="font-extrabold text-sm text-white">KDS - KHU VỰC PHA CHẾ & BẾP</span>
          <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 font-semibold border border-emerald-800">
            {tickets.length} phiếu đang chờ
          </span>
        </div>

        <button
          type="button"
          onClick={handleReportOutOfStock}
          className="px-3 py-1.5 rounded-lg bg-rose-950 hover:bg-rose-900 text-rose-300 border border-rose-800/80 font-bold flex items-center gap-1.5 transition-colors"
        >
          <Ban className="w-3.5 h-3.5" /> Báo tạm hết món (US-12)
        </button>
      </div>

      {outOfStockItems.length > 0 && (
        <div className="bg-amber-950/60 border-b border-amber-800/50 px-4 py-1.5 text-xs text-amber-200 flex items-center gap-2">
          <span className="font-bold">Đang tạm ngưng:</span>
          {outOfStockItems.map((dish) => (
            <span key={dish} className="px-2 py-0.5 bg-rose-900/80 rounded text-rose-200 text-[11px] font-semibold">
              {dish}
            </span>
          ))}
        </div>
      )}

      {/* Ticket Grid */}
      <div className="flex-1 p-4 overflow-x-auto flex gap-4">
        {tickets.map((ticket) => {
          const isUrgent = ticket.elapsedMinutes >= 7;
          const allDone = ticket.items.every((i) => i.status === "DONE");

          return (
            <div
              key={ticket.id}
              className={`w-80 shrink-0 bg-slate-900 border rounded-xl flex flex-col justify-between overflow-hidden shadow-lg transition-all ${
                allDone ? "border-emerald-600/60 opacity-60" : isUrgent ? "border-rose-500/80" : "border-slate-800"
              }`}
            >
              <div
                className={`p-3 flex items-center justify-between ${
                  allDone
                    ? "bg-emerald-950/40 text-emerald-300"
                    : isUrgent
                    ? "bg-rose-950/60 text-rose-200"
                    : "bg-slate-800/80 text-slate-200"
                }`}
              >
                <div>
                  <span className="font-extrabold text-lg text-white">{ticket.orderNumber}</span>
                  <span className="ml-2 text-xs font-semibold px-2 py-0.5 rounded bg-slate-700 text-slate-300">
                    {ticket.tableName}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 text-xs font-medium">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{ticket.elapsedMinutes} phút</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => printTicket(ticket)}
                    className="p-1 text-slate-400 hover:text-white rounded"
                    title="In phiếu chế biến (US-31)"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-3 flex-1 overflow-y-auto space-y-2">
                {ticket.items.map((item) => {
                  const isCooking = item.status === "COOKING";
                  const isDone = item.status === "DONE";

                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => advanceItem(ticket.id, item.id)}
                      className={`w-full text-left p-3 rounded-lg border transition-all active:scale-95 ${
                        isDone
                          ? "bg-slate-800/40 border-slate-700/50 opacity-40 line-through"
                          : isCooking
                          ? "bg-amber-950/40 border-amber-500/60 text-amber-200"
                          : "bg-slate-800/80 border-slate-700 text-slate-100 hover:border-slate-600"
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="font-bold text-sm">
                          <span className="text-amber-400 mr-2 text-base">{item.quantity}x</span>
                          {item.name}
                        </div>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded uppercase">
                          {isDone ? (
                            <Check className="w-4 h-4 text-emerald-400" />
                          ) : isCooking ? (
                            <Play className="w-4 h-4 text-amber-400 fill-amber-400" />
                          ) : (
                            <AlertCircle className="w-4 h-4 text-slate-500" />
                          )}
                        </span>
                      </div>

                      {item.notes && (
                        <div className="mt-1 text-xs text-rose-300/90 font-medium">Ghi chú: {item.notes}</div>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="p-3 bg-slate-900 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => completeTicket(ticket.id)}
                  disabled={allDone}
                  className={`w-full py-2 rounded-lg font-bold text-sm shadow transition-colors ${
                    allDone
                      ? "bg-slate-800 text-slate-500 cursor-not-allowed"
                      : "bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white"
                  }`}
                >
                  {allDone ? "Đã xong toàn bộ" : "Hoàn tất phiếu"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
