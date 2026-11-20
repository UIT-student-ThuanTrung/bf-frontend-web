import { useState } from "react";
import { Users, Plus } from "lucide-react";
import { mockPosTables } from "@/mocks/pos-tables";
import { formatVnd } from "@/shared/lib/format";
import type { PosTable } from "@/features/pos/types";
import { OrderModal } from "@/features/pos/components/OrderModal";

export function TablesPage() {
  const [tables, setTables] = useState<PosTable[]>(mockPosTables);
  const [selectedArea, setSelectedArea] = useState<string>("Tất cả");
  const [activeTable, setActiveTable] = useState<PosTable | null>(null);
  const areas = ["Tất cả", "Tầng 1", "Phòng VIP", "Ban công"];

  const filteredTables =
    selectedArea === "Tất cả" ? tables : tables.filter((t) => t.area === selectedArea);

  const handleTableClick = (table: PosTable) => {
    if (table.status === "AVAILABLE") {
      // Mở bàn mới
      const updated: PosTable = { ...table, status: "SERVING", guestCount: 2, totalAmount: 110000 };
      setTables((prev) => prev.map((t) => (t.id === table.id ? updated : t)));
      setActiveTable(updated);
    } else {
      setActiveTable(table);
    }
  };

  const handleTableUpdate = (tableId: string, updates: Partial<PosTable>) => {
    setTables((prev) =>
      prev.map((t) => (t.id === tableId ? { ...t, ...updates } : t)),
    );
  };

  return (
    <div className="h-full flex flex-col p-4 space-y-4">
      <div className="flex items-center gap-2 overflow-x-auto pb-1 shrink-0">
        {areas.map((area) => (
          <button
            key={area}
            type="button"
            onClick={() => setSelectedArea(area)}
            className={`px-4 py-2.5 rounded-lg text-sm font-semibold transition-all whitespace-nowrap ${
              selectedArea === area ? "bg-emerald-600 text-white shadow-sm" : "bg-white text-slate-700 hover:bg-slate-200"
            }`}
          >
            {area}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
        {filteredTables.map((table) => {
          const isServing = table.status === "SERVING";
          const isReserved = table.status === "RESERVED";

          return (
            <div
              key={table.id}
              onClick={() => handleTableClick(table)}
              className={`p-4 rounded-xl border flex flex-col justify-between cursor-pointer transition-all active:scale-95 shadow-sm min-h-[140px] ${
                isServing
                  ? "bg-emerald-50 border-emerald-300 text-emerald-950"
                  : isReserved
                  ? "bg-amber-50 border-amber-300 text-amber-950"
                  : "bg-white border-slate-200 text-slate-800 hover:border-slate-300"
              }`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-bold text-base">{table.name}</h3>
                  <span className="text-[11px] text-slate-500">{table.area}</span>
                </div>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                    isServing ? "bg-emerald-600 text-white" : isReserved ? "bg-amber-500 text-white" : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {isServing ? "Đang phục vụ" : isReserved ? "Đã đặt" : "Trống"}
                </span>
              </div>

              {isServing ? (
                <div className="mt-2 text-xs">
                  <div className="flex items-center gap-1 text-slate-600">
                    <Users className="w-3.5 h-3.5" /> {table.guestCount} khách
                  </div>
                  <div className="font-bold text-emerald-700 mt-1">
                    {table.totalAmount !== undefined ? formatVnd(table.totalAmount) : ""}
                  </div>
                </div>
              ) : (
                <div className="text-[11px] text-slate-400 mt-auto flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5" /> Chạm để mở bàn
                </div>
              )}
            </div>
          );
        })}
      </div>

      {activeTable && (
        <OrderModal
          table={activeTable}
          onClose={() => setActiveTable(null)}
          onTableUpdate={handleTableUpdate}
        />
      )}
    </div>
  );
}
