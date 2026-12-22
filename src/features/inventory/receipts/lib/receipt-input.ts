import { ApiError } from "@/shared/api/client";
import type { Ingredient } from "@/features/inventory/api/schemas";
import { numericField, requiredText } from "@/features/inventory/lib/ingredient-input";
import type { DraftInput } from "@/features/inventory/receipts/api/receipt-api";
import type { PurchaseReceipt, ReceiptApproval, ReceiptQuote } from "@/features/inventory/receipts/api/receipt-schemas";

export interface DraftLine { key: string; ingredientId: string; rawName: string; unit: string; quantity: string; price: string; reason: string; lotCode?: string; expiryDate?: string }
export interface ReceiptForm { supplier: string; payment: "PAID" | "DEBT"; fund: string; image: string; lines: DraftLine[] }
export const emptyReceipt = (): ReceiptForm => ({ supplier: "", payment: "PAID", fund: "", image: "", lines: [] });
export function formFromReceipt(receipt: PurchaseReceipt): ReceiptForm {
  return { supplier: receipt.supplierId ?? "", payment: receipt.paymentMode, fund: receipt.fund ?? "", image: receipt.invoiceImageUrl ?? "", lines: receipt.lines.map(line => ({ key: line.lineId, ingredientId: line.ingredientId, rawName: line.rawName, unit: line.purchaseUnit, quantity: String(line.quantity), price: String(line.unitPrice), reason: line.zeroPriceReason ?? "", lotCode: line.lotCode ?? "", expiryDate: line.expiryDate ?? "" })) };
}
export function formFromInput(input: DraftInput): ReceiptForm {
  if (input.paymentMode !== "PAID" && input.paymentMode !== "DEBT") throw new ApiError("Hình thức thanh toán không hợp lệ.", 400);
  return { supplier: input.supplierId ?? "", payment: input.paymentMode, fund: input.fund ?? "", image: input.invoiceImageUrl ?? "", lines: input.lines.map(line => ({ key: crypto.randomUUID(), ingredientId: line.ingredientId, rawName: line.rawName, unit: line.purchaseUnit, quantity: String(line.quantity), price: String(line.unitPrice), reason: line.zeroPriceReason ?? "", lotCode: line.lotCode ?? "", expiryDate: line.expiryDate ?? "" })) };
}
export function selectedLine(ingredient: Ingredient): DraftLine {
  if (!ingredient.isActive || ingredient.kind !== "RAW") throw new ApiError("Chỉ chọn nguyên liệu RAW đang hoạt động để nhập mua.", 400);
  return { key: crypto.randomUUID(), ingredientId: ingredient.ingredientId, rawName: ingredient.name, unit: ingredient.baseUnit, quantity: "", price: "", reason: "" };
}
function scaled(value: string, digits: number): bigint {
  const [whole, part = ""] = value.split("."); return BigInt(whole) * 10n ** BigInt(digits) + BigInt(part.padEnd(digits, "0") || "0");
}
export function lineAmount(quantity: string, price: string): bigint {
  numericField(quantity, 9, 3, true, "quantity"); numericField(price, 12, 2, false, "unitPrice");
  // Chỉ là dự kiến theo QĐ-14 HALF_UP từng dòng. Kết quả hạch toán lấy từ server.
  return (scaled(quantity, 3) * scaled(price, 2) + 50000n) / 100000n;
}
export function draftInput(form: ReceiptForm, review = false): DraftInput {
  if (form.lines.length > 200) throw new ApiError("Một phiếu có tối đa 200 dòng.", 400);
  if (review && form.lines.length === 0) throw new ApiError("Cần ít nhất một dòng hợp lệ trước khi đối soát.", 400);
  if (form.payment === "DEBT" && !form.supplier) throw new ApiError("Chọn nhà cung cấp khi ghi nợ.", 400);
  let total = 0n;
  const lines = form.lines.map(line => {
    if (!line.ingredientId) throw new ApiError("Chọn nguyên liệu từ danh mục.", 400);
    const quantity = numericField(line.quantity, 9, 3, true, "quantity"); const unitPrice = numericField(line.price, 12, 2, false, "unitPrice");
    const rawName = requiredText(line.rawName, 200, "rawName"); const purchaseUnit = requiredText(line.unit, 20, "purchaseUnit");
    const lotCode = line.lotCode?.trim();
    const expiryDate = line.expiryDate;
    if (!!lotCode !== !!expiryDate || (lotCode && lotCode.length > 80))
      throw new ApiError("Nhập cả mã lô và hạn sử dụng hoặc để trống cả hai.", 400);
    const reason = unitPrice === 0 ? requiredText(line.reason, 255, "zeroPriceReason") : line.reason.trim();
    total += lineAmount(line.quantity, line.price);
    return { ingredientId: line.ingredientId, rawName, purchaseUnit, quantity, unitPrice, ...(lotCode && expiryDate ? { lotCode, expiryDate } : {}), ...(reason ? { zeroPriceReason: reason } : {}) };
  });
  if (total > 99999999999999n) throw new ApiError("Tổng tiền vượt giới hạn phiếu. Hãy kiểm tra các dòng.", 400);
  if (review && form.payment === "PAID" && total > 0n && !form.fund) throw new ApiError("Chọn quỹ Tiền mặt hoặc Ngân hàng cho khoản trả ngay.", 400);
  return { paymentMode: form.payment, lines, ...(form.supplier ? { supplierId: form.supplier } : {}), ...(form.payment === "PAID" && form.fund ? { fund: form.fund } : {}), ...(form.image ? { invoiceImageUrl: form.image } : {}) };
}
export function lineConversion(line: DraftLine, ingredient: Ingredient) {
  numericField(line.quantity, 9, 3, true, "quantity");
  const factor = line.unit.toLowerCase() === ingredient.baseUnit.toLowerCase() ? 1 : ingredient.units.find(unit => unit.unitName.toLowerCase() === line.unit.toLowerCase())?.factorToBase;
  if (factor === undefined || factor >= 100000000) throw new ApiError("Đơn vị quy đổi chưa hợp lệ cho phiếu nhập.", 400);
  numericField(String(factor), 8, 4, true, "conversionFactor");
  const converted = scaled(line.quantity, 3) * scaled(String(factor), 4);
  if (converted % 10000n || converted / 10000n > 999999999999n) throw new ApiError("Lượng quy đổi phải có tối đa 3 chữ số lẻ và không vượt giới hạn kho.", 400);
  return { factor, quantity: Number(converted / 10000n) / 1000, baseUnit: ingredient.baseUnit };
}
export const approvalRequired = (quote: ReceiptQuote) => quote.warnings.some(row => row.approvalRequired);
export function validApproval(grant: ReceiptApproval | null, target: string, fingerprint: string, action: ReceiptApproval["actionType"], now = Date.now()) {
  return !!grant && grant.targetId === target && grant.fingerprint === fingerprint && grant.actionType === action && Date.parse(grant.expiresAt) > now;
}
export function definitiveRejection(error: unknown) {
  // Timeout, hủy/đổi context, lỗi mạng và lỗi protocol/5xx không chứng minh rollback.
  return error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 408;
}
export const financialLabel: Record<PurchaseReceipt["financialStatus"], string> = {
  NONE: "Chưa ghi tài chính (nháp)", NOT_REQUIRED: "Không phát sinh tiền hoặc nợ", DEBT_RECORDED: "Đã ghi công nợ, chưa thanh toán",
  PENDING: "Chờ ghi phiếu chi", DELIVERED: "Đã ghi phiếu chi", DEAD: "Ghi phiếu chi thất bại, cần quản lý xử lý", ADJUSTED: "Đã điều chỉnh bằng phiếu thay thế",
};
