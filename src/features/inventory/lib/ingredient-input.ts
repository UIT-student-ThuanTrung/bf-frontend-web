import { ApiError } from "@/shared/api/client";
import type { CreateIngredient } from "@/features/inventory/api/inventory-api";
import { decimalInput } from "@/features/inventory/lib/inventory-format";

function invalid(field: string, message: string): never { throw new ApiError(message, 400, undefined, { [field]: [message] }); }
export function requiredText(value: string, max: number, field: string): string {
  const text = value.trim();
  if (!text || text.length > max) invalid(field, `Trường này cần từ 1 đến ${max} ký tự.`);
  return text;
}
export function numericField(value: string, integer: number, fraction: number, positive: boolean, field: string) {
  try { return decimalInput(value, integer, fraction, positive); }
  catch (error) { invalid(field, error instanceof ApiError ? error.message : "Số không hợp lệ."); }
}
export interface IngredientInput {
  code: string; name: string; baseUnit: string; group: string; supplier: string; minStock: string;
  units: { unitName: string; factor: string }[];
}
export function ingredientInput(input: IngredientInput, allowDuplicateName: boolean): CreateIngredient {
  const ingredientCode = requiredText(input.code, 50, "ingredientCode");
  if (!/^[A-Za-z0-9_-]+$/.test(ingredientCode)) invalid("ingredientCode", "Mã chỉ gồm chữ, số, dấu _ hoặc -.");
  const name = requiredText(input.name, 120, "name"); const baseUnit = requiredText(input.baseUnit, 10, "baseUnit");
  if (input.group.trim().length > 60) invalid("groupName", "Nhóm không vượt 60 ký tự.");
  const minStock = numericField(input.minStock, 9, 3, false, "minStock");
  if (input.units.length > 50) invalid("units", "Tối đa 50 đơn vị quy đổi.");
  const names = new Set<string>();
  const units = input.units.map(unit => {
    const unitName = requiredText(unit.unitName, 20, "units");
    const factorToBase = numericField(unit.factor, 10, 4, true, "units");
    const key = unitName.toLocaleLowerCase("vi-VN");
    if (names.has(key)) invalid("units", "Tên đơn vị quy đổi không được trùng nhau.");
    if (key === baseUnit.toLocaleLowerCase("vi-VN") && factorToBase !== 1) invalid("units", "Hệ số của đơn vị gốc phải bằng 1.");
    names.add(key); return { unitName, factorToBase };
  });
  return { ingredientCode, name, baseUnit, minStock, units, allowDuplicateName, kind: "RAW", ...(input.group.trim() ? { groupName: input.group.trim() } : {}), ...(input.supplier ? { defaultSupplierId: input.supplier } : {}) };
}
export function isDuplicateWarning(error: unknown): boolean {
  // Backend hiện dùng thông báo này cho UC08 E3; không biến các conflict khác thành quyền override.
  return error instanceof ApiError && error.status === 409 && error.message.startsWith("Duplicate name warning");
}
