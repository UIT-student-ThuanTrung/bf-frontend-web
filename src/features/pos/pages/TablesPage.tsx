import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { QrCode, RefreshCw } from "lucide-react";
import { getTableOverview, type DiningTableResponse } from "@/features/tables/api/table-api";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { formatVnd } from "@/shared/lib/format";
import type { PosTable } from "@/features/pos/types";
import { OrderModal } from "@/features/pos/components/OrderModal";
import { VietQrCheckoutModal } from "@/features/pos/components/VietQrCheckoutModal";
import { TableTile, type TableTileState } from "@/shared/ui/TableTile";
import { Button } from "@/shared/ui/Button";

function toTileState(tb: DiningTableResponse): TableTileState {
  if (tb.isLocked) return "LOCKED";
  if (tb.status === "OCCUPIED" || tb.status === "BILLING") return "OCCUPIED";
  if (tb.status === "RESERVED") return "RESERVED";
  return "AVAILABLE";
}

function toPosTable(tb: DiningTableResponse): PosTable {
  return {
    id: tb.id,
    name: tb.tableName,
    area: tb.areaName,
    status: tb.status === "OCCUPIED" || tb.status === "BILLING" ? "SERVING" : tb.status === "RESERVED" ? "RESERVED" : "AVAILABLE",
    guestCount: tb.capacity,
    totalAmount: tb.currentAmount ?? undefined,
  };
}

export function TablesPage() {
  const queryClient = useQueryClient();
  const { branch } = useActiveBranch();
  const [selectedArea, setSelectedArea] = useState<string>("Tất cả");
  const [activeTable, setActiveTable] = useState<PosTable | null>(null);
  const [checkoutTable, setCheckoutTable] = useState<PosTable | null>(null);

  const overviewQuery = useQuery({
    queryKey: ["tables", "overview", branch?.branchId],
    queryFn: () => getTableOverview(branch?.branchId),
    refetchInterval: 15000,
  });

  const areas = overviewQuery.data?.areas ?? [];
  const allTables: DiningTableResponse[] = areas.flatMap((a) => a.tables ?? []);
  const areaNames = ["Tất cả", ...areas.map((a) => a.areaName)];
  const filteredTables =
    selectedArea === "Tất cả" ? allTables : allTables.filter((t) => t.areaName === selectedArea);

  const handleTableUpdate = () => {
    void queryClient.invalidateQueries({ queryKey: ["tables", "overview"] });
  };

  return (
    <div className="h-full flex flex-col p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1 shrink-0">
        <div className="flex items-center gap-2 overflow-x-auto">
          {areaNames.map((area) => (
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

        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => void overviewQuery.refetch()}>
            <RefreshCw className="w-3.5 h-3.5" /> Làm mới
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              const occupied = allTables.find((t) => t.status === "OCCUPIED" || t.status === "BILLING");
              if (occupied) setCheckoutTable(toPosTable(occupied));
            }}
          >
            <QrCode className="w-4 h-4" /> Thanh toán nhanh VietQR
          </Button>
        </div>
      </div>

      {overviewQuery.isLoading ? (
        <p className="text-sm text-slate-500 py-12 text-center">Đang tải sơ đồ bàn từ table-service...</p>
      ) : filteredTables.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center space-y-1">
          <p className="text-sm font-semibold text-slate-700">Chưa có bàn ăn nào được cấu hình.</p>
          <p className="text-xs text-slate-500">Vào Web Admin → Sơ đồ bàn để tạo khu vực và bàn mới.</p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 content-start">
          {filteredTables.map((tb) => {
            const tileState = toTileState(tb);
            const subtitle = tb.isLocked
              ? `Đang khóa bởi ${tb.lockedBy ?? "nhân viên"}`
              : tb.status === "OCCUPIED"
                ? `${tb.areaName} • ${tb.occupiedMinutes ?? 0}p`
                : `${tb.areaName} • ${tb.capacity} chỗ`;
            const posTb = toPosTable(tb);

            return (
              <div key={tb.id} className="space-y-1.5">
                <TableTile
                  name={tb.tableName}
                  state={tileState}
                  subtitle={subtitle}
                  amountText={tb.currentAmount ? formatVnd(tb.currentAmount) : "—"}
                  onClick={() => setActiveTable(posTb)}
                />
                {(tb.status === "OCCUPIED" || tb.status === "BILLING") && (
                  <button
                    type="button"
                    onClick={() => setCheckoutTable(posTb)}
                    className="w-full py-1 text-[11px] font-semibold text-[var(--color-bg-primary,#0070f4)] bg-blue-50 hover:bg-blue-100 rounded-md transition-colors"
                  >
                    VietQR / Thanh toán
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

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
          orderId={checkoutTable.id}
          tableName={checkoutTable.name}
          subtotal={checkoutTable.totalAmount ?? 0}
          onClose={() => setCheckoutTable(null)}
          onPaid={() => {
            handleTableUpdate();
            setCheckoutTable(null);
          }}
        />
      )}
    </div>
  );
}
