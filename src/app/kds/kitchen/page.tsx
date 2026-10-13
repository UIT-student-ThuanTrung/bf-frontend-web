"use client";

import React, { useState } from "react";
import { Clock, Check, Play, AlertCircle } from "lucide-react";

interface KitchenTicket {
  id: string;
  orderNumber: string;
  tableName: string;
  elapsedMinutes: number;
  items: {
    id: string;
    name: string;
    quantity: number;
    notes?: string;
    status: "PENDING" | "COOKING" | "DONE";
  }[];
}

const sampleTickets: KitchenTicket[] = [
  {
    id: "t1",
    orderNumber: "#012",
    tableName: "Bàn 01",
    elapsedMinutes: 3,
    items: [
      { id: "i1", name: "Trà sữa Ô Long nướng", quantity: 2, notes: "50% đường, ít đá", status: "COOKING" },
      { id: "i2", name: "Trà đào cam sả", quantity: 1, notes: "Bình thường", status: "PENDING" },
    ],
  },
  {
    id: "t2",
    orderNumber: "#013",
    tableName: "Bàn 04",
    elapsedMinutes: 8,
    items: [
      { id: "i3", name: "Cà phê Muối", quantity: 2, notes: "Nhiều kem", status: "PENDING" },
      { id: "i4", name: "Bánh mì chảo đặc biệt", quantity: 1, notes: "Trứng chín", status: "PENDING" },
    ],
  },
];

export default function KdsKitchenPage() {
  const [tickets, setTickets] = useState<KitchenTicket[]>(sampleTickets);

  const updateItemStatus = (ticketId: string, itemId: string) => {
    setTickets((prev) =>
      prev.map((ticket) => {
        if (ticket.id !== ticketId) return ticket;
        return {
          ...ticket,
          items: ticket.items.map((item) => {
            if (item.id !== itemId) return item;
            const nextStatus: "PENDING" | "COOKING" | "DONE" =
              item.status === "PENDING" ? "COOKING" : item.status === "COOKING" ? "DONE" : "DONE";
            return { ...item, status: nextStatus };
          }),
        };
      })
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
            {/* Ticket Header */}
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

            {/* Ticket Items List */}
            <div className="p-3 flex-1 overflow-y-auto space-y-2">
              {ticket.items.map((item) => {
                const isCooking = item.status === "COOKING";
                const isDone = item.status === "DONE";

                return (
                  <div
                    key={item.id}
                    onClick={() => updateItemStatus(ticket.id, item.id)}
                    className={`p-3 rounded-lg border transition-all cursor-pointer active:scale-98 ${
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
                      <div className="mt-1 text-xs text-rose-300/90 font-medium">
                        Ghi chú: {item.notes}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Ticket Footer Action */}
            <div className="p-3 bg-slate-900 border-t border-slate-800">
              <button className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white rounded-lg font-bold text-sm shadow transition-colors">
                Hoàn tất phiếu
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
