import { z } from "zod";
import { apiClient, ApiError } from "@/shared/api/client";
import { getSessionSnapshot } from "@/shared/auth/session";
import type { components } from "@/shared/api/generated/schema";
import { uuidString } from "@/shared/lib/uuid-schema";

type Schema = components["schemas"];
const id = uuidString();
const number = z.number().finite();
export const variantSchema = z.object({ id, sizeCode: z.string(), sizeName: z.string(), isActive: z.boolean() });
export const productSchema = z.object({ id, tenantId: id, productName: z.string(), productCode: z.string(), status: z.string(), isTopping: z.boolean(), variants: z.array(variantSchema) });
export const optionSchema = z.object({ optionItemId: id, topping: z.boolean(), itemCode: z.string(), itemName: z.string() }) satisfies z.ZodType<Schema["Catalog_OptionDefinition"]>;
export const groupSchema = z.object({ optionGroupId: id, groupCode: z.string(), groupName: z.string(), selectionType: z.enum(["SINGLE", "MULTI"]), minSelect: number.int().nonnegative(), maxSelect: number.int().nonnegative(), required: z.boolean(), options: z.array(optionSchema) }) satisfies z.ZodType<Schema["Catalog_OptionGroupDefinition"]>;
export const ownerSchema = z.object({ ownerType: z.enum(["PRODUCT_VARIANT", "OPTION_ITEM"]), ownerId: id, productId: id.nullish(), active: z.boolean(), allowedOptionItemIds: z.array(id), optionGroups: z.array(groupSchema) });
export const materialSchema = z.object({ ingredientId: id, tenantId: id, ingredientCode: z.string(), name: z.string(), kind: z.string(), baseUnit: z.string(), isActive: z.boolean() });
const replacement = z.object({ ingredientId: id, quantity: number.nonnegative(), unit: z.string().min(1) });
const rule = z.object({ optionItemId: id, action: z.enum(["NO_CHANGE", "SET_QUANTITIES"]), replacements: z.array(replacement) });
export const policySchema = z.object({ optionGroupId: id, impact: z.enum(["DISPLAY_ONLY", "ADJUSTS_BASE"]), options: z.array(rule) });
export const recipeSchema = z.object({ recipeId: id, ownerType: z.enum(["PRODUCT_VARIANT", "OPTION_ITEM", "INGREDIENT"]), ownerId: id, version: number.int().positive(), effectiveFrom: z.string().datetime({ offset: true }), status: z.string(), lines: z.array(z.object({ ingredientId: id, quantity: number.positive(), unit: z.string(), wastePct: number.min(0).max(100), stockUnit: z.string(), conversionFactor: number.positive() })), optionPolicies: z.array(policySchema) }) satisfies z.ZodType<Schema["Recipe_RecipeResponse"]>;
export const previewSchema = z.object({ at: z.string().datetime({ offset: true }), recipes: z.array(z.object({ recipeId: id, ownerType: z.enum(["PRODUCT_VARIANT", "OPTION_ITEM", "INGREDIENT"]), ownerId: id, version: number.int().positive() })), deductions: z.array(z.object({ ingredientId: id, totalStockDeduction: number.nonnegative(), stockUnit: z.string() })), warnings: z.array(z.object({ ownerType: z.enum(["PRODUCT_VARIANT", "OPTION_ITEM", "INGREDIENT"]), ownerId: id, message: z.string() })) }) satisfies z.ZodType<Schema["Recipe_PreviewResponse"]>;
export type Product = z.infer<typeof productSchema>;
export type Owner = z.infer<typeof ownerSchema>;
export type Material = z.infer<typeof materialSchema>;
export type Recipe = z.infer<typeof recipeSchema>;
export type Policy = z.infer<typeof policySchema>;
export type Target = { ownerType: "PRODUCT_VARIANT" | "OPTION_ITEM"; ownerId: string };
export type Publish = Schema["Recipe_PublishRequest"];
function scope() {
  const who = getSessionSnapshot()?.claims;
  if (!who || who.profile !== "tenant" || !["OWNER", "MANAGER"].includes(who.role)) throw new ApiError("Chỉ chủ cửa hàng hoặc quản lý được cấu hình công thức.", 403);
  return who;
}
const path = (target: Target) => `/api/v1/recipes/owners/${target.ownerType}/${id.parse(target.ownerId)}`;
function match(recipe: Recipe, target: Target) {
  if (recipe.ownerType !== target.ownerType || recipe.ownerId !== target.ownerId) throw new ApiError("Công thức trả về không khớp lựa chọn.", 502);
  return recipe;
}
export async function products(signal: AbortSignal) {
  const who = scope(); const rows = z.array(productSchema).parse(await apiClient("/api/v1/products", { signal }));
  if (rows.some(row => row.tenantId !== who.tenantId)) throw new ApiError("Danh mục không khớp gian hàng.", 502);
  return rows;
}
export async function owner(target: Target, signal: AbortSignal) {
  scope(); const data = ownerSchema.parse(await apiClient(`/api/v1/products/recipe-owners/${target.ownerType}/${id.parse(target.ownerId)}`, { signal }));
  if (data.ownerType !== target.ownerType || data.ownerId !== target.ownerId || !data.active) throw new ApiError("Size/Topping đã thay đổi hoặc ngừng hoạt động.", 502);
  return data;
}
export async function materials(signal: AbortSignal) {
  const who = scope(); const rows: Material[] = [];
  // Read every server page; never silently omit materials beyond the first100.
  let page = 0; let pages = 1;
  do {
    const data = z.object({ content: z.array(materialSchema), page: number.int(), totalPages: number.int().nonnegative() }).parse(await apiClient("/api/v1/ingredients", { params: { page, size: 100 }, signal }));
    if (data.page !== page || data.content.some(row => row.tenantId !== who.tenantId)) throw new ApiError("Nguyên liệu không khớp ngữ cảnh.", 502);
    rows.push(...data.content); pages = data.totalPages; page++;
  } while (page < pages);
  return rows;
}
export async function current(target: Target, signal: AbortSignal) {
  // A404 is missing-formula only after the caller successfully resolves the same owner.
  await owner(target, signal);
  try { return match(recipeSchema.parse(await apiClient(path(target), { signal })), target); }
  catch (error) { if (error instanceof ApiError && error.status === 404) return null; throw error; }
}
export async function history(target: Target, signal: AbortSignal) {
  scope(); const data = z.array(recipeSchema).parse(await apiClient(path(target) + "/versions", { signal }));
  data.forEach(row => match(row, target)); return data;
}
export async function publish(target: Target, body: Publish, signal: AbortSignal) {
  scope(); return match(recipeSchema.parse(await apiClient(path(target) + "/versions", { method: "POST", body, signal })), target);
}
// HTTP query decimals remain text on the wire: do not round exact user input through Number.
export function previewQuantity(value: string) {
  const text = value.trim();
  if (!/^\d+(?:\.\d+)?$/.test(text) || !/[1-9]/.test(text)) throw new Error("Số lượng bán phải là số thập phân lớn hơn0.");
  return text;
}
export async function preview(variantId: string, quantity: string, optionItemIds: string[], at: string | undefined, signal: AbortSignal) {
  scope(); id.parse(variantId); const amount = previewQuantity(quantity); optionItemIds.forEach(value => id.parse(value));
  return previewSchema.parse(await apiClient(`/api/v1/recipes/variants/${variantId}/deductions`, { params: { quantity: amount, optionItemIds: optionItemIds.join(","), at }, signal }));
}
