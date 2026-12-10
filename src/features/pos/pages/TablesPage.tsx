import { useState } from "react";
import { QrCode } from "lucide-react";
import { mockPosTables } from "@/mocks/pos-tables";
import { formatVnd } from "@/shared/lib/format";
import type { PosTable } from "@/features/pos/types";
import { OrderModal } from "@/features/pos/components/OrderModal";
import { VietQrCheckoutModal } from "@/features/pos/components/VietQrCheckoutModal";
import { TableTile, type TableTileState } from "@/shared/ui/TableTile";
import { Button } from "@/shared/ui/Button";

function mapStatusToTileState(status: PosTable["status"]): TableTileState {
  if (status === "SERVING") return "OCCUPIED";
  if (status === "RESERVED") return "RESERVED";
  return "AVAILABLE";
}

export function TablesPage() {
  const [tables, setTables] = useState<PosTable[]>(mockPosTables);
  const [selectedArea, setSelectedArea] = useState<string>("Tất cả");
  const [activeTable, setActiveTable] = useState<PosTable | null>(null);
  const [checkoutTable, setCheckoutTable] = useState<PosTable | null>(null);
  const areas = ["Tất cả", "Tầng 1", "Phòng VIP", "Ban công"];

  const filteredTables =
    selectedArea === "Tất cả" ? tables : tables.filter((t) => t.area === selectedArea);

  const handleTableClick = (table: PosTable) => {
    if (table.status === "AVAILABLE") {
      const updated: PosTable = { ...table, status: "SERVING", guestCount: 2, totalAmount: 110000 };
      setTables((prev) => prev.map((t) => (t.id === table.id ? updated : t)));
      setActiveTable(updated);
    } else {
      setActiveTable(table);
    }
  };

  const handleTableUpdate = (tableId: string, updates: Partial<PosTable>) => {
    setTables((prev) => prev.map((t) => (t.id === tableId ? { ...t, ...updates } : t)));
  };

  return (
    <div className="h-full flex flex-col p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1 shrink-0">
        <div className="flex items-center gap-2 overflow-x-auto">
          {areas.map((area) => (
            <button
              key={area}
              type="button"
              onClick={() => setSelectedArea(area)}
              className={`px-4 py-2 rounded-[var(--radius-md,8px)] text-sm font-semibold transition-all whitespace-nowrap ${
                selectedArea === area
                  ? "bg-[var(--color-bg-primary,#0070f4)] text-white shadow-sm"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              {area}
            </button>
          ))}
        </div>

        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            const serving = tables.find((t) => t.status === "SERVING");
            if (serving) setCheckoutTable(serving);
          }}
        >
          <QrCode className="w-4 h-4" /> Thanh toán nhanh VietQR (US-09)
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 content-start">
        {filteredTables.map((table) => {
          const tileState = mapStatusToTileState(table.status);
          const subtitle =
            table.status === "SERVING"
              ? `${table.area} • ${table.guestCount ?? 2} khách`
              : table.status === "RESERVED"
                ? `${table.area} • Đặt trước`
                : `${table.area} • Trống`;

          return (
            <div key={table.id} className="space-y-1.5">
              <TableTile
                name={table.name}
                state={tileState}
                subtitle={subtitle}
                amountText={table.totalAmount ? formatVnd(table.totalAmount) : "—"}
                onClick={() => handleTableClick(table)}
              />
              {table.status === "SERVING" && (
                <button
                  type="button"
                  onClick={() => setCheckoutTable(table)}
                  className="w-full py-1 text-[11px] font-semibold text-[var(--color-bg-primary,#0070f4)] bg-blue-50 hover:bg-blue-100 rounded-md transition-colors"
                >
                  VietQR / Thanh toán
                </button>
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

      {checkoutTable && (
        <VietQrCheckoutModal
          open={Boolean(checkoutTable)}
          orderId={`ORD-${checkoutTable.id.toUpperCase()}`}
          tableName={checkoutTable.name}
          subtotal={checkoutTable.totalAmount ?? 110000}
          onClose={() => setCheckoutTable(null)}
          onPaid={() => {
            handleTableUpdate(checkoutTable.id, { status: "AVAILABLE", guestCount: 0, totalAmount: undefined });
            setCheckoutTable(null);
          }}
        />
      )}
    </div>
  );
}
