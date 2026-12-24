import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Pagination, ReadError } from "@/shared/ui/ReadFeedback";
import { useSuppliers } from "@/features/inventory/api/use-inventory";

export const activeFilter = (value: string) => value === "" ? undefined : value === "true";
export function VisibilityFilter({ value, change, disabled = false }: { value: string; change: (value: string) => void; disabled?: boolean }) {
  return <label>Trạng thái nguyên liệu<select value={value} disabled={disabled} onChange={event => change(event.target.value)}><option value="">Tất cả</option><option value="true">Hiển thị trong danh mục</option><option value="false">Đã ẩn</option></select></label>;
}
export function PageSize({ value, change, disabled = false }: { value: number; change: (value: number) => void; disabled?: boolean }) {
  return (
    <label className="bf-page-size">
      <span className="bf-page-size-label">Số dòng mỗi trang</span>
      <select value={value} disabled={disabled} onChange={event => change(Number(event.target.value))}>
        {[20, 50, 100].map(size => <option key={size} value={size}>{size} / trang</option>)}
      </select>
    </label>
  );
}
export function InventoryPagination({ data, busy, change }: { data: { page: number; totalPages: number; totalElements: number }; busy: boolean; change: (value: number) => void }) {
  return <Pagination page={data.page} last={data.page + 1 >= data.totalPages} total={data.totalElements} totalPages={data.totalPages} busy={busy} change={change} />;
}
export function SupplierChoice({ value, change, disabled, legend = "Nhà cung cấp mặc định (không bắt buộc)" }: { value: string; change: (value: string) => void; disabled: boolean; legend?: string }) {
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const query = useSuppliers(page);
  const activeSuppliers = useMemo(() => {
    const rows = query.data?.content.filter(row => row.isActive) ?? [];
    const term = search.trim().toLowerCase();
    return term ? rows.filter(row => row.name.toLowerCase().includes(term)) : rows;
  }, [query.data, search]);

  return (
    <fieldset disabled={disabled} className="bf-supplier-choice">
      <legend>{legend}</legend>
      {query.isPending ? (
        <p role="status" className="text-sm text-slate-500">Đang tải nhà cung cấp…</p>
      ) : query.isError ? (
        <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 items-end">
          <label>
            <span className="inline-flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              Lọc nhanh nhà cung cấp
            </span>
            <input
              type="search"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Nhập tên nhà cung cấp..."
            />
          </label>
          <label>
            Chọn nhà cung cấp hiện hữu
            <select value={value} onChange={event => change(event.target.value)}>
              <option value="">Không chọn</option>
              {value && !activeSuppliers.some(row => row.supplierId === value) && (
                <option value={value}>Nhà cung cấp đã chọn</option>
              )}
              {activeSuppliers.map(row => (
                <option key={row.supplierId} value={row.supplierId}>{row.name}</option>
              ))}
            </select>
          </label>
          {query.data.totalPages > 1 && (
            <div className="cp4-actions sm:col-span-2 !my-0">
              <button type="button" disabled={page === 0 || query.isFetching} onClick={() => setPage(p => p - 1)}>Nhà cung cấp trước</button>
              <span className="text-xs text-slate-500">Trang nhà cung cấp {page + 1} / {query.data.totalPages}</span>
              <button type="button" disabled={page + 1 >= query.data.totalPages || query.isFetching} onClick={() => setPage(p => p + 1)}>Nhà cung cấp sau</button>
            </div>
          )}
        </div>
      )}
    </fieldset>
  );
}
