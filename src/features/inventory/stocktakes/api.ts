import { z } from "zod";
import { apiClient, ApiError } from "@/shared/api/client";
import type { components } from "@/shared/api/generated/schema";
import { getSessionSnapshot } from "@/shared/auth/session";
import { uuidString } from "@/shared/lib/uuid-schema";

type Schema = components["schemas"];
const path = "/api/v1/inventory/stocktakes";
const id = uuidString();
const number = z.number().finite();
const maybe = number.nullish().transform(n => n ?? undefined);
const version = number.int().nonnegative().safe();
export const reason = z.enum(["PREP_LOSS", "SPOILAGE", "COUNT_ERROR", "UNKNOWN"]);
const part = z.object({
  locationKey: z.string().trim().min(1).max(120), quantity: number.nonnegative(),
  unitName: z.string().min(1), observedAt: z.string().datetime({ offset: true }),
  netPhysicalChange: number, reconciliationReference: z.string().trim().min(1).max(500),
}) satisfies z.ZodType<Schema["CountPart"]>;
const detail = z.object({
  detailId: id, ingredientId: id, name: z.string(), baseUnit: z.string(),
  snapshotUnits: z.record(z.string(), number.positive()), systemQty: number,
  countedQty: maybe, diffQty: maybe, diffValue: maybe,
  reasonCode: reason.nullish().transform(r => r ?? undefined), parts: part.array(),
}) satisfies z.ZodType<Schema["Detail"]>;
const stocktake = z.object({
  stocktakeId: id, tenantId: id, branchId: id, roundId: id, version,
  snapshotAt: z.string().datetime({ offset: true }), scope: z.enum(["ALL", "GROUP"]),
  groupName: z.string().nullish().transform(g => g ?? undefined),
  status: z.enum(["OPEN", "SUBMITTED", "APPROVED", "CANCELLED"]),
  thresholdMode: z.literal("SHADOW_UNCONFIGURED"), details: detail.array(),
}) satisfies z.ZodType<Schema["Stocktake"]>;
const review = z.object({
  stocktakeId: id, version, roundId: id, fingerprint: z.string().min(1),
  thresholdMode: z.literal("SHADOW_UNCONFIGURED"), managerParticipated: z.boolean(),
  lines: z.array(z.object({
    detailId: id, ingredientId: id, systemQty: number, countedQty: number, diffQty: number,
    currentQty: number, changesSinceSnapshot: number, projectedQty: number,
    postingCost: maybe, valuationStatus: z.enum(["KNOWN", "PENDING_COST"]),
  })),
}) satisfies z.ZodType<Schema["Review"]>;

export type Period = z.infer<typeof stocktake>;
export type Line = z.infer<typeof detail>;
export type Quote = z.infer<typeof review>;
export type Valuation = Schema["ReviewInput"];
export type Count = Schema["Count"];
export type Transition = "submit" | "reject" | "cancel" | "recount";
export type Change =
  | { kind: "create"; body: Schema["Create"] }
  | { kind: "count"; period: Period; detailId: string; body: Count }
  | { kind: Transition; period: Period; body: Schema["Action"] }
  | { kind: "approve"; period: Period; body: Schema["Approve"] };

function checked(data: unknown, expected?: string) {
  const result = stocktake.parse(data);
  const c = getSessionSnapshot()?.claims;
  if (c?.tenantId !== result.tenantId || c.branchId !== result.branchId ||
      (expected && result.stocktakeId !== expected)) throw new ApiError("Sai phạm vi kỳ kiểm kê.", 403);
  return result;
}
export async function periods(page: number, signal: AbortSignal) {
  const result = z.object({ content: stocktake.array(), page: z.literal(page), totalPages: version })
    .parse(await apiClient(path, { params: { page, size: 10 }, signal }));
  return { rows: result.content.map(row => checked(row)), pages: result.totalPages };
}
export async function loadPeriod(key: string, signal: AbortSignal) {
  return checked(await apiClient(path + "/" + id.parse(key), { signal }), key);
}
export async function change(input: Change, key: string, signal: AbortSignal) {
  const previous = input.kind === "create" ? undefined : input.period;
  const suffix = input.kind === "count" ? "details/" + id.parse(input.detailId) : input.kind;
  const url = previous ? path + "/" + previous.stocktakeId + "/" + suffix : path;
  const result = await apiClient(url, {
    method: input.kind === "count" ? "PUT" : "POST", signal, body: input.body,
    idempotencyKey: input.kind === "count" ? undefined : key,
    headers: previous ? { "If-Match": '"' + previous.stocktakeId + ":" + previous.version + '"' } : {},
  });
  return checked(result, previous?.stocktakeId);
}
export async function reconcile(period: Period, valuation: Valuation, signal: AbortSignal) {
  const data = review.parse(await apiClient(path + "/" + period.stocktakeId + "/review", {
    method: "POST", body: valuation, signal,
  }));
  const rows = new Map(period.details.map(d => [d.detailId, d]));
  if (data.stocktakeId !== period.stocktakeId || data.roundId !== period.roundId ||
    data.version !== period.version || data.lines.length !== rows.size || !data.lines.every(line => {
      const d = rows.get(line.detailId);
      return d?.ingredientId === line.ingredientId && d.diffQty === line.diffQty &&
        d.countedQty === line.countedQty && d.systemQty === line.systemQty && rows.delete(line.detailId);
    })) throw new ApiError("Kỳ kiểm kê đã thay đổi. Tải lại trước khi duyệt.", 409);
  return data;
}
