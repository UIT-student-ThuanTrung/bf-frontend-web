import { useEffect, useState } from "react";
import { QrCode, CheckCircle2, Clock, X } from "lucide-react";
import { createVietQrSession, type PaymentMethod } from "@/features/orders/api/order-api";
import { formatVnd } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";

export interface VietQrCheckoutModalProps {
  open: boolean;
  orderId: string;
  tableName: string;
  subtotal: number;
  onClose: () => void;
  onPaid: (method: PaymentMethod) => void;
}

/**
 * Figma POS-02 — Thanh toán VietQR Động (10 phút, Idempotency-Key) & Xử lý sau thanh toán (US-09 / US-18).
 */
export function VietQrCheckoutModal({
  open,
  orderId,
  tableName,
  subtotal,
  onClose,
  onPaid,
}: VietQrCheckoutModalProps) {
  const [method, setMethod] = useState<PaymentMethod>("VIETQR");
  const [secondsLeft, setSecondsLeft] = useState(600);
  const [refCode, setRefCode] = useState("P9K2M7X4Q1AB");

  const vatAmount = Math.round(subtotal * 0.08);
  const totalAmount = subtotal + vatAmount;

  useEffect(() => {
    if (!open || method !== "VIETQR") return;
    setSecondsLeft(600);
    const idempotencyKey = `vietqr-${orderId}-${totalAmount}`;
    void createVietQrSession(orderId, totalAmount, idempotencyKey)
      .then((res) => setRefCode(res.referenceCode))
      .catch(() => setRefCode(`BF${orderId.replace(/\D/g, "").slice(-4) || "0001"}QR`));
  }, [open, method, orderId, totalAmount]);

  useEffect(() => {
    if (!open || method !== "VIETQR") return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, method]);

  if (!open) return null;

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-[var(--color-bg-canvas,#f8fafc)] rounded-[var(--radius-xl,16px)] p-6 space-y-5 shadow-2xl border border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-slate-900">
            Thanh toán đơn hàng • {tableName} ({orderId})
          </h2>
          <div className="flex items-center gap-2">
            <Badge status="info">US-09 VietQR • Tự động trừ kho &amp; ghi sổ quỹ (US-18)</Badge>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          {/* Left: Method & Totals */}
          <div className="md:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <p className="text-base font-semibold text-slate-900">1. Chọn phương thức thanh toán</p>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: "CASH", label: "Tiền mặt" },
                  { id: "VIETQR", label: "VietQR động" },
                  { id: "CARD", label: "Thẻ / POS" },
                  { id: "MIXED", label: "Hỗn hợp" },
                ] as const
              ).map((m) => (
                <Button
                  key={m.id}
                  size="sm"
                  variant={method === m.id ? "primary" : "secondary"}
                  onClick={() => setMethod(m.id)}
                >
                  {m.label}
                </Button>
              ))}
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Tổng tiền hàng</span>
                <span className="font-semibold text-slate-900">{formatVnd(subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Thuế VAT (8%)</span>
                <span className="font-semibold text-slate-900">{formatVnd(vatAmount)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 text-base">
                <span className="font-semibold text-slate-700">Còn phải thu</span>
                <span className="font-bold text-[var(--color-bg-primary,#0070f4)]">{formatVnd(totalAmount)}</span>
              </div>
            </div>

            <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 space-y-1 text-xs text-slate-700">
              <p className="font-semibold text-emerald-700 text-sm">Xử lý sau thanh toán (US-18 Outbox)</p>
              <p>• Ghi nhận doanh thu vào Cashflow (Quỹ {method === "CASH" ? "Tiền mặt" : "Ngân hàng"})</p>
              <p>• Tự động trừ nguyên liệu Inventory theo công thức (Trigger: PAID)</p>
              <p>• Hỗ trợ Hoàn/Hủy đơn (Manager/Owner): SALE_VOID + ORDER_REFUND</p>
            </div>

            <div className="flex gap-2.5 pt-1">
              <Button variant="secondary" onClick={() => window.print()}>
                In tạm tính (PRE_BILL — Không mở két)
              </Button>
              <Button className="flex-1" onClick={() => onPaid(method)}>
                <CheckCircle2 className="w-4 h-4" />
                Xác nhận đã thu {formatVnd(totalAmount)}
              </Button>
            </div>
          </div>

          {/* Right: Dynamic VietQR */}
          <div className="md:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col items-center justify-center gap-3 text-center">
            {method === "VIETQR" ? (
              <>
                <Badge status={secondsLeft > 0 ? "success" : "danger"}>
                  <Clock className="w-3.5 h-3.5" />
                  {secondsLeft > 0 ? `Phiên hết hạn sau ${mins}:${secs}` : "Phiên VietQR đã hết hạn"}
                </Badge>
                <div className="h-44 w-44 rounded-2xl border-2 border-[var(--color-bg-primary,#0070f4)] bg-blue-50/40 flex items-center justify-center">
                  <QrCode className="w-32 h-32 text-slate-900" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-lg font-bold text-[var(--color-bg-primary,#0070f4)]">{formatVnd(totalAmount)}</p>
                  <p className="text-xs font-semibold text-slate-900">MB Bank (970422) • 0987 654 3210</p>
                  <p className="text-xs text-slate-500">
                    Nội dung CK: <code className="font-mono font-bold text-slate-800">{refCode}</code>
                  </p>
                </div>
                <p className="text-[11px] text-slate-500">
                  Tự động đối soát Transaction Sync qua API Gateway (Idempotency-Key)
                </p>
              </>
            ) : (
              <div className="space-y-2 py-8">
                <p className="text-base font-semibold text-slate-900">Thanh toán {method}</p>
                <p className="text-sm text-slate-500">
                  {method === "CASH"
                    ? "Két tiền sẽ tự động mở sau khi xác nhận thu tiền mặt."
                    : "Quẹt thẻ trên máy POS ngân hàng rồi bấm Xác nhận đã thu."}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
