import { useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { useOrderLookup, type OrderRow } from "./api/order-api";
import { Pagination, ReadError } from "@/shared/ui/ReadFeedback";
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
  return <section className="my-4 grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <form className="!flex flex-wrap items-center gap-2.5" onSubmit={event => {
      event.preventDefault();
      const text = String(new FormData(event.currentTarget).get("search") ?? "").trim().replace(/^#/, "");
      if (search === text && !page) void query.refetch();
      setSearch(text); setPage(0);
    }}>
      <div className="relative min-w-[220px] flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm" name="search" defaultValue={initialSearch} aria-label="Tra cứu đơn"
          placeholder={reviews ? "Mã đơn hoặc tham chiếu VietQR" : "Đầu mã đơn hoặc số mang đi"}
          maxLength={37} pattern="#?[A-Za-z0-9_\\-]{0,36}" />
      </div>
      <Button type="submit" disabled={query.isFetching}>Tra cứu</Button>
    </form>
    {query.isError ? <ReadError error={query.error} retry={() => void query.refetch()} /> :
      query.isPending ? <p role="status">Đang tải danh sách…</p> : <>
        {!query.data.length && <p role="status" className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">{reviews ? "Không có giao dịch cần kiểm tra trên trang này." : "Không có đơn phù hợp trên trang này."}</p>}
        <div className="divide-y divide-slate-100">
          {query.data.slice(0,20).map((row,index) => <article key={[row.orderId,row.reference,row.createdAt,row.amount,index].join(":")} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <strong className="text-sm font-bold text-slate-900">Đơn {shortCode(row.orderId)} {row.queueNo && "· Mang đi " + row.queueNo}</strong>
                <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  row.status === "PAID" ? "bg-emerald-50 text-emerald-700"
                    : row.status === "CANCELLED" || row.status === "REFUNDED" ? "bg-rose-50 text-rose-700"
                      : "bg-amber-50 text-amber-800"
                }`}>{labels[row.reviewStatus ?? row.status] ?? "Cần kiểm tra"}</span>
              </div>
              <p className="m-0 text-xs text-slate-500">{new Date(row.createdAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</p>
              {reviews && <p className="m-0 text-xs font-medium text-slate-700">{row.reference} · {row.amount != null && formatVnd(row.amount)}</p>}
            </div>
            {action(row, () => void query.refetch())}
          </article>)}
        </div>
        <div className="border-t border-slate-100 pt-2">
          <Pagination
            page={page}
            last={query.data.length <= 20}
            total={page * 20 + Math.min(query.data.length, 20)}
            busy={query.isFetching}
            change={setPage}
          />
        </div>
      </>}
  </section>;
}
