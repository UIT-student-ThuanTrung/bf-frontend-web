import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiClient } from "@/shared/api/client";
import type { components } from "@/shared/api/generated/schema";
import { getSessionEpoch, getSessionSnapshot } from "@/shared/auth/session";

type Schema = components["schemas"];
const id = z.string().uuid();
const orderSchema = z.object({
  tenantId: id, branchId: id, orderId: id, orderType: z.literal("TAKEAWAY"), queueNo: z.string(),
  holdsTable: z.literal(false), tableId: id.nullish(), status: z.enum(["DRAFT", "PENDING", "PAID"]),
  items: z.array(z.object({ orderItemId: id, status: z.enum(["DRAFT","QUEUED","IN_PROGRESS","DONE","SERVED","CANCELLED"]) })),
  batches: z.array(z.object({ batchId: id, parts: z.array(z.object({ orderItemId: id, ticketId: id })) })),
}) satisfies z.ZodType<Schema["Order_View"]>;
const kitchen = z.object({
  id, tenantId: id, branchId: id, orderId: id, batchId: id, orderType: z.literal("TAKEAWAY"), queueNo: z.string(),
  status: z.enum(["QUEUED","IN_PROGRESS","READY","SERVED","CANCELLED"]),
  items: z.array(z.object({ orderItemId: id, status: z.enum(["QUEUED","IN_PROGRESS","DONE","SERVED","CANCELLED"]) })),
}) satisfies z.ZodType<Schema["Kitchen_KitchenTicketResponse"]>;

type Row = { orderId: string; queueNo: string };
export function pickupState(row: Row, tenant: string, branch: string, sale: unknown, response: unknown) {
  const order = orderSchema.parse(sale);
  const tickets = kitchen.array().parse(response);
  const matches = (r: z.infer<typeof kitchen> | z.infer<typeof orderSchema>) =>
    r.tenantId === tenant && r.branchId === branch && r.orderId === row.orderId && r.queueNo === row.queueNo;
  if (!matches(order) || !tickets.every(matches)) return "Chưa xác minh";
  const active = order.items.filter(i => i.status !== "CANCELLED");
  if (!active.length || active.some(i => i.status === "DRAFT")) return "Chưa gửi đủ món";
  if (!tickets.length || tickets.some(t => !["READY","SERVED","CANCELLED"].includes(t.status))) return "Chưa sẵn sàng";
  const parts = order.batches.flatMap(b => b.parts.map(p => ({ ...p, batchId: b.batchId })));
  const complete = parts.length > 0 && active.every(i => parts.some(p => p.orderItemId === i.orderItemId)) &&
    parts.filter(p => active.some(i => i.orderItemId === p.orderItemId)).every(p =>
      tickets.some(t => t.batchId === p.batchId && t.id === p.ticketId && ["READY","SERVED"].includes(t.status) &&
        t.items.some(item => item.orderItemId === p.orderItemId && ["DONE","SERVED"].includes(item.status))));
  if (!complete) return "Chưa xác minh";
  return tickets.some(t => t.status === "READY") ? "Sẵn sàng · Gọi #" + row.queueNo : "Đã giao";
}

export function Pickup({ row }: { row: Row }) {
  const scope = getSessionSnapshot()?.claims;
  const result = useQuery({
    queryKey: ["pickup", getSessionEpoch(), row.orderId, row.queueNo],
    retry: false, gcTime: 0, refetchInterval: 10000,
    queryFn: async ({ signal }) => {
      if (!scope?.tenantId || !scope.branchId || scope.role !== "CASHIER") return "Chưa xác minh";
      const [tickets, sale] = await Promise.all([
        apiClient("/api/v1/kitchen/orders/" + row.orderId + "/tickets", { signal }),
        apiClient("/api/v1/orders/" + row.orderId, { signal }),
      ]);
      return pickupState(row, scope.tenantId, scope.branchId, sale, tickets);
    },
  });
  return <span className="block font-semibold" role="status">{result.isError || result.isPaused || !navigator.onLine ? "Chưa xác minh" : result.isFetching ? "Đang kiểm tra…" : result.data}</span>;
}
