import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiClient } from "@/shared/api/client";
import { getSessionEpoch } from "@/shared/auth/session";
import { useSession } from "@/shared/auth/useSession";

const row = z.object({
  tableId: z.string().uuid().nullish(), createdBy: z.string().uuid().nullish(),
  orderType: z.string().nullish(), itemTotal: z.number().nullish(),
  refunds: z.array(z.object({
    refundedAt: z.iso.datetime({ offset: true }), refundedBy: z.string().nullish(),
    amount: z.number(), reason: z.string().nullish(), paymentMethod: z.string(),
  })).nullish(),
  draftDiscard: z.object({
    occurredAt: z.iso.datetime({ offset: true }), actorId: z.string().nullish(), reason: z.string().nullish(),
  }).nullish(),
  cancellations: z.array(z.object({
    occurredAt: z.iso.datetime({ offset: true }), actorId: z.string().nullish(),
    orderItemId: z.string().nullish(), reason: z.string().nullish(),
  })).nullish(),
  orderId: z.string().uuid(), createdAt: z.string().datetime({ offset: true }),
  status: z.string(), queueNo: z.string().nullish(), reference: z.string().nullish(),
  amount: z.number().int().nullish(), reviewStatus: z.string().nullish(),
});
export type OrderRow = z.infer<typeof row>;
export function useOrderLookup(reviews: boolean, search: string, page: number, filters?: Record<string, string>) {
  const claims = useSession()?.claims;
  return useQuery({
    queryKey: ["order-lookup", getSessionEpoch(), claims?.tenantId, claims?.branchId, reviews, search, page, filters],
    enabled: !!claims?.branchId && (claims.role === "MANAGER" || claims.role === "OWNER"),
    gcTime: 0, retry: false,
    queryFn: async ({ signal }) => {
      const query = new URLSearchParams({ reviews: String(reviews), search, page: String(page) });
      if (filters) {
        query.set("management", "true");
        for (const [key, value] of Object.entries(filters)) if (value && key !== "search") query.set(key, value);
      }
      return row.array().parse(await apiClient("/api/v1/orders/lookup?" + query, { signal, cache: "no-store" }));
    },
  });
}
