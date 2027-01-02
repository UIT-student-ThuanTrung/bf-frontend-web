import { useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Clock, RefreshCw, Search, Settings2, Slash, X } from "lucide-react";
import { Link } from "react-router";
import { isDishAvailable, type PrepAreaDishStatusResponse } from "@/features/kds/api/kds-api";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { MessageBox } from "@/shared/ui/MessageBox";

export type OutOfStockReasonCode = "OUT_OF_STOCK" | "EQUIPMENT" | "OVERLOAD" | "OTHER";
type ResumeMode = "new_day" | "1h" | "2h" | "4h" | "manual";

const REASON_OPTIONS: { code: OutOfStockReasonCode; label: string }[] = [
  { code: "OUT_OF_STOCK", label: "Hết nguyên liệu tại bếp" },
  { code: "OVERLOAD", label: "Bếp quá tải tạm thời" },
  { code: "EQUIPMENT", label: "Thiết bị đang bảo trì" },
  { code: "OTHER", label: "Lý do khác" },
];

const RESUME_OPTIONS: { value: ResumeMode; label: string; hours?: number }[] = [
  { value: "new_day", label: "Mở lại sang ngày mới" },
  { value: "1h", label: "Sau 1 giờ", hours: 1 },
  { value: "2h", label: "Sau 2 giờ", hours: 2 },
  { value: "4h", label: "Sau 4 giờ", hours: 4 },
  { value: "manual", label: "Mở lại thủ công" },
];

function formatResumeTime(iso?: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
  });
}

export interface KdsDishToggleParams {
  productId: string;
  available: boolean;
  reasonCode: OutOfStockReasonCode;
  reasonDetail: string;
  autoResumeOnNewDay: boolean;
  customResumeTime?: string | null;
}

export interface KdsDishAvailabilityModalProps {
  stationName: string;
  dishes: PrepAreaDishStatusResponse[];
  isLoading: boolean;
  isError?: boolean;
  errorMessage?: string | null;
  isUpdating: boolean;
  updatingProductId?: string | null;
  feedback?: { tone: "success" | "error"; text: string } | null;
  canConfigureStations?: boolean;
  onRetry?: () => void;
  onToggle: (params: KdsDishToggleParams) => void;
  onClose: () => void;
}

export function KdsDishAvailabilityModal({
  stationName,
  dishes,
  isLoading,
  isError = false,
  errorMessage,
  isUpdating,
  updatingProductId,
  feedback,
  canConfigureStations = false,
  onRetry,
  onToggle,
  onClose,
}: KdsDishAvailabilityModalProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "available" | "out">("all");
  const [reasonCode, setReasonCode] = useState<OutOfStockReasonCode>("OUT_OF_STOCK");
  const [customReasonDetail, setCustomReasonDetail] = useState("");
  const [resumeMode, setResumeMode] = useState<ResumeMode>("new_day");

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

  function buildToggleParams(dish: PrepAreaDishStatusResponse, available: boolean): KdsDishToggleParams {
    const trimmedDetail = customReasonDetail.trim();
    const reasonDetail = trimmedDetail || selectedReasonLabel;
    const resumeOption = RESUME_OPTIONS.find((o) => o.value === resumeMode);
    const customResumeTime = resumeOption?.hours
      ? new Date(Date.now() + resumeOption.hours * 3600 * 1000).toISOString()
      : null;
    const autoResumeOnNewDay = resumeMode === "new_day";

    return {
      productId: dish.productId,
      available,
      reasonCode,
      reasonDetail,
      autoResumeOnNewDay,
      customResumeTime,
    };
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Báo hết món / Mở bán lại — ${stationName}`}
    >
      <div className="flex max-h-[88dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 bg-[#00468c] px-6 py-4 text-white">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold">Báo hết món / Mở bán lại — {stationName}</h2>
            <p className="text-xs text-blue-100">Đồng bộ khóa/mở bán ngay trên thực đơn và màn hình bán hàng POS</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-blue-100 transition-colors hover:bg-white/15"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Bộ lọc, lý do báo hết và chế độ tự mở lại */}
        <div className="space-y-3 border-b border-slate-200 bg-slate-50 px-6 py-3.5">
          {feedback && <MessageBox tone={feedback.tone}>{feedback.text}</MessageBox>}

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm nhanh tên món hoặc mã món..."
                aria-label="Tìm nhanh tên món hoặc mã món"
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setStatusFilter("all")}
                className={`rounded-md px-3 py-1.5 ${
                  statusFilter === "all" ? "bg-[#0052a3] text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Tất cả ({counts.all})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter("available")}
                className={`rounded-md px-3 py-1.5 ${
                  statusFilter === "available" ? "bg-emerald-600 text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Đang bán ({counts.available})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter("out")}
                className={`rounded-md px-3 py-1.5 ${
                  statusFilter === "out" ? "bg-red-600 text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Tạm hết ({counts.out})
              </button>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium text-slate-600">Lý do khi báo hết:</span>
              {REASON_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setReasonCode(opt.code)}
                  className={`rounded-full border px-2.5 py-1 transition-colors ${
                    reasonCode === opt.code
                      ? "border-blue-400 bg-blue-50 font-semibold text-blue-800"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                type="text"
                maxLength={255}
                value={customReasonDetail}
                onChange={(e) => setCustomReasonDetail(e.target.value)}
                aria-label="Chi tiết lý do báo hết"
                placeholder={
                  reasonCode === "OTHER"
                    ? "Nhập chi tiết lý do (VD: Hết trân châu đen, 18h có lại)..."
                    : "Ghi chú thêm cho thu ngân / phục vụ (tùy chọn)..."
                }
                className="sm:col-span-7 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
              <label className="sm:col-span-5 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                <span className="sr-only">Thời điểm tự mở bán lại</span>
                <select
                  aria-label="Thời điểm tự mở bán lại"
                  value={resumeMode}
                  onChange={(e) => setResumeMode(e.target.value as ResumeMode)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                >
                  {RESUME_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        </div>

        {/* Danh sách món */}
        <div className="flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-5">
          {isLoading ? (
            <p className="py-10 text-center text-sm text-slate-500">Đang tải danh sách món của trạm...</p>
          ) : isError ? (
            <div className="space-y-3 rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-center">
              <AlertCircle className="mx-auto h-7 w-7 text-rose-600" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-rose-900">Không thể tải danh sách món của trạm {stationName}</p>
                <p className="text-xs text-rose-700">{errorMessage || "Vui lòng kiểm tra kết nối mạng hoặc thử tải lại."}</p>
              </div>
              {onRetry && (
                <Button size="sm" variant="secondary" onClick={onRetry}>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Thử lại
                </Button>
              )}
            </div>
          ) : dishes.length === 0 ? (
            <div className="space-y-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center">
              <p className="text-sm font-semibold text-slate-800">
                Trạm {stationName} chưa được gán danh mục hoặc món nào.
              </p>
              <p className="mx-auto max-w-md text-xs text-slate-500">
                Để báo hết món trực tiếp từ KDS, quản lý cần vào{" "}
                <strong>Web Admin → Máy in &amp; KDS → Trạm bếp</strong> và gán các danh mục/món thuộc trạm này.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {onRetry && (
                  <Button size="sm" variant="secondary" onClick={onRetry}>
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Tải lại
                  </Button>
                )}
                {canConfigureStations && (
                  <Link
                    to="/admin/kitchen-stations"
                    onClick={onClose}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0052a3] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#004182]"
                  >
                    <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Cấu hình trạm bếp
                  </Link>
                )}
              </div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="space-y-2 py-10 text-center">
              <p className="text-sm text-slate-500">Không tìm thấy món khớp với từ khóa hoặc bộ lọc hiện tại.</p>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("all");
                }}
              >
                Xóa bộ lọc
              </Button>
            </div>
          ) : (
            filtered.map((dish) => {
              const available = isDishAvailable(dish);
              const reasonText = dish.reasonDetail || dish.unavailableReason;
              const resumeLabel = formatResumeTime(dish.availableAgainAt);
              const isRowBusy = isUpdating && updatingProductId === dish.productId;
              return (
                <div
                  key={dish.productId}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3.5 transition-colors ${
                    !available ? "border-red-200 bg-red-50/70" : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{dish.productName}</span>
                      <Badge status={available ? "success" : "danger"}>
                        {available ? "Đang bán" : "TẠM HẾT"}
                      </Badge>
                    </div>
                    {dish.productCode && <p className="font-mono text-xs text-slate-400">{dish.productCode}</p>}
                    {!available && (
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
                        {reasonText && <span className="text-red-700">Lý do: {reasonText}</span>}
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <Clock className="h-3 w-3 text-slate-400" aria-hidden="true" />
                          {resumeLabel ? `Dự kiến mở lại: ${resumeLabel}` : "Mở lại thủ công"}
                        </span>
                      </div>
                    )}
                  </div>

                  <Button
                    size="sm"
                    variant={available ? "danger" : "primary"}
                    disabled={isUpdating}
                    onClick={() => onToggle(buildToggleParams(dish, available))}
                  >
                    {isRowBusy ? (
                      "Đang xử lý..."
                    ) : available ? (
                      <>
                        <Slash className="h-3.5 w-3.5" aria-hidden="true" /> Báo hết món
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Mở bán lại
                      </>
                    )}
                  </Button>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3">
          <span className="text-xs text-slate-500">
            {dishes.length > 0 ? `Hiển thị ${filtered.length} / ${dishes.length} món thuộc ${stationName}` : ""}
          </span>
          <Button variant="secondary" onClick={onClose}>
            Đóng
          </Button>
        </div>
      </div>
    </div>
  );
}
