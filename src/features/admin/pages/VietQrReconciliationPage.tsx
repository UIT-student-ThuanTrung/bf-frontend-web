import { useState } from "react";
import {
  reconcileVietQrDiscrepancy,
  type DiscrepancyType,
  type VietQrDiscrepancy,
} from "@/features/orders/api/order-api";
import { formatVnd } from "@/shared/lib/format";
import { Badge, type BadgeStatus } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";

const INITIAL_DISCREPANCIES: VietQrDiscrepancy[] = [];

const BADGE_MAP: Record<DiscrepancyType, { status: BadgeStatus; label: string }> = {
  REVIEW_UNDERPAID: { status: "danger", label: "REVIEW_UNDERPAID (Thiếu tiền)" },
  REVIEW_OVERPAID: { status: "info", label: "REVIEW_OVERPAID (Thừa tiền)" },
  REVIEW_TRANSFER_TIME: { status: "warning", label: "REVIEW_TRANSFER_TIME (Quá hạn QR)" },
  REVIEW_CLOSED_SHIFT: { status: "warning", label: "REVIEW_CLOSED_SHIFT (Ca đã đóng)" },
};

/**
 * Figma CF-02 — Đối soát Giao dịch VietQR Bất thường (US-09).
 */
export function VietQrReconciliationPage() {
  const [items, setItems] = useState<VietQrDiscrepancy[]>(INITIAL_DISCREPANCIES);

  async function handleReconcile(id: string, action: "APPROVE_RECORD" | "MANUAL_ADJUST") {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, resolved: true } : it)));
    try {
      await reconcileVietQrDiscrepancy(id, action);
    } catch {
      // Optimistic
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Đối soát Giao dịch VietQR Cần Kiểm duyệt (US-09)</h1>
          <p className="text-sm text-slate-600">
            Phân loại tự động các callback ngân hàng bất thường (thiếu/thừa tiền, quá hạn 10 phút, ca đã đóng)
          </p>
        </div>
        <Badge status="warning">Chỉ Quản lý / Chủ quán được đối soát</Badge>
      </div>

      <div className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">Danh sách giao dịch ngân hàng bất thường (REVIEW_*)</h2>

        <div className="space-y-3">
          {items.length === 0 && (
            <p className="text-sm text-slate-500 py-8 text-center">Không có giao dịch VietQR bất thường nào cần đối soát.</p>
          )}
          {items.map((item) => {
            const badge = BADGE_MAP[item.type];
            return (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-slate-200 bg-slate-50/50"
              >
                <div className="space-y-0.5 min-w-[240px]">
                  <p className="text-sm font-semibold text-slate-900">
                    {item.referenceCode} • {item.orderCode} ({item.tableName})
                  </p>
                  <p className="text-xs text-slate-600">
                    Phải thu: <strong>{formatVnd(item.expectedAmount)}</strong> | Thực nhận:{" "}
                    <strong>{formatVnd(item.receivedAmount)}</strong> — {item.detail}
                  </p>
                </div>

                <Badge status={item.resolved ? "success" : badge.status}>
                  {item.resolved ? "ĐÃ ĐỐI SOÁT" : badge.label}
                </Badge>

                <div className="flex gap-2">
                  {!item.resolved && (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void handleReconcile(item.id, "MANUAL_ADJUST")}
                      >
                        Đối soát thủ công
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => void handleReconcile(item.id, "APPROVE_RECORD")}
                      >
                        Duyệt &amp; Ghi thu
                      </Button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
