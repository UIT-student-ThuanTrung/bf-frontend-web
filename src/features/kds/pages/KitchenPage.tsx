import { useState } from "react";
import { Clock, Check, Play, AlertCircle } from "lucide-react";
import { mockKitchenTickets } from "@/mocks/kds-tickets";
import type { KitchenTicket, KitchenTicketItem } from "@/features/kds/types";

function nextStatus(status: KitchenTicketItem["status"]): KitchenTicketItem["status"] {
  if (status === "PENDING") return "COOKING";
  return "DONE";
}

export function KitchenPage() {
  const [tickets, setTickets] = useState<KitchenTicket[]>(mockKitchenTickets);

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

  return (
    <div className="h-full p-4 overflow-x-auto flex gap-4">
      {tickets.map((ticket) => {
        const isUrgent = ticket.elapsedMinutes >= 7;

        return (
          <div
            key={ticket.id}
            className={`w-80 shrink-0 bg-slate-900 border rounded-xl flex flex-col justify-between overflow-hidden shadow-lg ${
              isUrgent ? "border-rose-500/80" : "border-slate-800"
            }`}
          >
            <div
              className={`p-3 flex items-center justify-between ${
                isUrgent ? "bg-rose-950/60 text-rose-200" : "bg-slate-800/80 text-slate-200"
              }`}
            >
              <div>
                <span className="font-extrabold text-lg text-white">{ticket.orderNumber}</span>
                <span className="ml-2 text-xs font-semibold px-2 py-0.5 rounded bg-slate-700 text-slate-300">
                  {ticket.tableName}
                </span>
              </div>
              <div className="flex items-center gap-1 text-xs font-medium">
                <Clock className="w-3.5 h-3.5" />
                <span>{ticket.elapsedMinutes} phút</span>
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

                    {item.notes && <div className="mt-1 text-xs text-rose-300/90 font-medium">Ghi chú: {item.notes}</div>}
                  </button>
                );
              })}
            </div>

            <div className="p-3 bg-slate-900 border-t border-slate-800">
              <button
                type="button"
                className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white rounded-lg font-bold text-sm shadow transition-colors"
              >
                Hoàn tất phiếu
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
