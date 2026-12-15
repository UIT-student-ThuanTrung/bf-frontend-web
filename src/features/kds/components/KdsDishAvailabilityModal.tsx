import { useMemo, useState } from "react";
import { CheckCircle2, Search, Slash, X } from "lucide-react";
import { isDishAvailable, type PrepAreaDishStatusResponse } from "@/features/kds/api/kds-api";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";

type ReasonCode = "OUT_OF_STOCK" | "EQUIPMENT" | "OVERLOAD" | "OTHER";

const REASON_OPTIONS: { code: ReasonCode; label: string }[] = [
  { code: "OUT_OF_STOCK", label: "Hết nguyên liệu tại bếp" },
  { code: "OVERLOAD", label: "Bếp quá tải tạm thời" },
  { code: "EQUIPMENT", label: "Thiết bị đang bảo trì" },
  { code: "OTHER", label: "Lý do khác" },
];

export interface KdsDishAvailabilityModalProps {
  stationName: string;
  dishes: PrepAreaDishStatusResponse[];
  isLoading: boolean;
  isUpdating: boolean;
  onToggle: (params: {
    productId: string;
    available: boolean;
    reasonCode: ReasonCode;
    reasonDetail: string;
  }) => void;
  onClose: () => void;
}

export function KdsDishAvailabilityModal({
  stationName,
  dishes,
  isLoading,
  isUpdating,
  onToggle,
  onClose,
}: KdsDishAvailabilityModalProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "available" | "out">("all");
  const [reasonCode, setReasonCode] = useState<ReasonCode>("OUT_OF_STOCK");

  const counts = useMemo(() => {
    let avail = 0;
    let out = 0;
    for (const d of dishes) {
      if (isDishAvailable(d)) avail++;
      else out++;
    }
    return { all: dishes.length, available: avail, out };
  }, [dishes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dishes.filter((d) => {
      const avail = isDishAvailable(d);
      if (statusFilter === "available" && !avail) return false;
      if (statusFilter === "out" && avail) return false;
      if (!q) return true;
      return (
        d.productName.toLowerCase().includes(q) ||
        (d.productCode?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [dishes, search, statusFilter]);

  const selectedReasonLabel = REASON_OPTIONS.find((r) => r.code === reasonCode)?.label ?? "Hết nguyên liệu tại bếp";

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="bg-[#00468c] text-white px-6 py-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Báo hết món / Mở bán lại — {stationName}</h2>
            <p className="text-xs text-blue-100">Đồng bộ khóa/mở bán tức thì sang Catalog &amp; Web POS (US-12)</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-blue-100 hover:bg-white/15 transition-colors"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filters & reason picker */}
        <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm nhanh tên món hoặc mã món..."
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setStatusFilter("all")}
                className={`px-3 py-1.5 rounded-md ${
                  statusFilter === "all" ? "bg-[#0052a3] text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Tất cả ({counts.all})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter("available")}
                className={`px-3 py-1.5 rounded-md ${
                  statusFilter === "available" ? "bg-emerald-600 text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Đang bán ({counts.available})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter("out")}
                className={`px-3 py-1.5 rounded-md ${
                  statusFilter === "out" ? "bg-red-600 text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Tạm hết ({counts.out})
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-600 font-medium">Lý do khi báo hết:</span>
            {REASON_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => setReasonCode(opt.code)}
                className={`px-2.5 py-1 rounded-full border transition-colors ${
                  reasonCode === opt.code
                    ? "bg-blue-50 border-blue-400 text-blue-800 font-semibold"
                    : "bg-white border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Dish list */}
        <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
          {isLoading ? (
            <p className="text-sm text-slate-500 py-10 text-center">Đang tải danh sách món của trạm...</p>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">Không tìm thấy món phù hợp trong trạm này.</p>
          ) : (
            filtered.map((dish) => {
              const available = isDishAvailable(dish);
              const reasonText = dish.reasonDetail || dish.unavailableReason;
              return (
                <div
                  key={dish.productId}
                  className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 rounded-xl border transition-colors ${
                    !available ? "bg-red-50/70 border-red-200" : "bg-white border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-slate-900">{dish.productName}</span>
                      <Badge status={available ? "success" : "danger"}>
                        {available ? "Đang bán" : "TẠM HẾT"}
                      </Badge>
                    </div>
                    {dish.productCode && <p className="text-xs font-mono text-slate-400">{dish.productCode}</p>}
                    {!available && reasonText && (
                      <p className="text-xs text-red-700 mt-0.5">Lý do: {reasonText}</p>
                    )}
                  </div>

                  <Button
                    size="sm"
                    variant={available ? "danger" : "primary"}
                    disabled={isUpdating}
                    onClick={() =>
                      onToggle({
                        productId: dish.productId,
                        available,
                        reasonCode,
                        reasonDetail: selectedReasonLabel,
                      })
                    }
                  >
                    {available ? (
                      <>
                        <Slash className="w-3.5 h-3.5" /> Báo hết món
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Mở bán lại
                      </>
                    )}
                  </Button>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
          <Button variant="secondary" onClick={onClose}>
            Đóng
          </Button>
        </div>
      </div>
    </div>
  );
}
