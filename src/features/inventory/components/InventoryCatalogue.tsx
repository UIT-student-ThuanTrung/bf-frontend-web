import { IngredientSearch, useIngredientSearch } from "./IngredientSearch";
import { MessageBox } from "@/shared/ui/MessageBox";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog } from "@/shared/ui/Dialog";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { useIngredients, useInventoryScope } from "@/features/inventory/api/use-inventory";
import type { Ingredient } from "@/features/inventory/api/schemas";
import { useInventoryContext } from "@/features/inventory/components/InventoryContext";
import { activeFilter, InventoryPagination, PageSize, VisibilityFilter } from "@/features/inventory/components/InventoryControls";
import { IngredientForm } from "@/features/inventory/components/IngredientForm";
import { IngredientDetail } from "@/features/inventory/components/IngredientDetail";
import { OpeningDialog } from "@/features/inventory/components/OpeningDialog";
import { formatQuantity } from "@/features/inventory/lib/inventory-format";

export function InventoryCatalogue() {
  const scope = useInventoryScope(); const context = useInventoryContext(); const client = useQueryClient();
  const search = useIngredientSearch(() => { setPage(0);  });
  const { q } = search; const [active, setActive] = useState("");
  const [page, setPage] = useState(0); const [size, setSize] = useState(20);
  const [creating, setCreating] = useState(false); const [detailId, setDetailId] = useState("");
  const [opening, setOpening] = useState<Ingredient | null>(null); const [notice, setNotice] = useState("");
  const query = useIngredients(q, activeFilter(active), page, size);
  async function refresh(message: string) { setNotice(message); await client.invalidateQueries({ queryKey: ["inventory", scope.tenantId] }); }
  async function done(message: string) { await refresh(message); setCreating(false); setDetailId(""); }
  return <section aria-label="Danh mục nguyên liệu">
    <div className="inventory-title"><div><h1 tabIndex={-1} data-dialog-return-focus>Nguyên liệu</h1><p>Danh sách nguyên liệu dùng chung cho các chi nhánh. Số lượng tồn được ghi riêng tại từng chi nhánh.</p></div>{context.canWrite && <button className="primary" disabled={context.busy || !context.online} onClick={() => setCreating(true)}>Thêm nguyên liệu</button>}</div>
    {notice && <MessageBox>{notice}</MessageBox>}
    <form className="inventory-filters" aria-label="Lọc nguyên liệu" onSubmit={event => { event.preventDefault(); search.apply(); }}>
      <IngredientSearch search={search} />
      <VisibilityFilter value={active} change={value => { setActive(value); setPage(0); }} />
      <button className="primary">Tìm nguyên liệu</button><button type="button" onClick={() => { search.change(""); setActive(""); setPage(0); }}>Xóa bộ lọc</button>
    </form>
    {query.isPending ? <p role="status">Đang tải nguyên liệu…</p> : query.isError ? <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} /> : <>
      {!query.data.content.length ? <p role="status">{q || active ? "Không có nguyên liệu khớp bộ lọc. Hãy xóa bộ lọc hoặc đổi từ khóa." : "Chưa có nguyên liệu trong danh mục."}</p> : <div className="inventory-card-shell"><table className="inventory-summary" aria-label="Danh sách nguyên liệu"><thead><tr><th>Tên / Mã</th><th>Đơn vị tính trong kho</th><th>Tồn tối thiểu</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>{query.data.content.map(item => <tr key={item.ingredientId}>
        <td data-label="Tên / Mã"><strong>{item.name}</strong><div style={{ marginTop: 4, display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}><code className="inventory-code-chip">{item.ingredientCode}</code>{item.kind !== "RAW" && <span className="inventory-pill is-info">Bán thành phẩm · chỉ xem</span>}</div></td>
        <td data-label="Đơn vị tính trong kho">{item.baseUnit}</td><td data-label="Tồn tối thiểu" className="inventory-number">{formatQuantity(item.minStock)}</td>
        <td data-label="Trạng thái"><span className={item.isActive ? "inventory-pill is-active" : "inventory-pill is-inactive"}>{item.isActive ? "Đang dùng" : "Đã ẩn"}</span></td><td data-label="Thao tác"><button aria-label={"Chi tiết " + item.ingredientCode} onClick={() => setDetailId(item.ingredientId)}>Chi tiết</button></td>
      </tr>)}</tbody></table><div className="flex flex-wrap items-end justify-between gap-3"><PageSize value={size} change={value => { setSize(value); setPage(0); }} /><InventoryPagination data={query.data} busy={query.isFetching || context.busy} change={setPage} /></div></div>}
    </>}
    {creating && <Dialog title="Thêm nguyên liệu thô" onClose={() => setCreating(false)} busy={context.busy}><IngredientForm done={done} /></Dialog>}
    {detailId && <IngredientDetail id={detailId} close={() => setDetailId("")} done={done} opening={item => { setDetailId(""); setOpening(item); }} />}
    {opening && <OpeningDialog ingredient={opening} close={() => setOpening(null)} confirmed={refresh} />}
  </section>;
}
