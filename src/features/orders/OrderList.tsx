import { useState, type ReactNode } from "react";
import { useOrderLookup, type OrderRow } from "./api/order-api";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { shortCode } from "@/shared/auth/useStaffNames";
import { Button } from "@/shared/ui/Button";
import { formatVnd } from "@/shared/lib/format";

const labels: Record<string, string> = {
  DRAFT: "Đơn nháp", PENDING: "Đang xử lý", PAID: "Đã thanh toán",
  PARTIALLY_REFUNDED: "Đã hoàn một phần", REFUNDED: "Đã hoàn tiền", CANCELLED: "Đã hủy",
  REVIEW_UNDERPAID: "Thiếu tiền", REVIEW_OVERPAID: "Thừa tiền", REVIEW_ACCOUNT: "Sai tài khoản",
  REVIEW_SESSION_CLOSED: "Mã thanh toán đã đóng", REVIEW_ORDER_CHANGED: "Đơn đã thay đổi",
  REVIEW_TRANSFER_TIME: "Ngoài thời gian thanh toán", REVIEW_SHIFT_CLOSED: "Ca đã đóng",
  REVIEW_COUNTER_REVOKED: "Quầy bị thu hồi", REVIEW_MULTIPLE_CREDITS: "Nhiều lần chuyển tiền",
};

export function OrderList({ reviews = false, initialSearch = "", action }: {
  reviews?: boolean;
  initialSearch?: string;
  action: (row: OrderRow, refresh: () => void) => ReactNode;
}) {
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState(initialSearch);
  const query = useOrderLookup(reviews, search, page);
  return <section className="my-4 grid gap-3 rounded-xl border bg-white p-4">
    <form className="flex flex-wrap gap-2" onSubmit={event => {
      event.preventDefault();
      const text = String(new FormData(event.currentTarget).get("search") ?? "").trim().replace(/^#/, "");
      if (search === text && !page) void query.refetch();
      setSearch(text); setPage(0);
    }}>
      <input className="min-w-0 flex-1 rounded-lg border px-3" name="search" defaultValue={initialSearch} aria-label="Tra cứu đơn"
        placeholder={reviews ? "Mã đơn hoặc tham chiếu VietQR" : "Đầu mã đơn hoặc số mang đi"}
        maxLength={37} pattern="#?[A-Za-z0-9_\\-]{0,36}" />
      <Button type="submit" disabled={query.isFetching}>Tra cứu</Button>
    </form>
    {query.isError ? <ReadError error={query.error} retry={() => void query.refetch()} /> :
      query.isPending ? <p role="status">Đang tải danh sách…</p> : <>
        {!query.data.length && <p role="status">{reviews ? "Không có giao dịch cần kiểm tra trên trang này." : "Không có đơn phù hợp trên trang này."}</p>}
        {query.data.slice(0,20).map((row,index) => <article key={[row.orderId,row.reference,row.createdAt,row.amount,index].join(":")} className="flex flex-wrap items-center justify-between gap-3 border-t py-3">
          <div><strong>Đơn {shortCode(row.orderId)} {row.queueNo && "· Mang đi " + row.queueNo}</strong>
            <p>{new Date(row.createdAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</p>
            <p>{labels[row.reviewStatus ?? row.status] ?? "Cần kiểm tra"}</p>
            {reviews && <p>{row.reference} · {row.amount != null && formatVnd(row.amount)}</p>}
          </div>
          {action(row, () => void query.refetch())}
        </article>)}
        <div className="flex items-center justify-between">
          <Button variant="secondary" disabled={!page} onClick={() => setPage(page-1)}>Trang trước</Button>
          Trang {page+1}
          <Button variant="secondary" disabled={query.data.length <= 20} onClick={() => setPage(page+1)}>Trang sau</Button>
        </div>
      </>}
  </section>;
}
