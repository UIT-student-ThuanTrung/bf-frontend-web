import { useState } from "react";
import { X, Printer, ArrowRightLeft, Merge, Split, Trash2, CheckCircle, CreditCard, Banknote, QrCode } from "lucide-react";
import { formatVnd } from "@/shared/lib/format";
import type { PosTable } from "@/features/pos/types";

export interface OrderItem {
  id: string;
  name: string;
  quantity: number;
  price: number;
  note?: string;
  status: "QUEUED" | "COOKING" | "DONE" | "CANCELLED";
}

interface OrderModalProps {
  table: PosTable;
  onClose: () => void;
  onTableUpdate: (tableId: string, updates: Partial<PosTable>) => void;
}

export function OrderModal({ table, onClose, onTableUpdate }: OrderModalProps) {
  const [items, setItems] = useState<OrderItem[]>([
    { id: "i1", name: "Cà phê Sữa Đá", quantity: 2, price: 35000, note: "Ít ngọt", status: "COOKING" },
    { id: "i2", name: "Trà Đào Cam Sả", quantity: 1, price: 45000, status: "QUEUED" },
    { id: "i3", name: "Bánh Croissant", quantity: 1, price: 30000, status: "DONE" },
  ]);

  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [includeServiceFee, setIncludeServiceFee] = useState<boolean>(false);
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "TRANSFER" | "CARD">("CASH");
  const [cashTendered, setCashTendered] = useState<number>(200000);
  const [notification, setNotification] = useState<string | null>(null);

  // Calculations
  const activeItems = items.filter((i) => i.status !== "CANCELLED");
  const subtotal = activeItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const discountAmount = Math.round((subtotal * discountPercent) / 100);
  const serviceFeeAmount = includeServiceFee ? Math.round((subtotal - discountAmount) * 0.05) : 0;
  const vatAmount = Math.round((subtotal - discountAmount + serviceFeeAmount) * 0.08);
  const grandTotal = subtotal - discountAmount + serviceFeeAmount + vatAmount;
  const changeDue = Math.max(0, cashTendered - grandTotal);

  const handleCancelItem = (itemId: string) => {
    const reason = prompt("Lý do hủy món (US-29):", "Khách đổi ý");
    if (!reason) return;
    setItems((prev) =>
      prev.map((i) => (i.id === itemId ? { ...i, status: "CANCELLED" as const, note: `HỦY: ${reason}` } : i)),
    );
    setNotification("Đã hủy món và gửi thông báo tới Bếp/KDS");
  };

  const handleMoveTable = () => {
    const newTable = prompt("Nhập số bàn chuyển đến (US-28):", "Bàn 02");
    if (newTable) {
      setNotification(`Đã chuyển order từ ${table.name} sang ${newTable}`);
      onTableUpdate(table.id, { status: "AVAILABLE", totalAmount: 0, guestCount: 0 });
      setTimeout(onClose, 1000);
    }
  };

  const handleMergeOrder = () => {
    const mergeWith = prompt("Nhập số bàn cần gộp vào đây (US-28):", "Bàn 04");
    if (mergeWith) {
      setNotification(`Đã gộp order của ${mergeWith} vào ${table.name}`);
    }
  };

  const handleSplitOrder = () => {
    prompt("Chọn món cần tách sang hóa đơn mới (US-28):", "1x Cà phê Sữa Đá");
    setNotification("Đã tách hóa đơn thành công!");
  };

  const handlePrint = (type: "PRE_BILL" | "RECEIPT") => {
    const title = type === "PRE_BILL" ? "PHIẾU TẠM TÍNH" : "HÓA ĐƠN THANH TOÁN";
    alert(`[MÁY IN NHIỆT ESC/POS] Đang in ${title} cho ${table.name}...\nTổng tiền: ${formatVnd(grandTotal)}`);
  };

  const handleCompletePayment = () => {
    alert(`Thanh toán thành công ${formatVnd(grandTotal)} qua ${paymentMethod}! Bàn ${table.name} đã được trả.`);
    onTableUpdate(table.id, { status: "AVAILABLE", totalAmount: 0, guestCount: 0 });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-extrabold">{table.name}</h2>
              <span className="text-xs px-2 py-0.5 rounded font-semibold bg-emerald-500 text-slate-950">
                Đang phục vụ
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">Khu vực: {table.area} • Mã đơn: #ORD-0891</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {notification && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2 text-xs font-semibold text-emerald-800 flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-600" />
            {notification}
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-5 gap-6">
          {/* Items & Table Actions (3 cols) */}
          <div className="md:col-span-3 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-800 text-sm">Danh sách món gọi</h3>
              {/* Operations: Move / Merge / Split */}
              <div className="flex gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={handleMoveTable}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 flex items-center gap-1 font-semibold text-slate-700"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" /> Chuyển
                </button>
                <button
                  type="button"
                  onClick={handleMergeOrder}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 flex items-center gap-1 font-semibold text-slate-700"
                >
                  <Merge className="w-3.5 h-3.5" /> Gộp
                </button>
                <button
                  type="button"
                  onClick={handleSplitOrder}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 flex items-center gap-1 font-semibold text-slate-700"
                >
                  <Split className="w-3.5 h-3.5" /> Tách
                </button>
              </div>
            </div>

            {/* Items Table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
              {items.map((item) => {
                const isCancelled = item.status === "CANCELLED";
                return (
                  <div
                    key={item.id}
                    className={`p-3 flex items-center justify-between text-sm ${
                      isCancelled ? "bg-rose-50/50 opacity-50 line-through" : "hover:bg-slate-50"
                    }`}
                  >
                    <div>
                      <div className="font-bold text-slate-900 flex items-center gap-2">
                        <span>{item.name}</span>
                        <span className="text-xs px-1.5 py-0.5 rounded font-medium bg-slate-100 text-slate-600">
                          {item.status}
                        </span>
                      </div>
                      {item.note && <p className="text-xs text-rose-500 font-medium mt-0.5">{item.note}</p>}
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <span className="font-bold text-slate-800">
                          {item.quantity} x {formatVnd(item.price)}
                        </span>
                        <div className="text-xs font-semibold text-emerald-600">
                          {formatVnd(item.quantity * item.price)}
                        </div>
                      </div>
                      {!isCancelled && (
                        <button
                          type="button"
                          onClick={() => handleCancelItem(item.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors"
                          title="Hủy món (US-29)"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Quick Print actions */}
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => handlePrint("PRE_BILL")}
                className="flex-1 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 font-bold text-xs flex items-center justify-center gap-1.5 text-slate-700"
              >
                <Printer className="w-4 h-4" /> In tạm tính
              </button>
              <button
                type="button"
                onClick={() => handlePrint("RECEIPT")}
                className="flex-1 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 font-bold text-xs flex items-center justify-center gap-1.5 text-slate-700"
              >
                <Printer className="w-4 h-4" /> In hóa đơn
              </button>
            </div>
          </div>

          {/* Payment & Breakdown (2 cols) */}
          <div className="md:col-span-2 bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-col justify-between space-y-4">
            <div>
              <h3 className="font-bold text-slate-800 text-sm mb-3">Thanh toán & Chiết khấu</h3>

              {/* Discounts & Fee */}
              <div className="space-y-2 mb-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-medium">Giảm giá (%)</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={discountPercent}
                    onChange={(e) => setDiscountPercent(Number(e.target.value))}
                    className="w-16 px-2 py-1 rounded border border-slate-300 text-right font-bold"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <label htmlFor="service-fee" className="text-slate-600 font-medium cursor-pointer">
                    Phí phục vụ (5%)
                  </label>
                  <input
                    id="service-fee"
                    type="checkbox"
                    checked={includeServiceFee}
                    onChange={(e) => setIncludeServiceFee(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-600"
                  />
                </div>
              </div>

              {/* Payment Methods */}
              <div className="mb-4">
                <span className="text-xs font-medium text-slate-600 block mb-1.5">Hình thức</span>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("CASH")}
                    className={`p-2 rounded-lg border text-xs font-bold flex flex-col items-center gap-1 transition-all ${
                      paymentMethod === "CASH"
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    <Banknote className="w-4 h-4" /> Tiền mặt
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("TRANSFER")}
                    className={`p-2 rounded-lg border text-xs font-bold flex flex-col items-center gap-1 transition-all ${
                      paymentMethod === "TRANSFER"
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    <QrCode className="w-4 h-4" /> VietQR
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("CARD")}
                    className={`p-2 rounded-lg border text-xs font-bold flex flex-col items-center gap-1 transition-all ${
                      paymentMethod === "CARD"
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    <CreditCard className="w-4 h-4" /> Thẻ
                  </button>
                </div>
              </div>

              {paymentMethod === "CASH" && (
                <div className="p-2.5 bg-white rounded-lg border border-slate-200 text-xs space-y-1 mb-4">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Khách đưa:</span>
                    <input
                      type="number"
                      value={cashTendered}
                      onChange={(e) => setCashTendered(Number(e.target.value))}
                      className="w-24 px-2 py-0.5 rounded border border-slate-300 text-right font-bold"
                    />
                  </div>
                  <div className="flex items-center justify-between font-bold text-emerald-700">
                    <span>Tiền thối lại:</span>
                    <span>{formatVnd(changeDue)}</span>
                  </div>
                </div>
              )}

              {/* Financial Breakdown */}
              <div className="space-y-1.5 text-xs border-t border-slate-200 pt-3">
                <div className="flex justify-between text-slate-600">
                  <span>Tạm tính:</span>
                  <span>{formatVnd(subtotal)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-rose-600">
                    <span>Giảm giá ({discountPercent}%):</span>
                    <span>-{formatVnd(discountAmount)}</span>
                  </div>
                )}
                {serviceFeeAmount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Phí dịch vụ:</span>
                    <span>{formatVnd(serviceFeeAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>Thuế VAT (8%):</span>
                  <span>{formatVnd(vatAmount)}</span>
                </div>
                <div className="flex justify-between text-sm font-extrabold text-slate-900 pt-2 border-t border-slate-200">
                  <span>TỔNG CỘNG:</span>
                  <span className="text-emerald-700">{formatVnd(grandTotal)}</span>
                </div>
              </div>
            </div>

            {/* Pay and Close */}
            <button
              type="button"
              onClick={handleCompletePayment}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white rounded-xl font-bold text-sm shadow-md transition-all active:scale-[0.98]"
            >
              Thanh toán & Trả bàn
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
