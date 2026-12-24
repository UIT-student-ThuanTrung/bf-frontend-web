import { IngredientSearch, useIngredientMatches, useIngredientSearch } from "@/features/inventory/components/IngredientSearch";
import { errorMessage } from "@/shared/api/client";
import { formatVnd } from "@/shared/lib/format";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { useIngredient } from "@/features/inventory/api/use-inventory";
import type { Ingredient } from "@/features/inventory/api/schemas";
import { formatFactor, formatQuantity } from "@/features/inventory/lib/inventory-format";
import { lineAmount, lineConversion, type DraftLine } from "@/features/inventory/receipts/lib/receipt-input";

export function ReceiptIngredientLookup({ disabled, add }: { disabled: boolean; add: (ingredient: Ingredient) => void }) {
  const search = useIngredientSearch();
  const query = useIngredientMatches(search.q, true);
  return <section aria-label="Tìm nguyên liệu nhập"><form className="inventory-filters" onSubmit={event => { event.preventDefault(); search.apply(); }}>
    <IngredientSearch search={search} disabled={disabled} />
    <button type="submit" disabled={disabled || !search.text.trim()}>Tìm / quét mã</button>
  </form><p className="inventory-meta">Máy quét có thể nhập mã như bàn phím rồi Enter. Chỉ chọn nguyên liệu thô đang hoạt động đã có trong danh mục.</p>
    {search.text.trim() && (search.waiting || query.isPending ? <p role="status">Đang tìm nguyên liệu…</p> : query.isError ? <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} /> : <>
      {!query.data.some(row => row.kind === "RAW") && <p role="status">Không tìm thấy nguyên liệu thô phù hợp.</p>}
      <div className="receipt-lookup">{query.data.filter(row => row.kind === "RAW" && row.isActive).map(row => <button key={row.ingredientId} type="button" disabled={disabled} onClick={() => add(row)}>Thêm {row.name} ({row.ingredientCode})</button>)}</div>
    </>)}
  </section>;
}
export function ReceiptLineEditor({ line, disabled, change, remove }: { line: DraftLine; disabled: boolean; change: (line: DraftLine) => void; remove: () => void }) {
  const query = useIngredient(line.ingredientId);
  const ingredient = query.data?.ingredient;
  const units = ingredient ? [...new Set([ingredient.baseUnit, ...ingredient.units.map(unit => unit.unitName)])] : [];
  let preview = "Nhập lượng/giá để xem dự kiến.";
  try {
    if (ingredient) { const converted = lineConversion(line, ingredient); preview = `Dự kiến: hệ số ${formatFactor(converted.factor)}, ${formatQuantity(converted.quantity)} ${converted.baseUnit}; ${formatVnd(Number(lineAmount(line.quantity, line.price)))}.`; }
  } catch (error) { preview = errorMessage(error); }
  return <fieldset className="receipt-line" disabled={disabled}><legend>{line.rawName || "Dòng nguyên liệu"}</legend>
    {query.isPending ? <p role="status">Đang tải đơn vị nguyên liệu…</p> : query.isError ? <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} /> : (!ingredient?.isActive || ingredient.kind !== "RAW") && <p role="alert">Nguyên liệu không còn đủ điều kiện nhập mua. Cần chọn lại trước khi xác nhận.</p>}
    <div className="inventory-form-grid">
      <label>Tên theo chứng từ<input required maxLength={200} value={line.rawName} onChange={event => change({ ...line, rawName: event.target.value })} /></label>
      <label>Đơn vị mua<select value={line.unit} onChange={event => change({ ...line, unit: event.target.value })}>{!units.includes(line.unit) && <option value={line.unit}>{line.unit} (cần kiểm tra danh mục)</option>}{units.map(unit => <option key={unit} value={unit}>{unit}</option>)}</select></label>
      <label>Số lượng mua<input required inputMode="decimal" value={line.quantity} onChange={event => change({ ...line, quantity: event.target.value })} /></label>
      <label>Đơn giá mua (đ)<input required inputMode="decimal" value={line.price} onChange={event => change({ ...line, price: event.target.value })} /></label>
    </div>
    {line.price !== "" && Number(line.price) === 0 && <label>Lý do đơn giá bằng 0 đồng<input required maxLength={255} value={line.reason} onChange={event => change({ ...line, reason: event.target.value })} /></label>}
    <details className="rounded-lg border border-slate-200 bg-slate-50/70 p-3" open={Boolean(line.lotCode?.trim() || line.expiryDate)}>
      <summary className="cursor-pointer select-none text-sm font-semibold text-slate-800">
        Mã lô &amp; Hạn sử dụng (Tùy chọn){line.lotCode || line.expiryDate ? " · Đã nhập" : ""}
      </summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label>Mã lô<input maxLength={80} required={!!line.expiryDate} value={line.lotCode ?? ""} onChange={event => change({ ...line, lotCode: event.target.value })} /></label>
        <label>Hạn sử dụng<input type="date" required={!!line.lotCode?.trim()} value={line.expiryDate ?? ""} onChange={event => change({ ...line, expiryDate: event.target.value })} /></label>
      </div>
      <p className="inventory-meta mt-2">Mỗi lô nhập một dòng. Hạn dùng tính đến hết ngày đã chọn theo giờ Việt Nam. Bỏ trống cả hai ô nếu không theo dõi hạn.</p>
    </details>
    <p className="inventory-number">{preview}</p><button type="button" onClick={remove}>Bỏ dòng {line.rawName}</button>
  </fieldset>;
}
