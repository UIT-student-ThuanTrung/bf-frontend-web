import { Link, useSearchParams } from "react-router";
import { refundOrderId } from "@/features/pos/api/refund";
import { PosRefundPage } from "@/features/pos/pages/PosRefundPage";

export function OrdersRefundPage() {
  const [params] = useSearchParams();
  const orderId = refundOrderId.safeParse(params.get("orderId"));

  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold text-slate-900">Quản lý đơn hàng</h1>
      <Link to="/pos/tables" className="inline-flex min-h-11 items-center rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white hover:bg-blue-800">
        Mở POS để tạo đơn
      </Link>
    </header>
    <PosRefundPage admin initialOrderId={orderId.success ? orderId.data : undefined} />
  </div>;
}
