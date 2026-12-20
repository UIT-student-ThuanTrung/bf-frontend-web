import { z } from "zod";
import type { components } from "@/shared/api/generated/schema";
import { uuidString } from "@/shared/lib/uuid-schema";

type Schema = components["schemas"];
const id = uuidString();
const number = z.number().finite();
// Metadata tùy chọn của DTO được chuẩn hóa thành thiếu giá trị để hiển thị dấu —.
const metadata = z.string().nullish().transform(value => value ?? undefined);
export const unitSchema = z.object({ unitName: z.string().min(1), factorToBase: number.positive() }) satisfies z.ZodType<Schema["Unit"]>;
export const ingredientSchema = z.object({
  ingredientId: id, tenantId: id, ingredientCode: z.string(), name: z.string(), kind: z.string(), baseUnit: z.string(),
  groupName: metadata, defaultSupplierId: id.nullish().transform(value => value ?? undefined),
  avgCost: number, minStock: number.nonnegative(), isActive: z.boolean(), version: number.int().nonnegative(), units: z.array(unitSchema),
}) satisfies z.ZodType<Schema["Ingredient"]>;
export type Ingredient = z.infer<typeof ingredientSchema>;
export const balanceSchema = z.object({
  ingredientId: id, tenantId: id, branchId: id, ingredientCode: z.string(), name: z.string(), baseUnit: z.string(),
  quantity: number, avgCost: number, minStock: number.nonnegative(), stockValue: number.nullable(), belowMin: z.boolean(), isActive: z.boolean(),
}) satisfies z.ZodType<Schema["Balance"]>;
export type Balance = z.infer<typeof balanceSchema>;
export const movementSchema = z.object({
  movementId: z.string().regex(/^\d+$/), tenantId: id, branchId: id, ingredientId: id, qtyChange: number, balanceAfter: number,
  sourceDocumentId: id.nullish().transform(value => value ?? undefined),
  reason: z.string(), refType: metadata, refId: id.nullish().transform(value => value ?? undefined),
  costAtMoment: number.nullable(), effectiveCostAtMoment: number.nullable(), valuationAdjustment: number,
  createdAt: z.string().datetime({ offset: true }), createdBy: id.nullish().transform(value => value ?? undefined),
}) satisfies z.ZodType<Schema["Movement"]>;
export type Movement = z.infer<typeof movementSchema>;
export const receiptSchema = z.object({ receiptId: id, ingredientId: id, tenantId: id, branchId: id, confirmKey: id, quantity: number.positive(), unitCost: number.nonnegative() }) satisfies z.ZodType<Schema["Receipt"]>;
export type OpeningReceipt = z.infer<typeof receiptSchema>;
export const supplierSchema = z.object({ supplierId: id, name: z.string(), isActive: z.boolean() }) satisfies z.ZodType<Schema["Supplier"]>;
export function pageSchema<T extends z.ZodType>(item: T) {
  return z.object({ content: z.array(item), page: number.int().nonnegative(), size: number.int().positive(), totalElements: number.int().nonnegative(), totalPages: number.int().nonnegative() });
}
export const branchSchema = z.object({ branchId: id, branchCode: z.string(), name: z.string(), timezone: z.string().min(1).refine(value => { try { new Intl.DateTimeFormat("vi-VN", { timeZone: value }); return true; } catch { return false; } }, "Múi giờ chi nhánh không hợp lệ") }) satisfies z.ZodType<Schema["Auth_BranchContextSummary"]>;
export type Branch = z.infer<typeof branchSchema>;
export const branchListSchema = z.object({ tenantId: id, currentBranchId: id.nullable(), branches: z.array(branchSchema), canSwitch: z.boolean() }) satisfies z.ZodType<Schema["Auth_BranchContextList"]>;
export const branchSelectionSchema = z.object({ accessToken: z.string().min(1), tokenType: z.literal("Bearer"), expiresIn: z.literal(900), currentBranch: branchSchema }) satisfies z.ZodType<Schema["Auth_BranchContextSelection"]>;
