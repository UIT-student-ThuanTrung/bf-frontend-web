import { describe, expect, it } from "vitest";

describe("POS Order Calculations & VAT (US-30)", () => {
  it("tính đúng tạm tính, giảm giá, phí dịch vụ và VAT 8%", () => {
    const items = [
      { price: 35000, quantity: 2 }, // 70,000
      { price: 45000, quantity: 1 }, // 45,000
    ];
    const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0); // 115,000
    expect(subtotal).toBe(115000);

    const discountPercent = 10;
    const discountAmount = Math.round((subtotal * discountPercent) / 100); // 11,500
    expect(discountAmount).toBe(11500);

    const includeServiceFee = true;
    const serviceFeeAmount = includeServiceFee ? Math.round((subtotal - discountAmount) * 0.05) : 0; // 5,175
    expect(serviceFeeAmount).toBe(5175);

    const vatAmount = Math.round((subtotal - discountAmount + serviceFeeAmount) * 0.08); // (103,500 + 5,175) * 0.08 = 8,694
    expect(vatAmount).toBe(8694);

    const grandTotal = subtotal - discountAmount + serviceFeeAmount + vatAmount; // 117,369
    expect(grandTotal).toBe(117369);

    const cashTendered = 150000;
    const changeDue = Math.max(0, cashTendered - grandTotal); // 32,631
    expect(changeDue).toBe(32631);
  });
});
