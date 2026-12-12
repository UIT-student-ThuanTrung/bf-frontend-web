import { describe, expect, it } from "vitest";
import { branchDate, branchLocalToUtc, decimalInput, formatCost, formatQuantity, movementRange, safeFilename } from "@/features/inventory/lib/inventory-format";
import { ingredientInput } from "@/features/inventory/lib/ingredient-input";

describe("Inventory precision và đơn vị", () => {
  it.each(["-1", "NaN", "Infinity", "1e3", "1,5", "1.0001", "1000000000", "", "00", ".1"])("từ chối số lượng sai %s, không silently round", value => expect(() => decimalInput(value, 9, 3, true)).toThrow());
  it("cho phép giới hạn quantity/cost/factor, riêng opening quantity phải dương", () => {
    expect(decimalInput("999999999.999", 9, 3, true)).toBe(999999999.999);
    expect(decimalInput("0", 12, 2)).toBe(0);
    expect(decimalInput("123.4567", 10, 4, true)).toBe(123.4567);
    expect(() => decimalInput("0", 9, 3, true)).toThrow();
    expect(() => decimalInput("1.001", 12, 2)).toThrow();
  });
  const input = { code: "BOT", name: "Bột", baseUnit: "kg", group: "", supplier: "", minStock: "0", units: [] };
  it("RAW không tự tạo tồn0 hoặc đổi precision", () => {
    const result = ingredientInput(input, false);
    expect(result).toMatchObject({ minStock: 0, kind: "RAW", units: [], allowDuplicateName: false });
    expect(result).not.toHaveProperty("quantity"); expect(result).not.toHaveProperty("shelfLifeMinutes");
  });
  it("chặn đơn vị trùng không phân biệt hoa thường và hệ số base khác1", () => {
    expect(() => ingredientInput({ ...input, units: [{ unitName: "túi", factor: "2" }, { unitName: "TÚI", factor: "3" }] }, false)).toThrow();
    expect(() => ingredientInput({ ...input, units: [{ unitName: "KG", factor: "2" }] }, false)).toThrow();
    expect(ingredientInput({ ...input, units: [{ unitName: "kg", factor: "1" }] }, false).units).toEqual([{ unitName: "kg", factorToBase: 1 }]);
  });
  it("giữ số0, cost2 decimals, quantity3 và unknown khác0", () => {
    expect(formatQuantity(0)).toBe("0"); expect(formatCost(1.25)).toContain("1,25"); expect(formatCost(null)).toBe("Chưa xác định");
  });
});
describe("Branch timezone và safe download", () => {
  it("query chuyển giờ chi nhánh sang UTC, giữ interval [from,to)", () => {
    expect(movementRange("2026-12-12T07:00", "2026-12-13T07:00", "Asia/Ho_Chi_Minh")).toEqual({ from: "2026-12-12T00:00:00.000Z", to: "2026-12-13T00:00:00.000Z" });
    expect(branchDate("2026-12-12T00:00:00Z", "Asia/Ho_Chi_Minh")).toBe("12/12/2026 07:00");
    expect(branchLocalToUtc("", "Asia/Ho_Chi_Minh")).toBeUndefined();
  });
  it.each([["2026-12-12T07:00", "2026-12-12T07:00"], ["2026-12-13T07:00", "2026-12-12T07:00"], ["2026-02-30T07:00", ""]])("từ chối khoảng sai %s %s", (from, to) => expect(() => movementRange(from, to, "Asia/Ho_Chi_Minh")).toThrow());
  it("không tự chọn giờ DST mơ hồ hoặc không tồn tại", () => {
    expect(() => branchLocalToUtc("2026-11-01T01:30", "America/New_York")).toThrow();
    expect(() => branchLocalToUtc("2026-03-08T02:30", "America/New_York")).toThrow();
  });
  it("sanitizes đường dẫn/tên file, chỉ nhận đuôi XLSX", () => {
    expect(safeFilename('attachment; filename="../../stock.xlsx"', "fallback.xlsx")).not.toMatch(/[\\/]/);
    expect(safeFilename('attachment; filename="payload.html"', "fallback.xlsx")).toBe("fallback.xlsx");
    expect(safeFilename("attachment; filename*=UTF-8''th%E1%BA%BB-kho.xlsx", "fallback.xlsx")).toBe("thẻ-kho.xlsx");
  });
});
