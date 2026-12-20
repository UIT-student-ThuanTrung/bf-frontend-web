import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiClient } from "@/shared/api/client";
import { getSessionEpoch } from "@/shared/auth/session";
import { useSession } from "@/shared/auth/useSession";

const row = z.object({
  orderId: z.string().uuid(), createdAt: z.string().datetime({ offset: true }),
  status: z.string(), queueNo: z.string().nullish(), reference: z.string().nullish(),
  amount: z.number().int().nullish(), reviewStatus: z.string().nullish(),
});
export type OrderRow = z.infer<typeof row>;
export function useOrderLookup(reviews: boolean, search: string, page: number) {
  const claims = useSession()?.claims;
  return useQuery({
    queryKey: ["order-lookup", getSessionEpoch(), claims?.tenantId, claims?.branchId, reviews, search, page],
    enabled: !!claims?.branchId && (claims.role === "MANAGER" || claims.role === "OWNER"),
    gcTime: 0, retry: false,
    queryFn: async ({ signal }) => {
      const query = new URLSearchParams({ reviews: String(reviews), search, page: String(page) });
      return row.array().parse(await apiClient("/api/v1/orders/lookup?" + query, { signal, cache: "no-store" }));
    },
  });
}
