import { useStaffNames } from "@/shared/auth/useStaffNames";
import { GuestInvite } from "../components/GuestInvite";
import { OfflineCash } from "../components/OfflineCash";
import { TakeawayQueue } from "../components/TakeawayQueue";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LayoutGrid, Map, Maximize2, RefreshCw, ZoomIn, ZoomOut } from "lucide-react";
import { getTableOverview, type DiningTableResponse } from "@/features/tables/api/table-api";
import { FloorPlanCanvas } from "@/features/tables/floor-plan/FloorPlanCanvas";
import { buildInitialDraftMap } from "@/features/tables/floor-plan/geometry";
import { getSessionEpoch } from "@/shared/auth/session";
import { WaiterReady } from "../components/WaiterReady";
import { TableSync } from "../components/TableSync";
import { useSession } from "@/shared/auth/useSession";
import { ApiError } from "@/shared/api/client";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { formatVnd } from "@/shared/lib/format";
import type { PosTable } from "@/features/pos/types";
import { Reservations, useReservations } from "../components/Reservations";
import { OrderModal } from "@/features/pos/components/OrderModal";
import { TableTile, type TableTileState } from "@/shared/ui/TableTile";
import { Button } from "@/shared/ui/Button";

function toTileState(tb: DiningTableResponse): TableTileState {
  return tb.isLocked ? "LOCKED" : tb.status;
}

function toPosTable(tb: DiningTableResponse): PosTable {
  return {
    id: tb.id,
    orderId: tb.currentOrderId ?? undefined,
    orderCode: tb.currentOrderCode ?? undefined,
    billing: tb.status === "BILLING",
    locked: tb.isLocked ?? undefined,
    name: tb.tableName,
    area: tb.areaName,
    status: tb.status === "OCCUPIED" || tb.status === "BILLING" ? "SERVING" : tb.status === "RESERVED" ? "RESERVED" : "AVAILABLE",
    guestCount: tb.capacity,
    totalAmount: tb.currentAmount ?? undefined,
  };
}

export function TablesPage() {
  const user = useSession();
  if (!user) return null;
  return <Tables key={getSessionEpoch()} />;
}

function Tables() {
  const { names } = useStaffNames();
  const queryClient = useQueryClient();
  const user = useSession()?.claims;
  const [queue, showQueue] = useState(false);
  const [selectedArea, setSelectedArea] = useState<string>("Tất cả");
  const [viewMode, setViewMode] = useState<"grid" | "map">("grid");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [waiterShift, setWaiterShift] = useState("");
  const [arrival, setArrival] = useState<string>();
  const book = !!user?.branchId && (user.role === "CASHIER" || user.role === "WAITER");
  const holds = useReservations(book && !queue);
  const [activeTable, setActiveTable] = useState<PosTable | null>(null);
  const [paymentRequested, setPaymentRequested] = useState(false);


  const overviewQuery = useQuery({
    queryKey: ["tables", "overview", getSessionEpoch(), user?.tenantId, user?.branchId],
    enabled: !!user?.branchId && !queue,
    retry: false,
    queryFn: async () => {
      const result = await getTableOverview(user?.branchId);
      if (!user || result.tenantId !== user.tenantId || result.branchId !== user.branchId ||
        result.areas.some(a => a.branchId !== user.branchId || a.tenantId !== user.tenantId ||
          a.tables?.some(t => t.branchId !== user.branchId || t.tenantId !== user.tenantId)))
        throw new ApiError("Sơ đồ bàn không khớp chi nhánh.", 403);
      return result;
    },
    refetchInterval: 15000,
  });

  const areas = overviewQuery.data?.areas ?? [];
  const allTables: DiningTableResponse[] = areas.flatMap((a) => a.tables ?? []);
  const areaNames = ["Tất cả", ...areas.map((a) => a.areaName)];
  const filteredTables =
    selectedArea === "Tất cả" ? allTables : allTables.filter((t) => t.areaName === selectedArea);

  const mapArea = areas.find((a) => a.areaName === selectedArea) ?? areas[0] ?? null;
  const mapTables = useMemo(() => mapArea?.tables ?? [], [mapArea]);
  const mapDrafts = useMemo(() => buildInitialDraftMap(mapTables), [mapTables]);

  const handleTableUpdate = () => {
    void queryClient.invalidateQueries({ queryKey: ["reservations"] });
    void queryClient.invalidateQueries({ queryKey: ["tables", "overview"] });
  };

  function handleSwitchToMap() {
    if (selectedArea === "Tất cả" && areas.length > 0) {
      setSelectedArea(areas[0].areaName);
    }
    setPan({ x: 0, y: 0 });
    setZoom(1);
    setViewMode("map");
  }

  const canQueue = !!user?.branchId && ["OWNER", "MANAGER", "CASHIER"].includes(user.role);
  if (canQueue && queue) return <TakeawayQueue back={() => showQueue(false)} />;

  const posTables = allTables.map(toPosTable);

  return (
    <div className="pos-tables flex h-full flex-col space-y-3 overflow-y-auto p-3 sm:p-5">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5">
        <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">Sơ đồ bàn</h1>
        <div className="flex flex-wrap items-center gap-2">
          {book && overviewQuery.isSuccess && (
            <Reservations
              tables={allTables}
              rows={holds.data ?? []}
              update={async () => { await holds.refetch(); }}
              arrive={r => {
                const table = allTables.find(t => t.id === r.tableId);
                if (table) { setArrival(r.reservationId); setActiveTable(toPosTable(table)); }
              }}
            />
          )}
          {user?.role === "CASHIER" && user.branchId && (
            <>
              <GuestInvite tables={posTables} />
              <OfflineCash tables={posTables} />
            </>
          )}
        </div>
      </div>
      <TableSync />
      {book && holds.isError && <p role="status" className="text-xs text-amber-700">Không tải được lịch đặt bàn.</p>}
      {user?.role === "WAITER" && waiterShift && !overviewQuery.isError && !overviewQuery.isPaused &&
        <WaiterReady shift={waiterShift} tables={allTables} open={table => setActiveTable(toPosTable(table))} />}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2">
        <div className="flex min-w-0 items-center gap-2 overflow-x-auto" role="group" aria-label="Khu vực bàn">
          {canQueue && <button type="button" className="min-h-12 shrink-0 rounded-lg border px-4 font-semibold"
            onClick={() => showQueue(true)}>Mang đi</button>}
          {areaNames.map((area) => (
            <button
              key={area}
              type="button"
              aria-pressed={selectedArea === area}
              onClick={() => {
                setSelectedArea(area);
                setPan({ x: 0, y: 0 });
                if (area === "Tất cả" && viewMode === "map") {
                  setViewMode("grid");
                }
              }}
              className={`min-h-11 rounded-lg px-3 text-sm font-semibold transition-colors whitespace-nowrap ${
                selectedArea === area
                  ? "bg-blue-100 text-blue-900"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              {area}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              aria-pressed={viewMode === "grid"}
              onClick={() => setViewMode("grid")}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                viewMode === "grid" ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Lưới
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "map"}
              onClick={handleSwitchToMap}
              disabled={areas.length === 0}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors disabled:opacity-40 ${
                viewMode === "map" ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Map className="w-3.5 h-3.5" /> Sơ đồ
            </button>
          </div>

          {viewMode === "map" && (
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                className="px-2 py-1.5 text-slate-600 hover:bg-slate-100"
                title="Thu nhỏ"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 text-xs font-semibold text-slate-700 min-w-[44px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
                className="px-2 py-1.5 text-slate-600 hover:bg-slate-100"
                title="Phóng to"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPan({ x: 0, y: 0 });
                  setZoom(1);
                }}
                className="px-2 py-1.5 text-slate-600 hover:bg-slate-100 border-l border-slate-200"
                title="Căn vừa"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <Button size="sm" variant="secondary" onClick={() => void overviewQuery.refetch()}>
            <RefreshCw className="w-3.5 h-3.5" /> Làm mới
          </Button>
        </div>
      </div>

      {!user?.branchId ? <p role="alert">Chưa có chi nhánh được xác thực.</p> :
        overviewQuery.isError ? <ReadError error={overviewQuery.error} retry={() => void overviewQuery.refetch()} /> : overviewQuery.isLoading ? (
        <p role="status" className="py-12 text-center text-sm text-slate-600">Đang tải sơ đồ bàn…</p>
      ) : filteredTables.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center space-y-1">
          <p className="text-sm font-semibold text-slate-700">Chưa có bàn ăn nào được cấu hình.</p>
          <p className="text-xs text-slate-500">Vào Web Admin → Sơ đồ bàn để tạo khu vực và bàn mới.</p>
        </div>
      ) : viewMode === "map" ? (
        <div className="flex-1 min-h-0">
          <FloorPlanCanvas
            tables={mapTables}
            drafts={mapDrafts}
            isEditMode={false}
            snapGrid={false}
            zoom={zoom}
            pan={pan}
            selectedTableId={activeTable?.id ?? null}
            showPosInfo
            heightClassName="h-full min-h-[520px]"
            onPanChange={setPan}
            onZoomChange={setZoom}
            onSelectTable={(tableId) => {
              const found = mapTables.find((t) => t.id === tableId);
              if (found) setActiveTable(toPosTable(found));
            }}
            onMoveTable={() => undefined}
            onTransferChair={() => undefined}
          />
        </div>
      ) : (
        <div className="grid shrink-0 content-start grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {filteredTables.map((tb) => {
            const held = holds.data?.some(r => r.holding && r.tableId === tb.id);
            const state = toTileState(tb);
            const tileState = held && state === "AVAILABLE" ? "RESERVED" : state;
            const subtitle = tb.isLocked
              ? `Đang khóa bởi ${(tb.lockedBy && names.get(tb.lockedBy)) || "nhân viên chưa rõ tên"}`
              : tb.status === "OCCUPIED"
                ? `${tb.areaName} • ${tb.occupiedMinutes ?? 0}p`
                : `${tb.areaName} • ${tb.capacity} chỗ`;
            const posTb = toPosTable(tb);

            return (
              <div key={tb.id} className="space-y-2">
                <TableTile
                  name={tb.tableName}
                  state={tileState}
                  subtitle={subtitle}
                  amountText={tb.currentAmount ? formatVnd(tb.currentAmount) : "—"}
                  onClick={() => setActiveTable(posTb)}
                />
                {user?.role === "CASHIER" && tb.currentOrderId && tb.currentAmount !== 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentRequested(true);
                      setActiveTable(posTb);
                    }}
                    className="w-full min-h-12 py-1 text-base font-semibold text-[var(--color-bg-primary,#0070f4)] bg-blue-50 hover:bg-blue-100 rounded-md transition-colors"
                  >
                    Thanh Toán
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {activeTable && (
        <OrderModal
          onWaiterShift={setWaiterShift}
          table={activeTable}
          paymentRequested={paymentRequested}
          tables={allTables.map(toPosTable)}
          reservationId={arrival}
          onClose={() => {
            setPaymentRequested(false);
            setArrival(undefined);
            setActiveTable(null);
          }}
          onTableUpdate={handleTableUpdate}
        />
      )}

    </div>
  );
}
