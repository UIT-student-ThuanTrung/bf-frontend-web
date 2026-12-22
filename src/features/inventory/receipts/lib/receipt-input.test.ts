import { describe, expect, it } from "vitest";
import { ApiError } from "@/shared/api/client";
import { ingredient, ingredientId, otherId } from "@/test/inventory-fixtures";
import { ingredientSchema } from "@/features/inventory/api/schemas";
import { definitiveRejection, draftInput, emptyReceipt, lineAmount, lineConversion, selectedLine, validApproval } from "@/features/inventory/receipts/lib/receipt-input";
import type { ReceiptApproval } from "@/features/inventory/receipts/api/receipt-schemas";

const item = ingredientSchema.parse(ingredient);
const valid = () => ({ ...emptyReceipt(), fund: "CASH", lines: [{ ...selectedLine(item), quantity: "1.125", price: "1000.25" }] });
describe("US44/14 input và dự kiến theo approved addendum", () => {
  it("giữ mã lô và hạn dùng cùng nhau, cho phép hàng không theo dõi hạn", () => {
    const form = valid();
    expect(draftInput(form).lines[0]).not.toHaveProperty("lotCode");
    Object.assign(form.lines[0]!, { lotCode: " A1 " });
    expect(() => draftInput(form)).toThrow(/mã lô/);
    Object.assign(form.lines[0]!, { expiryDate: "2027-10-01" });
    expect(draftInput(form).lines[0]).toMatchObject({ lotCode: "A1", expiryDate: "2027-10-01" });
    Object.assign(form.lines[0]!, { lotCode: " " });
    expect(() => draftInput(form)).toThrow(/mã lô/);
  });
  it("lưu nháp0 dòng, nhưng không cho review0 dòng", () => { expect(draftInput(emptyReceipt()).lines).toEqual([]); expect(() => draftInput(emptyReceipt(), true)).toThrow(/ít nhất một dòng/); });
  it("thiếu giá không thành0; số thừa precision/âm/scientific bị từ chối", () => {
    for (const price of ["", "-1", "1.001", "1e2"]) { const form = valid(); form.lines[0].price = price; expect(() => draftInput(form)).toThrow(); }
    const form = valid(); form.lines[0].quantity = "0.0001"; expect(() => draftInput(form)).toThrow();
  });
  it("giá0 cần lý do explicit và không tự phát tiền", () => { const form = valid(); form.lines[0].price = "0"; expect(() => draftInput(form)).toThrow(); form.lines[0].reason = "Hàng tặng"; expect(draftInput(form).lines[0]).toMatchObject({ unitPrice: 0, zeroPriceReason: "Hàng tặng" }); expect(lineAmount("1.125", "0")).toBe(0n); });
  it("DEBT cần NCC; PAID dương cần quỹ khi review, không gán quỹ ngầm", () => { const form = valid(); form.payment = "DEBT"; expect(() => draftInput(form)).toThrow(/nhà cung cấp/); form.supplier = otherId; expect(draftInput(form)).not.toHaveProperty("fund"); form.payment = "PAID"; form.fund = ""; expect(() => draftInput(form, true)).toThrow(/Chọn quỹ/); expect(draftInput(form)).not.toHaveProperty("fund"); });
  it("HALF_UP từng dòng bằng số nguyên, không dùng float làm số ghi sổ", () => { expect(lineAmount("0.005", "100")).toBe(1n); expect(lineAmount("0.004", "100")).toBe(0n); expect(lineAmount("999999999", "99999.99")).toBe(99999989900000n); });
  it("đơn vị từ danh mục, quy đổi đúng và không round lượng âm thầm", () => { const line = { ...selectedLine(item), unit: "túi", quantity: "1.125", price: "1" }; expect(lineConversion(line, item)).toEqual({ factor: 5, quantity: 5.625, baseUnit: "kg" }); expect(() => lineConversion({ ...line, unit: "bịa" }, item)).toThrow(); expect(() => lineConversion({ ...line, quantity: "0.001" }, { ...item, units: [{ unitName: "túi", factorToBase: 0.0001 }] })).toThrow(/3 chữ số/); });
  it("chỉ chọn RAW active, không tạo nguyên liệu từ tên tự nhập", () => { expect(() => selectedLine({ ...item, isActive: false })).toThrow(); expect(() => selectedLine({ ...item, kind: "SEMI_FINISHED" })).toThrow(); expect(selectedLine(item).ingredientId).toBe(ingredientId); });
  it("approval gắn đúng action/target/fingerprint/expiry", () => { const grant: ReceiptApproval = { requestId: otherId, tenantId: otherId, branchId: otherId, actionType: "RECEIPT_PRICE_VARIANCE", targetId: ingredientId, fingerprint: "a".repeat(64), requestedBy: otherId, approvedBy: otherId, expiresAt: new Date(2000).toISOString() }; expect(validApproval(grant, ingredientId, grant.fingerprint, "RECEIPT_PRICE_VARIANCE", 1000)).toBe(true); expect(validApproval(grant, ingredientId, grant.fingerprint, "RECEIPT_ADJUST", 1000)).toBe(false); expect(validApproval(grant, otherId, grant.fingerprint, "RECEIPT_PRICE_VARIANCE", 1000)).toBe(false); expect(validApproval(grant, ingredientId, "b".repeat(64), "RECEIPT_PRICE_VARIANCE", 1000)).toBe(false); expect(validApproval(grant, ingredientId, grant.fingerprint, "RECEIPT_PRICE_VARIANCE", 2000)).toBe(false); });
  it("5xx/network/abort/408 không bị nhận nhầm là rollback", () => { for (const error of [new ApiError("unknown", 503), new ApiError("timeout", 408), new TypeError("network"), new DOMException("abort", "AbortError")]) expect(definitiveRejection(error)).toBe(false); expect(definitiveRejection(new ApiError("stale", 412))).toBe(true); });
});
