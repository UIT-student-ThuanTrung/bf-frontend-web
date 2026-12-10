import { useState, type FormEvent } from "react";
import { refundOrder, type OrderRecord } from "@/features/orders/api/order-api";
import { useSession } from "@/shared/auth/useSession";
import { formatVnd } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

const INITIAL_ORDERS: OrderRecord[] = [
  {
    orderId: "ord-0001",
    orderCode: "ORD-0001",
    tableName: "Bàn 05",
    cashierName: "Nguyễn Văn Minh",
    paymentMethod: "VIETQR",
    paymentRef: "P9K2M7X4Q1AB",
    subtotal: 164000,
    vatAmount: 13120,
    totalAmount: 177120,
    status: "PAID",
    version: 5,
    paidAt: "14:25",
    operations: [
      {
        operationId: "op-cf-1",
        target: "CASHFLOW",
        eventType: "ORDER_PAYMENT",
        summary: "Ghi thu +177.120đ vào Quỹ BANK • 1 lần thử",
        attempts: 1,
        status: "ACKNOWLEDGED",
      },
      {
        operationId: "op-inv-1",
        target: "INVENTORY",
        eventType: "CONSUME (Trigger: PAID)",
        summary: "Trừ 0.189kg Thịt bò, 0.361l Nước dùng • 1 lần thử",
        attempts: 1,
        status: "ACKNOWLEDGED",
      },
      {
        operationId: "op-inv-2",
        target: "INVENTORY",
        eventType: "CONSUME (Trà sữa)",
        summary: "Trừ 0.100kg Trân châu • 2 lần thử (Retry exponential backoff OK)",
        attempts: 2,
        status: "ACKNOWLEDGED",
      },
      {
        operationId: "op-tb-1",
        target: "TABLE",
        eventType: "RELEASED",
        summary: "Giải phóng bàn 05 & cập nhật claim_epoch • 1 lần thử",
        attempts: 1,
        status: "ACKNOWLEDGED",
      },
    ],
  },
  {
    orderId: "ord-0002",
    orderCode: "ORD-0002",
    tableName: "Bàn 02",
    cashierName: "Nguyễn Văn Minh",
    paymentMethod: "CASH",
    subtotal: 95000,
    vatAmount: 7600,
    totalAmount: 102600,
    status: "PAID",
    version: 3,
    paidAt: "14:40",
    operations: [
      {
        operationId: "op-cf-2",
        target: "CASHFLOW",
        eventType: "ORDER_PAYMENT",
        summary: "Ghi thu +102.600đ vào Quỹ CASH • 1 lần thử",
        attempts: 1,
        status: "ACKNOWLEDGED",
      },
      {
        operationId: "op-inv-3",
        target: "INVENTORY",
        eventType: "CONSUME (Trigger: PAID)",
        summary: "Đang thử lại lần 3 (backoff 8s)",
        attempts: 3,
        status: "RETRYING",
      },
    ],
  },
];

/**
 * Figma CRUD-04 — Chi tiết Đơn hàng, Trạng thái Outbox (GET .../operations/{opId}) & Hoàn/Hủy đơn (POST .../refund • US-18).
 */
export function OrdersRefundPage() {
  const session = useSession();
  const canRefund = !session || session.claims.role === "OWNER" || session.claims.role === "MANAGER";

  const [orders, setOrders] = useState<OrderRecord[]>(INITIAL_ORDERS);
  const [selectedId, setSelectedId] = useState<string>(INITIAL_ORDERS[0].orderId);
  const [reason, setReason] = useState("");
  const [fundType, setFundType] = useState<"CASH" | "BANK">("BANK");
  const [feedback, setFeedback] = useState<string | null>(null);

  const selected = orders.find((o) => o.orderId === selectedId) ?? orders[0];

  async function handleRefund(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!selected || selected.status !== "PAID") return;
    if (!reason.trim()) {
      setFeedback("Vui lòng nhập lý do hoàn/hủy đơn.");
      return;
    }

    const idempotencyKey = `refund-${selected.orderId}-${Date.now()}`;
    const updated: OrderRecord = {
      ...selected,
      status: "REFUNDED",
      version: selected.version + 1,
      operations: [
        ...selected.operations,
        {
          operationId: `op-rf-cf-${Date.now()}`,
          target: "CASHFLOW",
          eventType: "ORDER_REFUND (direction = OUT)",
          summary: `Chi hoàn -${formatVnd(selected.totalAmount)} từ Quỹ ${fundType} • Idempotent`,
          attempts: 1,
          status: "ACKNOWLEDGED",
        },
        {
          operationId: `op-rf-inv-${Date.now()}`,
          target: "INVENTORY",
          eventType: "REVERSE_SALE (SALE_VOID)",
          summary: "Hoàn tồn kho nguyên liệu & lô bán thành phẩm • Idempotent",
          attempts: 1,
          status: "ACKNOWLEDGED",
        },
      ],
    };

    setOrders((prev) => prev.map((o) => (o.orderId === selected.orderId ? updated : o)));
    setReason("");
    setFeedback(`Đã chuyển ${selected.orderCode} sang REFUNDED, đẩy ORDER_REFUND (${fundType}) và SALE_VOID.`);

    try {
      await refundOrder(selected.orderId, { reason: reason.trim(), fundType }, idempotencyKey);
    } catch {
      // Optimistic state kept when offline
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Quản lý Đơn hàng, Trạng thái Outbox &amp; Hoàn/Hủy đơn (US-18)
        </h1>
        <p className="text-sm text-slate-600">
          Tra cứu đồng bộ <code>GET /api/v1/orders/&#123;id&#125;/operations/&#123;opId&#125;</code> &amp; hoàn đơn{" "}
          <code>POST /api/v1/orders/&#123;id&#125;/refund</code> (PAID → REFUNDED)
        </p>
      </div>

      {/* Order selector pills */}
      <div className="flex flex-wrap gap-2">
        {orders.map((o) => (
          <button
            key={o.orderId}
            type="button"
            onClick={() => {
              setSelectedId(o.orderId);
              setFundType(o.paymentMethod === "CASH" ? "CASH" : "BANK");
              setFeedback(null);
            }}
            className={`px-4 py-2 rounded-xl text-sm font-semibold border transition-all flex items-center gap-2 ${
              o.orderId === selected.orderId
                ? "bg-[var(--color-bg-primary-soft,#eff6ff)] border-[var(--color-bg-primary,#0070f4)] text-[var(--color-bg-primary,#0070f4)]"
                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <span>
              {o.orderCode} ({o.tableName})
            </span>
            <Badge status={o.status === "PAID" ? "success" : "danger"}>{o.status}</Badge>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Order Detail & Outbox Operations */}
        <div className="lg:col-span-7 bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">
              Chi tiết Đơn hàng {selected.orderCode} ({selected.tableName})
            </h2>
            <Badge status={selected.status === "PAID" ? "success" : "danger"}>
              Status: {selected.status} • v{selected.version}
            </Badge>
          </div>
          <p className="text-xs text-slate-600">
            Thu ngân: {selected.cashierName} • Thanh toán: {selected.paymentMethod}{" "}
            <strong>{formatVnd(selected.totalAmount)}</strong>{" "}
            {selected.paymentRef ? `(${selected.paymentRef})` : ""} • {selected.paidAt}
          </p>

          <p className="text-sm font-semibold text-slate-900 pt-2">
            Trạng thái Đồng bộ Outbox (GET .../operations/&#123;operationId&#125;)
          </p>
          <div className="space-y-2.5">
            {selected.operations.map((op) => (
              <div
                key={op.operationId}
                className="flex items-center justify-between gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {op.target} ({op.eventType})
                  </p>
                  <p className="text-xs text-slate-500">{op.summary}</p>
                </div>
                <Badge
                  status={
                    op.status === "ACKNOWLEDGED"
                      ? "success"
                      : op.status === "QUARANTINED"
                        ? "danger"
                        : "warning"
                  }
                >
                  {op.status}
                </Badge>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Refund Panel (CRUD-04 red border) */}
        <form
          onSubmit={handleRefund}
          className="lg:col-span-5 bg-white border-2 border-[var(--color-status-danger,#ef4444)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4 h-fit"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-slate-900">Hoàn / Hủy Đơn Đã Thanh Toán</h2>
            <Badge status="danger">MANAGER / OWNER</Badge>
          </div>
          <p className="text-xs text-slate-600">
            Chuyển trạng thái <strong>PAID → REFUNDED</strong>, giải phóng bàn, đẩy{" "}
            <code>ORDER_REFUND (direction = OUT)</code> sang Cashflow và <code>REVERSE_SALE (SALE_VOID)</code> sang
            Inventory (có Idempotency-Key chống hoàn trùng).
          </p>

          <div className="space-y-1.5">
            <label htmlFor="rf-fund" className="text-xs font-semibold text-slate-700">
              Quỹ hoàn tiền (Cashflow)
            </label>
            <select
              id="rf-fund"
              value={fundType}
              onChange={(e) => setFundType(e.target.value as "CASH" | "BANK")}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="BANK">Quỹ Ngân hàng (BANK / VietQR)</option>
              <option value="CASH">Quỹ Tiền mặt (CASH)</option>
            </select>
          </div>

          <Input
            id="rf-reason"
            label="Lý do hoàn / hủy đơn (bắt buộc)"
            placeholder="Ví dụ: Khách đổi món / thanh toán nhầm bàn..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={selected.status !== "PAID" || !canRefund}
          />

          {feedback && (
            <p className="text-xs bg-emerald-50 text-emerald-800 border border-emerald-200 px-3 py-2 rounded-lg">
              {feedback}
            </p>
          )}

          <Button
            type="submit"
            variant="danger"
            disabled={selected.status !== "PAID" || !canRefund}
            className="w-full"
          >
            {selected.status === "REFUNDED"
              ? "Đơn hàng đã được hoàn (REFUNDED)"
              : `Xác nhận hoàn ${formatVnd(selected.totalAmount)} & Hoàn kho`}
          </Button>
        </form>
      </div>
    </div>
  );
}
