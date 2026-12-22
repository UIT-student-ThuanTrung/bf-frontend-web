import { z } from "zod";
import type { components } from "@/shared/api/generated/schema";
import { pageSchema } from "@/features/inventory/api/schemas";
import { uuidString } from "@/shared/lib/uuid-schema";

type Schema = components["schemas"];
export const uuid = uuidString();
const number = z.number().finite();
const optionalId = uuid.nullish().transform(value => value ?? undefined);
const optionalNumber = number.nullish().transform(value => value ?? undefined);
const optionalText = z.string().nullish().transform(value => value ?? undefined);
const time = z.string().datetime({ offset: true });
export const attachmentPath = z.string().regex(/^\/api\/v1\/inventory\/attachments\/[0-9a-f-]{36}$/i);
export const financialStatuses = ["NONE", "NOT_REQUIRED", "DEBT_RECORDED", "PENDING", "DELIVERED", "DEAD", "ADJUSTED"] as const;
const line = z.object({
  lineId: uuid, ingredientId: uuid, rawName: z.string(), purchaseUnit: z.string(), quantity: number.positive(), unitPrice: number.nonnegative(),
  lotCode: optionalText, expiryDate: optionalText, zeroPriceReason: optionalText, conversionFactor: optionalNumber, baseQuantity: optionalNumber, lineTotal: optionalNumber,
  baselinePrice: optionalNumber, baseUnitPrice: optionalNumber, priceChangePercent: optionalNumber,
}) satisfies z.ZodType<Schema["Line"]>;
const summary = z.object({
  receiptId: uuid, tenantId: uuid, branchId: uuid, supplierId: optionalId, source: z.literal("MANUAL"), status: z.enum(["DRAFT", "CONFIRMED"]),
  paymentMode: z.enum(["PAID", "DEBT"]), totalAmount: number.int().nonnegative(), version: number.int().nonnegative(),
  createdAt: time, financialStatus: z.enum(financialStatuses),
}) satisfies z.ZodType<Schema["ReceiptSummary"]>;
export const purchaseReceipt = summary.extend({
  fund: z.enum(["CASH", "BANK"]).nullish().transform(value => value ?? undefined),
  confirmKey: optionalId, createdBy: uuid, confirmedBy: optionalId,
  confirmedAt: time.nullish().transform(value => value ?? undefined), lines: z.array(line),
  invoiceImageUrl: attachmentPath.nullish().transform(value => value ?? undefined), replacementReceiptId: optionalId, replacesReceiptId: optionalId,
}) satisfies z.ZodType<Schema["PurchaseReceipt"]>;
export type PurchaseReceipt = z.infer<typeof purchaseReceipt>;
export type ReceiptSummary = z.infer<typeof summary>;
export const receiptPage = pageSchema(summary);
export const settingsSchema = z.object({ warningPercent: number.positive(), approvalPercent: number.positive() }) satisfies z.ZodType<Schema["Settings"]>;
export const quoteSchema = z.object({
  receiptId: uuid, version: number.int().nonnegative(), fingerprint: z.string().regex(/^[a-f0-9]{64}$/), settings: settingsSchema,
  warnings: z.array(z.object({ ingredientId: uuid, baselinePrice: number.positive(), newPrice: number.nonnegative(), changePercent: number.nonnegative(), approvalRequired: z.boolean() })),
}) satisfies z.ZodType<Schema["Quote"]>;
export type ReceiptQuote = z.infer<typeof quoteSchema>;
export const approvalSchema = z.object({
  requestId: uuid, tenantId: uuid, branchId: uuid, actionType: z.enum(["RECEIPT_PRICE_VARIANCE", "RECEIPT_ADJUST"]),
  targetId: uuid, fingerprint: z.string().regex(/^[a-f0-9]{64}$/), requestedBy: uuid, approvedBy: uuid, expiresAt: time,
}) satisfies z.ZodType<Schema["Auth_Approval"]>;
export type ReceiptApproval = z.infer<typeof approvalSchema>;
export const approverPage = pageSchema(z.object({ approverId: uuid, displayName: z.string(), roleCode: z.enum(["OWNER", "MANAGER"]) })) satisfies z.ZodType<Schema["Auth_ReceiptApproverPage"]>;
export const attachmentSchema = z.object({ attachmentId: uuid, invoiceImageUrl: attachmentPath, contentType: z.enum(["image/jpeg", "image/png"]), byteLength: number.int().positive().max(5 * 1024 * 1024) }) satisfies z.ZodType<Schema["Attachment"]>;
export const adjustmentSchema = z.object({ adjustmentId: uuid, originalReceiptId: uuid, replacementReceiptId: uuid, confirmKey: uuid, reason: z.string() }) satisfies z.ZodType<Schema["Adjustment"]>;
export const outboxSchema = z.array(z.object({ eventId: uuid, receiptId: uuid, status: z.enum(["PENDING", "DELIVERED", "DEAD"]), attempts: number.int().nonnegative(), nextAttemptAt: time })) satisfies z.ZodType<Schema["EventStatus"][]>;
export const supplierDebtSchema = z.object({ supplierId: uuid, branchId: uuid, payableBalance: number.int() }) satisfies z.ZodType<Schema["SupplierDebt"]>;
