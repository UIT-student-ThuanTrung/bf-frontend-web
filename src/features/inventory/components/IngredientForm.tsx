import { MessageBox } from "@/shared/ui/MessageBox";
import { useState } from "react";
import { ApiError } from "@/shared/api/client";
import { useInventoryAction, useInventoryContext } from "@/features/inventory/components/InventoryContext";
import { SupplierChoice } from "@/features/inventory/components/InventoryControls";
import { createIngredient, patchIngredient } from "@/features/inventory/api/inventory-api";
import type { Ingredient } from "@/features/inventory/api/schemas";
import { ingredientInput, isDuplicateWarning, numericField, requiredText } from "@/features/inventory/lib/ingredient-input";

export function FieldError({ field, errors }: { field: string; errors: Record<string, string[]> }) {
  return errors[field]?.length ? <span className="cp4-error" role="alert">{errors[field].join(" ")}</span> : null;
}
function DuplicateAcknowledgement({ visible, checked, change }: { visible: boolean; checked: boolean; change: (checked: boolean) => void }) {
  return visible ? <div className="inventory-warning"><p>Tên nguyên liệu đã tồn tại. Bạn vẫn muốn tạo thêm?</p><label><span><input type="checkbox" checked={checked} onChange={event => change(event.target.checked)} />Tôi xác nhận vẫn lưu tên trùng</span></label></div> : null;
}
export function IngredientForm({ done, initial }: { done: (message: string) => Promise<void>; initial?: { ingredient: Ingredient; etag: string | null } }) {
  const context = useInventoryContext(); const action = useInventoryAction();
  const item = initial?.ingredient;
  const [code, setCode] = useState(item?.ingredientCode ?? ""); const [name, setName] = useState(item?.name ?? "");
  const [baseUnit, setBaseUnit] = useState(item?.baseUnit ?? ""); const [group, setGroup] = useState("");
  const [supplier, setSupplier] = useState(""); const [minStock, setMinStock] = useState(item ? String(item.minStock) : "");
  const [active, setActive] = useState(item?.isActive ?? true);
  const [units, setUnits] = useState<{ key: string; unitName: string; factor: string }[]>([]);
  const [duplicate, setDuplicate] = useState(false); const [ack, setAck] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [etag] = useState(initial?.etag ?? null);
  const [stale, setStale] = useState(!!initial && !etag);
  const disabled = context.busy || !context.online || stale;
  const change = (fn: () => void) => { setDuplicate(false); setAck(false); setErrors({}); fn(); };
  return <form aria-label={item ? "Sửa nguyên liệu" : "Tạo nguyên liệu"} onSubmit={event => {
    event.preventDefault(); void action.run(async signal => {
      setErrors({});
      try {
        if (item) {
          const nextName = requiredText(name, 120, "name");
          const nextMin = numericField(minStock, 9, 3, false, "minStock");
          await patchIngredient(item.ingredientId, etag, { name: nextName, minStock: nextMin, isActive: active, allowDuplicateName: ack }, signal);
        } else await createIngredient(ingredientInput({ code, name, baseUnit, group, supplier, minStock, units }, ack), signal);
        await done(item ? "Đã cập nhật nguyên liệu. Lịch sử nhập xuất và công thức vẫn được giữ nguyên." : "Đã tạo nguyên liệu. Chưa ghi tồn đầu kỳ.");
      } catch (error) { setDuplicate(isDuplicateWarning(error)); setErrors(error instanceof ApiError ? error.fieldErrors ?? {} : {}); if (error instanceof ApiError && [412, 428].includes(error.status)) setStale(true); throw error; }
    });
  }}>
    {action.message && <MessageBox tone="error">{action.message}</MessageBox>}
    {initial && !etag && <p className="inventory-warning" role="alert">Hãy tải lại thông tin nguyên liệu trước khi sửa.</p>}
    {stale && etag && <p className="inventory-warning" role="alert">Thông tin nguyên liệu đã thay đổi. Hãy tải lại và kiểm tra trước khi lưu.</p>}
    <fieldset disabled={disabled}>
      <div className="inventory-form-grid">
        {!item && <label>Mã nguyên liệu<input required maxLength={50} pattern="[A-Za-z0-9_-]{1,50}" value={code} onChange={event => change(() => setCode(event.target.value))} /><FieldError field="ingredientCode" errors={errors} /></label>}
        <label>Tên nguyên liệu<input required maxLength={120} value={name} onChange={event => change(() => setName(event.target.value))} /><FieldError field="name" errors={errors} /></label>
        {!item && <label>Đơn vị tính trong kho<input required maxLength={10} value={baseUnit} onChange={event => change(() => setBaseUnit(event.target.value))} /><FieldError field="baseUnit" errors={errors} /></label>}
        <label>Tồn tối thiểu ({item?.baseUnit || baseUnit || "đơn vị gốc"})<input required inputMode="decimal" value={minStock} onChange={event => change(() => setMinStock(event.target.value))} /><FieldError field="minStock" errors={errors} /></label>
        {!item && <label>Nhóm (không bắt buộc)<input maxLength={60} value={group} onChange={event => change(() => setGroup(event.target.value))} /><FieldError field="groupName" errors={errors} /></label>}
      </div>
      {item ? <label><span><input type="checkbox" checked={active} onChange={event => change(() => setActive(event.target.checked))} />Hiện nguyên liệu trong danh mục</span><span>Ẩn nguyên liệu vẫn giữ lịch sử và công thức đã dùng.</span></label> : <>
        <details className="rounded-xl border border-slate-200 bg-slate-50/70 p-3" open={Boolean(supplier)}>
          <summary className="cursor-pointer select-none text-sm font-semibold text-slate-800">
            Nhà cung cấp mặc định (Tùy chọn){supplier ? " · Đã chọn" : ""}
          </summary>
          <div className="mt-3">
            <SupplierChoice value={supplier} change={value => change(() => setSupplier(value))} disabled={disabled} />
          </div>
        </details>
        <details className="rounded-xl border border-slate-200 bg-slate-50/70 p-3" open={units.length > 0}>
          <summary className="cursor-pointer select-none text-sm font-semibold text-slate-800">
            Đơn vị quy đổi (Tùy chọn){units.length > 0 ? ` · ${units.length} đơn vị` : ""}
          </summary>
          <div className="mt-3">
            <fieldset className="!border-0 !p-0 !shadow-none !bg-transparent"><legend className="sr-only">Đơn vị quy đổi</legend><p className="text-xs text-slate-600">Ví dụ, nếu kho tính bằng ml và 1 chai chứa 750 ml, nhập “chai” và 750. Nếu dùng cùng đơn vị với kho, nhập 1.</p>
              {units.map((unit, index) => <div key={unit.key} className="inventory-unit-row">
                <label>Đơn vị quy đổi {index + 1}<input required maxLength={20} value={unit.unitName} onChange={event => change(() => setUnits(rows => rows.map(row => row.key === unit.key ? { ...row, unitName: event.target.value } : row)))} /></label>
                <label>Hệ số quy đổi {index + 1}<input required inputMode="decimal" value={unit.factor} onChange={event => change(() => setUnits(rows => rows.map(row => row.key === unit.key ? { ...row, factor: event.target.value } : row)))} /></label>
                {unit.unitName.trim() && baseUnit.trim() && Number(unit.factor.replace(",", ".")) > 0 &&
                  <p className="inventory-meta">1 {unit.unitName} = {unit.factor} {baseUnit} trong kho</p>}
                <button type="button" onClick={() => change(() => setUnits(rows => rows.filter(row => row.key !== unit.key)))}>Bỏ đơn vị {index + 1}</button>
              </div>)}
              <FieldError field="units" errors={errors} /><button type="button" disabled={units.length >= 50} onClick={() => change(() => setUnits(rows => [...rows, { key: crypto.randomUUID(), unitName: "", factor: "1" }]))}>Thêm đơn vị quy đổi</button>
            </fieldset>
          </div>
        </details>
      </>}
      <DuplicateAcknowledgement visible={duplicate} checked={ack} change={setAck} />
      <div className="sticky bottom-0 z-10 flex justify-end gap-2 border-t border-slate-100 bg-white/95 pt-3 pb-1 backdrop-blur-sm">
        <button className="primary" disabled={disabled || (!!initial && !etag) || (duplicate && !ack)}>{action.busy ? "Đang lưu…" : item ? "Lưu thay đổi" : "Tạo nguyên liệu thô"}</button>
      </div>
    </fieldset>
  </form>;
}
