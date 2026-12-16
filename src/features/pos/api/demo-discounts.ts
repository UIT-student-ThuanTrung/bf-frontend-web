import { z } from "zod";
import { apiClient } from "@/shared/api/client";
import type { components } from "@/shared/api/generated/schema";
import type { Ticket } from "./tickets";

type Schema = components["schemas"];
export type DiscountInput = Schema["Order_ApplyDiscountInput"];
type ApprovedDiscount = Schema["Order_ApprovedDiscountInput"];

function path(orderId: string, action: string) {
  return "/api/v1/orders/" + z.uuid().parse(orderId) + "/" + action;
}

export async function readDemoDiscountAvailability(orderId: string, signal: AbortSignal) {
  const response = await apiClient(path(orderId, "demo-discounts"), { signal, cache: "no-store" });
  return z.object({ available: z.boolean() }).parse(response).available;
}

export async function readDemoApprovers(orderId: string, signal: AbortSignal) {
  const response = await apiClient(path(orderId, "discount-approvers"), { signal, cache: "no-store" });
  return z.array(z.object({ approverId: z.uuid(), displayName: z.string().min(1) })).parse(response);
}

export async function commitDemoDiscount(
  order: Pick<Ticket, "orderId" | "version">,
  key: string,
  body: DiscountInput | ApprovedDiscount,
  signal: AbortSignal,
) {
  const action = "approverId" in body ? "discount-approval" : "demo-discounts";
  const response = await apiClient(path(order.orderId, action), {
    method: "POST", idempotencyKey: key, signal, headers: { "If-Match": '"' + order.version + '"' }, body,
  });
  const result = z.object({ order: z.object({ orderId: z.uuid() }) }).parse(response);
  if (result.order.orderId !== order.orderId) throw new Error("Phản hồi giảm giá không khớp đơn.");
}
