import { MessageBox } from "@/shared/ui/MessageBox";
import { StockAlerts } from "./StockAlerts";
import { useState, useRef, useEffect } from "react";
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
  const card = useRef<HTMLDivElement>(null);
  function revealCard() {
    card.current?.focus({ preventScroll: true });
    card.current?.scrollIntoView?.({ block: "start" });
  }
  useEffect(() => { if (selected) revealCard(); }, [selected]);
  const [notice, setNotice] = useState(""); const [limit, setLimit] = useState(false);
  const filters: BalanceFilters = { q, isActive: activeFilter(active), belowMin: below ? true : undefined };
  const query = useBalances(filters, page, size, context.ready);
  if (!context.ready) return <section><h1>Tồn kho</h1><MissingBranch /></section>;
  const rows = query.data?.content ?? [];
  const totalValueOnPage = rows.reduce((sum, row) => sum + (row.stockValue ?? 0), 0);
  const belowMinCount = rows.filter(row => row.belowMin).length;
  const negativeCount = rows.filter(row => Number(row.quantity) < 0).length;
  return <section aria-label="Tồn kho hiện tại">
    <div className="inventory-title">
      <div><h1>Tồn kho</h1><p className="inventory-meta">Chi nhánh: <strong>{context.branch?.name}</strong> · Chỉ đọc dữ liệu máy chủ; xuất toàn bộ dữ liệu khớp bộ lọc đã áp dụng.</p></div>
      <button disabled={context.busy || !context.online} onClick={() => void action.run(async signal => {
        setNotice(""); setLimit(false);
        try { const file = await exportBalances(filters, signal); saveWorkbook(file); setNotice(`Đã chuẩn bị tệp ${file.filename} theo toàn bộ bộ lọc đã áp dụng.`); }
        catch (error) { setLimit(error instanceof ApiError && error.status === 400); throw error; }
      })}>{action.busy ? "Đang xuất tồn kho…" : "Tồn kho Excel"}</button>
    </div>
    {query.data && (
      <div className="inventory-kpi-grid" aria-label="Tổng quan tồn kho">
        <div className="inventory-kpi-card is-primary">
          <span className="inventory-kpi-label">Tổng mã nguyên liệu</span>
          <strong className="inventory-kpi-value">{query.data.totalElements}</strong>
          <span className="inventory-kpi-sub">Khớp bộ lọc hiện tại</span>
        </div>
        <div className="inventory-kpi-card">
          <span className="inventory-kpi-label">Giá trị tồn (trang này)</span>
          <strong className="inventory-kpi-value">{formatVnd(totalValueOnPage)}</strong>
          <span className="inventory-kpi-sub">{rows.length} dòng đang hiển thị</span>
        </div>
        <div className={belowMinCount > 0 ? "inventory-kpi-card is-warning" : "inventory-kpi-card"}>
          <span className="inventory-kpi-label">Dưới tồn tối thiểu</span>
          <strong className="inventory-kpi-value">{belowMinCount}</strong>
          <span className="inventory-kpi-sub">Cần lên kế hoạch nhập hàng</span>
        </div>
        <div className={negativeCount > 0 ? "inventory-kpi-card is-danger" : "inventory-kpi-card"}>
          <span className="inventory-kpi-label">Tồn âm</span>
          <strong className="inventory-kpi-value">{negativeCount}</strong>
          <span className="inventory-kpi-sub">Cần đối soát kiểm kê ngay</span>
        </div>
      </div>
    )}
    <StockAlerts />
    <h2 className="mb-2 text-sm font-semibold text-slate-800">Lọc tồn kho</h2>
    <form className="inventory-filters" aria-label="Lọc tồn kho" onSubmit={event => { event.preventDefault(); setQ(search.trim()); setPage(0); setSelected(""); }}>
      <label>Tìm tồn theo tên hoặc mã<input maxLength={120} value={search} onChange={event => setSearch(event.target.value)} /></label>
      <VisibilityFilter value={active} change={value => { setActive(value); setPage(0); setSelected(""); }} />
      <label><span><input type="checkbox" checked={below} onChange={event => { setBelow(event.target.checked); setPage(0); setSelected(""); }} />Chỉ dưới tồn tối thiểu</span></label>
      <PageSize value={size} change={value => { setSize(value); setPage(0); }} /><button className="primary">Áp dụng tồn kho</button>
      <button type="button" onClick={() => { setQ(""); setSearch(""); setActive(""); setBelow(false); setPage(0); setSelected(""); }}>Xóa bộ lọc tồn kho</button>
    </form>
    {notice && <MessageBox tone="success">{notice}</MessageBox>}{action.message && <MessageBox tone="error">{action.message}</MessageBox>}{limit && <p>Hãy thu hẹp bộ lọc nếu vượt giới hạn. Không tải bản xuất bị cắt ngầm.</p>}
    {query.isPending ? <p role="status">Đang tải tồn kho…</p> : query.isError ? <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} /> : <>
      {!query.data.content.length ? <p role="status">Không có tồn kho khớp bộ lọc. Hãy xóa bộ lọc hoặc chọn chi nhánh khác nếu có quyền.</p> : <div className="inventory-card-shell"><div className="mb-3 flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-base font-semibold text-slate-900">Danh sách tồn kho</h2><span className="text-sm text-slate-600">{query.data.totalElements} mã nguyên liệu khớp bộ lọc</span></div><table className="inventory-summary inventory-stock-table" aria-label="Danh sách tồn kho"><thead><tr><th scope="col">Tên / Mã</th><th scope="col">Số lượng</th><th scope="col">Tồn tối thiểu</th><th scope="col">Giá vốn bình quân</th><th scope="col">Giá trị tồn</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead><tbody>{query.data.content.map(row => <tr key={row.ingredientId} className={row.belowMin ? "inventory-row-alert" : undefined}>
        <td data-label="Tên / Mã"><strong>{row.name}</strong><div style={{ marginTop: 4 }}><code className="inventory-code-chip">{row.ingredientCode}</code></div></td><td data-label="Số lượng" className="inventory-number">{formatQuantity(row.quantity)} {row.baseUnit}</td><td data-label="Tồn tối thiểu" className="inventory-number">{formatQuantity(row.minStock)} {row.baseUnit}</td><td data-label="Giá vốn bình quân" className="inventory-number">{formatCost(row.avgCost)}</td><td data-label="Giá trị tồn" className="inventory-number">{row.stockValue === null ? "Đang đối soát giá vốn" : formatVnd(row.stockValue)}</td><td data-label="Trạng thái"><div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{!row.isActive && <span className="inventory-pill is-inactive">Đã ẩn</span>}{Number(row.quantity) <= 0 ? <span className="inventory-pill is-danger">Hết hàng</span> : !row.belowMin && <span className="inventory-pill is-active">Đủ hàng</span>}{row.belowMin && <span className="inventory-pill is-warning">! Dưới tồn tối thiểu</span>}</div></td><td data-label="Thao tác"><button onClick={() => selected === row.ingredientId ? revealCard() : setSelected(row.ingredientId)}>Thẻ kho {row.ingredientCode}</button></td>
      </tr>)}</tbody></table><InventoryPagination data={query.data} busy={query.isFetching || context.busy} change={setPage} /></div>}
    </>}
    {selected && <div ref={card} tabIndex={-1} style={{ scrollMarginTop: "6rem" }}><StockCard key={selected} id={selected} close={() => setSelected("")} /></div>}
  </section>;
}
