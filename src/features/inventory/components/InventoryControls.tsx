import { useState } from "react";
import { Pagination, ReadError } from "@/shared/ui/ReadFeedback";
import { useSuppliers } from "@/features/inventory/api/use-inventory";

export const activeFilter = (value: string) => value === "" ? undefined : value === "true";
export function VisibilityFilter({ value, change, disabled = false }: { value: string; change: (value: string) => void; disabled?: boolean }) {
  return <label>Trạng thái nguyên liệu<select value={value} disabled={disabled} onChange={event => change(event.target.value)}><option value="">Tất cả</option><option value="true">Hiển thị trong danh mục</option><option value="false">Đã ẩn</option></select></label>;
}
export function PageSize({ value, change, disabled = false }: { value: number; change: (value: number) => void; disabled?: boolean }) {
  return <label>Số dòng mỗi trang<select value={value} disabled={disabled} onChange={event => change(Number(event.target.value))}>{[20, 50, 100].map(size => <option key={size} value={size}>{size}</option>)}</select></label>;
}
export function InventoryPagination({ data, busy, change }: { data: { page: number; totalPages: number; totalElements: number }; busy: boolean; change: (value: number) => void }) {
  return <Pagination page={data.page} last={data.page + 1 >= data.totalPages} total={data.totalElements} busy={busy} change={change} />;
}
export function SupplierChoice({ value, change, disabled, legend = "Nhà cung cấp mặc định (không bắt buộc)" }: { value: string; change: (value: string) => void; disabled: boolean; legend?: string }) {
  const [page, setPage] = useState(0); const query = useSuppliers(page);
  return <fieldset disabled={disabled}><legend>{legend}</legend>{query.isPending ? <p role="status">Đang tải nhà cung cấp…</p> : query.isError ? <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} /> : <>
    <label>Chọn nhà cung cấp hiện hữu<select value={value} onChange={event => change(event.target.value)}><option value="">Không chọn</option>{value && !query.data.content.some(row => row.supplierId === value) && <option value={value}>Nhà cung cấp đã chọn ({value})</option>}{query.data.content.filter(row => row.isActive).map(row => <option key={row.supplierId} value={row.supplierId}>{row.name}</option>)}</select></label>
    <div className="cp4-actions"><button type="button" disabled={page === 0 || query.isFetching} onClick={() => setPage(p => p - 1)}>Nhà cung cấp trước</button><span>Trang nhà cung cấp {page + 1}</span><button type="button" disabled={page + 1 >= query.data.totalPages || query.isFetching} onClick={() => setPage(p => p + 1)}>Nhà cung cấp sau</button></div>
  </>}</fieldset>;
}
