import { MessageBox } from "@/shared/ui/MessageBox";
import { SupplierName } from "@/features/inventory/components/SupplierName";
import { businessLabel } from "@/shared/lib/business-labels";
import { useState } from "react";
import { Dialog } from "@/shared/ui/Dialog";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { useIngredient } from "@/features/inventory/api/use-inventory";
import { setBarcode } from "@/features/inventory/api/inventory-api";
import type { Ingredient } from "@/features/inventory/api/schemas";
import { IngredientForm } from "@/features/inventory/components/IngredientForm";
import { useInventoryAction, useInventoryContext } from "@/features/inventory/components/InventoryContext";
import { formatCost, formatFactor } from "@/features/inventory/lib/inventory-format";
import { requiredText } from "@/features/inventory/lib/ingredient-input";

export function IngredientDetail({ id, close, done, opening }: { id: string; close: () => void; done: (message: string) => Promise<void>; opening: (ingredient: Ingredient) => void }) {
  const query = useIngredient(id); const context = useInventoryContext(); const [revision, setRevision] = useState(0);
  return <Dialog title="Chi tiết nguyên liệu" onClose={close} busy={context.busy}>
    {query.isPending ? <p role="status">Đang tải chi tiết…</p> : query.isError ? <ReadError error={query.error} retry={() => void query.refetch()} busy={query.isFetching} /> : <>
      <div className="inventory-detail-section">
        <div className="inventory-title" style={{ marginBottom: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <code className="inventory-code-chip">{query.data.ingredient.ingredientCode}</code>
            <span className="inventory-pill is-info">{businessLabel(query.data.ingredient.kind)}</span>
            <span className={query.data.ingredient.isActive ? "inventory-pill is-active" : "inventory-pill is-inactive"}>{query.data.ingredient.isActive ? "Hiển thị trong danh mục" : "Đã ẩn"}</span>
          </div>
          <button type="button" disabled={context.busy || query.isFetching} onClick={() => void query.refetch().then(result => { if (result.isSuccess) setRevision(value => value + 1); })}>{query.isFetching ? "Đang tải lại…" : "Tải lại thông tin và bỏ thay đổi chưa lưu"}</button>
        </div>
        <dl className="inventory-details"><div><dt>Mã</dt><dd>{query.data.ingredient.ingredientCode}</dd></div><div><dt>Đơn vị tính trong kho</dt><dd>{query.data.ingredient.baseUnit}</dd></div><div><dt>Loại</dt><dd>{businessLabel(query.data.ingredient.kind)}</dd></div><div><dt>Nhóm</dt><dd>{query.data.ingredient.groupName ?? "—"}</dd></div><div><dt>Nhà cung cấp mặc định</dt><dd>{query.data.ingredient.defaultSupplierId ? <SupplierName id={query.data.ingredient.defaultSupplierId} /> : "Chưa chọn"}</dd></div><div><dt>Giá vốn bình quân</dt><dd className="inventory-number">{formatCost(query.data.ingredient.avgCost)}</dd></div></dl>
        <p className="inventory-meta" style={{ marginTop: 10 }}>Mã, đơn vị gốc, đơn vị quy đổi, nhóm và nhà cung cấp chỉ đọc sau khi tạo.</p>
      </div>
      <div className="inventory-detail-section">
        <h3>Đơn vị quy đổi</h3>
        {query.data.ingredient.units.length ? <ul className="inventory-unit-chips">{query.data.ingredient.units.map(unit => <li key={unit.unitName}>1 {unit.unitName} = {formatFactor(unit.factorToBase)} {query.data.ingredient.baseUnit}</li>)}</ul> : <p className="inventory-meta">Chưa khai báo đơn vị quy đổi.</p>}
      </div>
      {context.canWrite && query.data.ingredient.kind === "RAW" ? <>
        <div className="inventory-detail-section">
          <h3>Sửa tên, tồn tối thiểu hoặc ẩn/hiện</h3>
          <IngredientForm key={revision} initial={query.data} done={done} />
        </div>
        <div className="inventory-detail-section">
          <BarcodeForm id={id} done={done} />
        </div>
        <div className="inventory-detail-section" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          <div><h3 style={{ margin: 0 }}>Số lượng tồn ban đầu tại chi nhánh</h3><p className="inventory-meta" style={{ margin: "4px 0 0" }}>Ghi nhận số lượng và giá vốn ban đầu cho chi nhánh đang chọn.</p></div>
          <button type="button" className="primary" disabled={!context.ready || context.busy || !context.online} onClick={() => opening(query.data.ingredient)}>Nhập tồn đầu kỳ</button>
        </div>
      </> : <p className="inventory-meta">Chế độ chỉ đọc. Không có thao tác xóa nguyên liệu hoặc sửa lịch sử.</p>}
    </>}
  </Dialog>;
}
function BarcodeForm({ id, done }: { id: string; done: (message: string) => Promise<void> }) {
  const context = useInventoryContext(); const action = useInventoryAction(); const [barcode, setValue] = useState("");
  return <form aria-label="Gán mã vạch" onSubmit={event => { event.preventDefault(); void action.run(async signal => { const value = requiredText(barcode, 40, "barcode"); await setBarcode(id, value, signal); await done("Đã gán mã vạch. Tải lại để xem thông tin mới."); }); }}>
    <h3>Gán mã vạch</h3><p>Mã vạch đang dùng chưa hiển thị tại đây. Chỉ gửi khi chủ động gán mã mới.</p>
    <label>Mã vạch mới<input required maxLength={40} value={barcode} disabled={context.busy} onChange={event => setValue(event.target.value)} /></label>
    {action.message && <MessageBox tone="error">{action.message}</MessageBox>}
    <button disabled={context.busy || !context.online}>{action.busy ? "Đang gán…" : "Gán mã vạch mới"}</button>
  </form>;
}
