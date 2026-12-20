import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { listOrderHistory, orderStatusLabels } from "@/features/orders/api/order-api";
import { refundOrderId } from "@/features/pos/api/refund";
import { PosRefundPage } from "@/features/pos/pages/PosRefundPage";
import { getSessionEpoch } from "@/shared/auth/session";
import { useSession } from "@/shared/auth/useSession";
import { formatVnd } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { ApiError } from "@/shared/api/client";

const dateFormat = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short",
});

export function OrdersRefundPage() {
  const [params] = useSearchParams();
  const orderId = refundOrderId.safeParse(params.get("orderId"));
  const requestedPage = Number(params.get("page") ?? "0");
  const page = Number.isInteger(requestedPage) && requestedPage >= 0 && requestedPage <= 2_147_483_647
    ? requestedPage : 0;

  if (orderId.success) return <PosRefundPage initialOrderId={orderId.data} listPage={page} />;
  return <OrderHistory key={getSessionEpoch()} page={page} />;
}

function OrderHistory({ page }: { page: number }) {
  const claims = useSession()?.claims;
  const [, setParams] = useSearchParams();
  const history = useQuery({
    queryKey: ["admin", "order-history", claims?.tenantId, claims?.branchId, getSessionEpoch(), page],
    queryFn: ({ signal }) => listOrderHistory(page, signal),
    enabled: Boolean(claims?.branchId),
    retry: false,
    refetchOnMount: "always",
  });

  return <section className="space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <h1 className="text-2xl font-bold text-slate-900">Quản lý đơn hàng</h1>
      <Link
        to="/pos/tables"
        className="inline-flex min-h-11 items-center rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
      >
        Mở POS để tạo đơn
      </Link>
    </header>
    {!claims?.branchId ? <p role="status">Chọn chi nhánh trên thanh điều hướng để xem đơn hàng.</p>
      : history.isPending ? <p role="status">Đang tải đơn hàng…</p>
      : history.isError ? <ReadError error={history.error} busy={history.isFetching} retry={() => void history.refetch()}
        message={history.error instanceof ApiError && history.error.status === 405
          ? "Máy chủ đang chạy bản chưa hỗ trợ danh sách đơn hàng. Hãy tải lại sau khi cập nhật Order Service."
          : undefined} />
      : history.data && <>
        {history.data.entries.length ? <ul aria-label="Danh sách đơn hàng" className="divide-y rounded-xl border border-slate-200 bg-white">
          {history.data.entries.map(order => <li
            key={order.orderId}
            className="grid gap-2 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <strong className="text-sm text-slate-900">
                  {order.orderType === "TAKEAWAY" ? `Mang đi${order.queueNo ? " #" + order.queueNo : ""}` : "Đơn tại bàn"}
                </strong>
                <Badge status={order.status === "PAID" ? "success" : "neutral"}>{orderStatusLabels[order.status]}</Badge>
              </div>
              <p className="mt-1 text-sm text-slate-600">
                {dateFormat.format(new Date(order.createdAt))}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 text-sm">
              <span className="font-medium text-slate-700">Đã thu {formatVnd(order.paidTotal)}</span>
              <Link className="inline-flex min-h-11 items-center font-semibold text-blue-700 hover:underline"
                to={{ search: new URLSearchParams({ orderId: order.orderId, page: String(page) }).toString() }}
                aria-label={"Xem chi tiết đơn lúc " + dateFormat.format(new Date(order.createdAt))}>
                Xem chi tiết
              </Link>
            </div>
          </li>)}
        </ul> : <p role="status" className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-slate-600">
          {page === 0 ? "Chi nhánh chưa có đơn hàng." : "Trang này không còn đơn hàng."}
        </p>}
        {(page > 0 || history.data.hasMore) && <nav aria-label="Phân trang đơn hàng" className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" disabled={page === 0 || history.isFetching} onClick={() => setParams({ page: String(page - 1) })}>Trang trước</Button>
          <span className="text-sm">Trang {page + 1}</span>
          <Button variant="secondary" disabled={!history.data.hasMore || history.isFetching} onClick={() => setParams({ page: String(page + 1) })}>Trang sau</Button>
        </nav>}
      </>}
  </section>;
}
