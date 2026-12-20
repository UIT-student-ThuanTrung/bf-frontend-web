import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, RefreshCw, Slash } from "lucide-react";
import {
  isDishAvailable,
  listPrepAreaDishesStatus,
  markDishOutOfStock,
  resumeDish,
  type PrepAreaResponse,
} from "@/features/kds/api/kds-api";
import { ApiError } from "@/shared/api/client";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { ReadError } from "@/shared/ui/ReadFeedback";

export interface StationDishAvailabilityPanelProps {
  station: PrepAreaResponse;
  onError: (msg: string | null) => void;
  onNotice: (msg: string) => void;
}

export function StationDishAvailabilityPanel({ station, onError, onNotice }: StationDishAvailabilityPanelProps) {
  const queryClient = useQueryClient();

  const dishesQuery = useQuery({
    queryKey: ["kitchen", "prep-areas", station.id, "dishes-status"],
    queryFn: () => listPrepAreaDishesStatus(station.id),
  });

  const dishes = dishesQuery.data ?? [];

  const outOfStockMut = useMutation({
    mutationFn: ({ productId, reason }: { productId: string; reason: string }) => markDishOutOfStock(productId, reason),
    onSuccess: () => {
      onError(null);
      onNotice("Đã báo tạm hết món.");
      void queryClient.invalidateQueries({ queryKey: ["kitchen", "prep-areas", station.id, "dishes-status"] });
    },
    onError: (err) => onError(err instanceof ApiError ? err.message : "Không thể cập nhật trạng thái hết món."),
  });

  const resumeMut = useMutation({
    mutationFn: (productId: string) => resumeDish(productId),
    onSuccess: () => {
      onError(null);
      onNotice("Đã mở bán lại món.");
      void queryClient.invalidateQueries({ queryKey: ["kitchen", "prep-areas", station.id, "dishes-status"] });
    },
    onError: (err) => onError(err instanceof ApiError ? err.message : "Không thể mở bán lại món."),
  });

  function handleMarkOutOfStock(productId: string, productName: string) {
    const reason = window.prompt(`Nhập lý do báo tạm hết món "${productName}":`, "Hết nguyên liệu");
    if (reason === null) return;
    outOfStockMut.mutate({ productId, reason: reason.trim() || "Tạm hết nguyên liệu" });
  }

  return (
    <section aria-labelledby="station-dish-availability" className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="station-dish-availability" className="text-sm font-semibold text-slate-900">Món tại trạm</h3>
        <Button size="sm" variant="secondary" onClick={() => void dishesQuery.refetch()}>
          <RefreshCw className="w-3.5 h-3.5" /> Làm mới
        </Button>
      </div>

      {dishesQuery.isLoading ? (
        <p className="text-xs text-slate-500 py-8 text-center">Đang tải danh sách món của trạm...</p>
      ) : dishesQuery.isError ? (
        <ReadError error={dishesQuery.error} busy={dishesQuery.isFetching} retry={() => void dishesQuery.refetch()} />
      ) : dishes.length === 0 ? (
        <div className="border border-dashed border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
          Trạm này chưa có món ăn nào được ánh xạ để theo dõi tình trạng.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-[420px] overflow-y-auto bg-white">
          {dishes.map((dish) => {
            const available = isDishAvailable(dish);
            const reasonText = dish.reasonDetail || dish.unavailableReason;
            return (
              <div key={dish.productId} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900 truncate">{dish.productName}</span>
                    <Badge status={available ? "success" : "danger"}>
                      {available ? "Đang bán" : "Tạm hết"}
                    </Badge>
                  </div>
                  {dish.productCode && <p className="text-[11px] font-mono text-slate-400">{dish.productCode}</p>}
                  {!available && reasonText && (
                    <p className="text-[11px] text-red-600 mt-0.5">Lý do: {reasonText}</p>
                  )}
                </div>

                {available ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={outOfStockMut.isPending}
                    onClick={() => handleMarkOutOfStock(dish.productId, dish.productName)}
                  >
                    <Slash className="w-3.5 h-3.5 text-red-600" /> Báo hết
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    disabled={resumeMut.isPending}
                    onClick={() => resumeMut.mutate(dish.productId)}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Mở bán lại
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
