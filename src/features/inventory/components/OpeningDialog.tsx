import { shortCode } from "@/shared/auth/useStaffNames";
import { useState } from "react";
import { ApiError } from "@/shared/api/client";
import { Dialog } from "@/shared/ui/Dialog";
import { useInventoryScope } from "@/features/inventory/api/use-inventory";
import { openingStock } from "@/features/inventory/api/inventory-api";
import { confirmOpeningAttempt, getOpeningAttempt, openingSlot, prepareOpeningAttempt } from "@/features/inventory/api/opening-attempts";
import type { Ingredient } from "@/features/inventory/api/schemas";
import { FieldError } from "@/features/inventory/components/IngredientForm";
import { useInventoryAction, useInventoryContext } from "@/features/inventory/components/InventoryContext";
import { numericField } from "@/features/inventory/lib/ingredient-input";
import { formatCost, formatQuantity } from "@/features/inventory/lib/inventory-format";

export function OpeningDialog({ ingredient, close, confirmed }: { ingredient: Ingredient; close: () => void; confirmed: (message: string) => Promise<void> }) {
  const scope = useInventoryScope(); const context = useInventoryContext(); const action = useInventoryAction();
  const slot = openingSlot(scope.session?.claims.subject ?? "", scope.tenantId, context.branch?.branchId ?? "", ingredient.ingredientId);
  const [attempt, setAttempt] = useState(() => getOpeningAttempt(slot)); const [receipt, setReceipt] = useState(attempt?.receipt);
  const [quantity, setQuantity] = useState(attempt ? String(attempt.body.quantity) : "");
  const [cost, setCost] = useState(attempt ? String(attempt.body.unitCost) : "");
  const [review, setReview] = useState(!!attempt); const [errors, setErrors] = useState<Record<string, string[]>>({});
  function values() { return { quantity: numericField(quantity, 9, 3, true, "quantity"), unitCost: numericField(cost, 12, 2, false, "unitCost") }; }
  return <Dialog title="Tồn đầu kỳ" onClose={close} busy={context.busy}>
    <p><strong>{ingredient.name}</strong> · Đơn vị gốc: {ingredient.baseUnit}</p>
    <p>Chi nhánh: <strong>{context.branch?.name ?? "Chưa xác thực"}</strong></p>
    <p>Ghi phiếu đầu kỳ đúng một lần. Không tạo thanh toán tiền mặt; không sửa tồn đã có giao dịch.</p>
    {action.message && <p role="alert" className="cp4-error">{action.message}</p>}
    {receipt ? <section className="cp4-success" role="status"><h3>Đã xác nhận phiếu đầu kỳ</h3><p>Phiếu: {shortCode(receipt.receiptId)}</p><p>{formatQuantity(receipt.quantity)} {ingredient.baseUnit} · Đơn giá {formatCost(receipt.unitCost)}</p><p>Chi nhánh: {context.branch?.name}</p></section> : review ? <>
      <h3>Xác nhận tồn đầu kỳ</h3><p>Số lượng: {quantity} {ingredient.baseUnit} · Đơn giá: {cost} đ/{ingredient.baseUnit}</p>
      {attempt && <div className="inventory-warning"><p>Chưa có xác nhận thành công. Không suy rằng chưa ghi chỉ vì lỗi hoặc mất phản hồi.</p><p>Mã xác nhận giữ nguyên: <code>{attempt.body.confirmKey}</code></p><p>Có thể đóng để kiểm tra tồn/thẻ kho, hoặc chủ động thử lại cùng mã và nội dung. Không tự tạo lần ghi mới.</p></div>}
      <div className="cp4-actions"><button className="primary" disabled={context.busy || !context.ready || !context.online || !context.canWrite} onClick={() => void action.run(async signal => {
        const data = values(); const pending = prepareOpeningAttempt(slot, data.quantity, data.unitCost); setAttempt(pending);
        const result = await openingStock(ingredient.ingredientId, pending.body, signal);
        confirmOpeningAttempt(slot, result); setReceipt(result); await confirmed(`Đã xác nhận hoặc nhận lại phiếu đầu kỳ ${shortCode(result.receiptId)}.`);
      })}>{action.busy ? "Đang xác nhận…" : attempt ? "Thử lại cùng mã và nội dung" : "Xác nhận tồn đầu kỳ"}</button>
      {!attempt && <button type="button" disabled={context.busy} onClick={() => setReview(false)}>Sửa nội dung trước gửi</button>}</div>
    </> : <form aria-label="Nhập tồn đầu kỳ" onSubmit={event => {
      event.preventDefault(); setErrors({});
      try { values(); setReview(true); }
      catch (error) { setErrors(error instanceof ApiError ? error.fieldErrors ?? {} : {}); }
    }}><fieldset disabled={context.busy || !context.ready || !context.canWrite}>
      <label>Số lượng đầu kỳ ({ingredient.baseUnit})<input required inputMode="decimal" value={quantity} onChange={event => setQuantity(event.target.value)} /><FieldError field="quantity" errors={errors} /></label>
      <label>Đơn giá trên đơn vị gốc (đ)<input required inputMode="decimal" value={cost} onChange={event => setCost(event.target.value)} /><FieldError field="unitCost" errors={errors} /></label>
      <button className="primary" disabled={!context.online}>Kiểm tra tồn đầu kỳ</button>
    </fieldset></form>}
  </Dialog>;
}
