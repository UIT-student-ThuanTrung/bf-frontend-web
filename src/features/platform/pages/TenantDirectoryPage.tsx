import { useState } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/shared/auth/useSession";
import { formatDateTime } from "@/shared/lib/date-time";
import { metrics, tenants, platformKey } from "@/features/platform/api/platform-api";
import { Pagination, ReadError } from "@/features/platform/components/ReadFeedback";

export function TenantDirectoryPage() {
  const session = useSession();
  const actor = session?.claims.subject ?? "";
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [status, setStatus] = useState("");
  const [plan, setPlan] = useState("");
  const [page, setPage] = useState(0);
  const list = useQuery({
    queryKey: [...platformKey(actor), "tenants", filter, status, plan, page],
    enabled: !!session,
    queryFn: ({ signal }) => tenants({ search: filter || undefined, status: status || undefined, plan: plan || undefined, page, size: 20, sort: "createdAt,desc" }, signal),
  });
  const summary = useQuery({
    queryKey: [...platformKey(actor), "metrics"],
    enabled: !!session,
    queryFn: ({ signal }) => metrics(signal),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Gian hàng trên nền tảng</h1>
        <p className="mt-1 text-sm text-slate-500">Quản lý vòng đời gian hàng, gói dịch vụ và trạng thái hoạt động toàn hệ thống.</p>
      </div>

      <section aria-label="Thống kê gian hàng">
        {summary.isPending ? (
          <p role="status" className="text-sm text-slate-500">Đang tải thống kê…</p>
        ) : summary.isError ? (
          <ReadError error={summary.error} busy={summary.isFetching} retry={() => void summary.refetch()} />
        ) : (
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Tổng gian hàng</dt>
              <dd className="mt-2 text-2xl font-bold text-[#0070F4] tabular-nums">{summary.data.totalTenants ?? "—"}</dd>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-sm">
              <dt className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Hoạt động</dt>
              <dd className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">{summary.data.activeTenants ?? "—"}</dd>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5 shadow-sm">
              <dt className="text-xs font-semibold uppercase tracking-wider text-amber-700">Tạm khóa</dt>
              <dd className="mt-2 text-2xl font-bold text-amber-700 tabular-nums">{summary.data.suspendedTenants ?? "—"}</dd>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Ngừng hoạt động</dt>
              <dd className="mt-2 text-2xl font-bold text-slate-700 tabular-nums">{summary.data.inactiveTenants ?? "—"}</dd>
            </div>
          </dl>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
        <form className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 items-end" onSubmit={e => { e.preventDefault(); setPage(0); setFilter(search.trim()); }}>
          <label className="grid gap-1.5 text-sm font-medium text-slate-700">
            Tìm theo mã, SĐT hoặc email
            <input className="rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Nhập từ khóa…" value={search} onChange={e => setSearch(e.target.value)} />
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-slate-700">
            Trạng thái
            <select className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={status} onChange={e => { setPage(0); setStatus(e.target.value); }}>
              <option value="">Tất cả</option>
              <option value="ACTIVE">Hoạt động</option>
              <option value="SUSPENDED">Tạm khóa</option>
              <option value="INACTIVE">Ngừng hoạt động</option>
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-slate-700">
            Gói dịch vụ
            <select className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={plan} onChange={e => { setPage(0); setPlan(e.target.value); }}>
              <option value="">Tất cả</option>
              {["FREE_TRIAL", "STARTER", "GROWTH", "ENTERPRISE"].map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
          <button className="rounded-lg bg-[#0070F4] px-4 py-2 text-sm font-semibold text-white hover:bg-[#005CD1]">Tìm kiếm</button>
        </form>

        {list.isPending ? (
          <p role="status" className="text-sm text-slate-500">Đang tải danh sách…</p>
        ) : list.isError ? (
          <ReadError error={list.error} busy={list.isFetching} retry={() => void list.refetch()} />
        ) : (
          <>
            {list.data.content.length === 0 ? (
              <p role="status" className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">Không có gian hàng phù hợp bộ lọc.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200" tabIndex={0} role="region" aria-label="Danh sách gian hàng có thể cuộn ngang">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Tên / Mã</th>
                      <th className="px-4 py-3 font-semibold">Trạng thái</th>
                      <th className="px-4 py-3 font-semibold">Gói</th>
                      <th className="px-4 py-3 font-semibold">Ngày hết hạn</th>
                      <th className="px-4 py-3 font-semibold">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {list.data.content.map(t => (
                      <tr key={t.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <strong className="text-slate-900">{t.tenantName}</strong>
                          <div className="mt-1">
                            <code className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">{t.tenantCode}</code>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={t.status === "ACTIVE"
                            ? "inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700"
                            : t.status === "SUSPENDED"
                              ? "inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700"
                              : "inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600"}
                          >
                            {t.status === "ACTIVE" ? "Hoạt động" : t.status === "SUSPENDED" ? "Tạm khóa" : "Ngừng hoạt động"}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">{t.subscriptionPlan}</span>
                        </td>
                        <td className="px-4 py-3 text-slate-600 tabular-nums">{formatDateTime(t.planExpiresAt)}</td>
                        <td className="px-4 py-3">
                          <Link
                            className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            to={`/platform/tenants/${encodeURIComponent(t.id)}`}
                          >
                            Chi tiết {t.tenantCode}
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pagination page={list.data.pageNumber} last={list.data.isLast} total={list.data.totalElements} busy={list.isFetching} change={setPage} />
          </>
        )}
      </section>
    </div>
  );
}
