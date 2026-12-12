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
      <dl className="inventory-details"><div><dt>Mã</dt><dd>{query.data.ingredient.ingredientCode}</dd></div><div><dt>Đơn vị gốc</dt><dd>{query.data.ingredient.baseUnit}</dd></div><div><dt>Loại</dt><dd>{query.data.ingredient.kind}</dd></div><div><dt>Nhóm</dt><dd>{query.data.ingredient.groupName ?? "—"}</dd></div><div><dt>Nhà cung cấp mặc định</dt><dd>{query.data.ingredient.defaultSupplierId ?? "—"}</dd></div><div><dt>Giá vốn bình quân</dt><dd>{formatCost(query.data.ingredient.avgCost)}</dd></div></dl>
      <h3>Đơn vị quy đổi</h3>{query.data.ingredient.units.length ? <ul>{query.data.ingredient.units.map(unit => <li key={unit.unitName}>1 {unit.unitName} = {formatFactor(unit.factorToBase)} {query.data.ingredient.baseUnit}</li>)}</ul> : <p>Chưa khai báo đơn vị quy đổi.</p>}
      <p>Mã, đơn vị gốc, đơn vị quy đổi, nhóm và nhà cung cấp chỉ đọc sau khi tạo.</p>
      <button type="button" disabled={context.busy || query.isFetching} onClick={() => void query.refetch().then(result => { if (result.isSuccess) setRevision(value => value + 1); })}>{query.isFetching ? "Đang tải lại…" : "Tải lại phiên bản (nhập lại thay đổi)"}</button>
      {context.canWrite && query.data.ingredient.kind === "RAW" ? <>
        <h3>Sửa tên, tồn tối thiểu hoặc ẩn/hiện</h3>
        <IngredientForm key={revision} initial={query.data} done={done} />
        <BarcodeForm id={id} done={done} />
        <button type="button" disabled={!context.ready || context.busy || !context.online} onClick={() => opening(query.data.ingredient)}>Nhập tồn đầu kỳ</button>
      </> : <p>Chế độ chỉ đọc. Không có thao tác xóa nguyên liệu hoặc sửa lịch sử.</p>}
    </>}
  </Dialog>;
}
function BarcodeForm({ id, done }: { id: string; done: (message: string) => Promise<void> }) {
  const context = useInventoryContext(); const action = useInventoryAction(); const [barcode, setValue] = useState("");
  return <form aria-label="Gán mã vạch" onSubmit={event => { event.preventDefault(); void action.run(async signal => { const value = requiredText(barcode, 40, "barcode"); await setBarcode(id, value, signal); await done("Đã gán mã vạch. Tải lại chi tiết để nhận phiên bản mới."); }); }}>
    <h3>Gán mã vạch</h3><p>API không trả mã vạch hiện tại trong chi tiết. Chỉ gửi khi chủ động gán mã mới.</p>
    <label>Mã vạch mới<input required maxLength={40} value={barcode} disabled={context.busy} onChange={event => setValue(event.target.value)} /></label>
    {action.message && <p role="alert" className="cp4-error">{action.message}</p>}
    <button disabled={context.busy || !context.online}>{action.busy ? "Đang gán…" : "Gán mã vạch mới"}</button>
  </form>;
}
