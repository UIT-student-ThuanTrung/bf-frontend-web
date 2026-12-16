import { StockAlerts } from "./StockAlerts";
import { useState } from "react";
import { ApiError } from "@/shared/api/client";
import { formatVnd } from "@/shared/lib/format";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { exportBalances, saveWorkbook, type BalanceFilters } from "@/features/inventory/api/inventory-api";
import { useBalances } from "@/features/inventory/api/use-inventory";
import { MissingBranch, useInventoryAction, useInventoryContext } from "@/features/inventory/components/InventoryContext";
import { activeFilter, InventoryPagination, PageSize, VisibilityFilter } from "@/features/inventory/components/InventoryControls";
import { StockCard } from "@/features/inventory/components/StockCard";
import { formatCost, formatQuantity } from "@/features/inventory/lib/inventory-format";

export function StockBalances({ initialIngredientId = "" }: { initialIngredientId?: string }) {
  const context = useInventoryContext(); const action = useInventoryAction();
  const [search, setSearch] = useState(""); const [q, setQ] = useState(""); const [active, setActive] = useState(""); const [below, setBelow] = useState(false);
  const [page, setPage] = useState(0); const [size, setSize] = useState(20); const [selected, setSelected] = useState(initialIngredientId);
  const [notice, setNotice] = useState(""); const [limit, setLimit] = useState(false);
  const filters: BalanceFilters = { q, isActive: activeFilter(active), belowMin: below ? true : undefined };
  const query = useBalances(filters, page, size, context.ready);
  if (!context.ready) return <section><h1>Tồn kho</h1><MissingBranch /></section>;
  return <section aria-label="Tồn kho hiện tại">
    <h1>Tồn kho</h1><p>Chi nhánh: <strong>{context.branch?.name}</strong>. Chỉ đọc dữ liệu máy chủ; không tạo giao dịch khi xem.</p>
    <StockAlerts />
    <form className="inventory-filters" aria-label="Lọc tồn kho" onSubmit={event => { event.preventDefault(); setQ(search.trim()); setPage(0); setSelected(""); }}>
      <label>Tìm tồn theo tên hoặc mã<input maxLength={120} value={search} onChange={event => setSearch(event.target.value)} /></label>
      <VisibilityFilter value={active} change={value => { setActive(value); setPage(0); setSelected(""); }} />
      <label><span><input type="checkbox" checked={below} onChange={event => { setBelow(event.target.checked); setPage(0); setSelected(""); }} />Chỉ dưới tồn tối thiểu</span></label>
      <PageSize value={size} change={value => { setSize(value); setPage(0); }} /><button className="primary">Áp dụng tồn kho</button>
      <button type="button" onClick={() => { setQ(""); setSearch(""); setActive(""); setBelow(false); setPage(0); setSelected(""); }}>Xóa bộ lọc tồn kho</button>
    </form>
    <p className="inventory-meta">Xuất toàn bộ dữ liệu khớp bộ lọc đã áp dụng, không chỉ trang hiện tại. Ngưỡng 0 vẫn là 0; nhãn dưới tồn tối thiểu do máy chủ xác định.</p>
    <button disabled={context.busy || !context.online} onClick={() => void action.run(async signal => {
      setNotice(""); setLimit(false);
      try { const file = await exportBalances(filters, signal); saveWorkbook(file); setNotice(`Đã chuẩn bị tệp ${file.filename} theo toàn bộ bộ lọc đã áp dụng.`); }
      catch (error) { setLimit(error instanceof ApiError && error.status === 400); throw error; }
    })}>{action.busy ? "Đang xuất tồn kho…" : "Tồn kho Excel"}</button>
    {notice && <p role="status" className="cp4-success">{notice}</p>}{action.message && <p role="alert" className="cp4-error">{action.message}</p>}{limit && <p>Hãy thu hẹp bộ lọc nếu vượt giới hạn. Không tải bản xuất bị cắt ngầm.</p>}
    {query.isPending ? <p role="status">Đang tải tồn kho…</p> : query.isError ? <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} /> : <>
      {!query.data.content.length ? <p role="status">Không có tồn kho khớp bộ lọc. Hãy xóa bộ lọc hoặc chọn chi nhánh khác nếu có quyền.</p> : <table className="inventory-summary" aria-label="Danh sách tồn kho"><thead><tr><th>Tên / Mã</th><th>Số lượng</th><th>Tồn tối thiểu</th><th>Giá vốn bình quân</th><th>Giá trị tồn</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>{query.data.content.map(row => <tr key={row.ingredientId}>
        <td data-label="Tên / Mã"><strong>{row.name}</strong><br /><code>{row.ingredientCode}</code></td><td data-label="Số lượng" className="inventory-number">{formatQuantity(row.quantity)} {row.baseUnit}</td><td data-label="Tồn tối thiểu" className="inventory-number">{formatQuantity(row.minStock)} {row.baseUnit}</td><td data-label="Giá vốn bình quân" className="inventory-number">{formatCost(row.avgCost)}</td><td data-label="Giá trị tồn" className="inventory-number">{row.stockValue === null ? "Đang đối soát giá vốn" : formatVnd(row.stockValue)}</td><td data-label="Trạng thái">{row.isActive ? "Đang hiện" : "Đã ẩn"}{row.belowMin && <p className="inventory-warning">! Dưới tồn tối thiểu</p>}</td><td data-label="Thao tác"><button onClick={() => setSelected(row.ingredientId)}>Thẻ kho {row.ingredientCode}</button></td>
      </tr>)}</tbody></table>}
      <InventoryPagination data={query.data} busy={query.isFetching || context.busy} change={setPage} />
    </>}
    {selected && <StockCard key={selected} id={selected} close={() => setSelected("")} />}
  </section>;
}
