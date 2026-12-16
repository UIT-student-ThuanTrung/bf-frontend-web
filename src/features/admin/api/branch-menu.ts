import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { ApiError, apiClient } from "@/shared/api/client";
import type { components } from "@/shared/api/generated/schema";
import { getSessionEpoch, getSessionSnapshot } from "@/shared/auth/session";

type BranchScope = { tenantId: string; branchId: string };

const monetaryValue = z.number().int().nonnegative().max(999_999_999_999);
type CatalogSchema = components["schemas"];
const productSchema = z.object({
  productId: z.uuid(),
  productName: z.string().min(1),
  available: z.boolean(),
  availabilityOverride: z.boolean().nullish().transform(value => value ?? null),
  priceOverride: monetaryValue.nullish().transform(value => value ?? null),
  variants: z.array(z.object({
    variantId: z.uuid(),
    variantName: z.string().min(1),
    basePrice: monetaryValue,
    effectivePrice: monetaryValue,
  })),
});

export type BranchMenuProduct = z.output<typeof productSchema>;
type MenuOverride = { available: boolean | null; priceOverride: number | null };

const menuPath = "/api/v1/products/branch-menu";

function requireScope(scope: BranchScope) {
  const claims = getSessionSnapshot()?.claims;
  if (claims?.role !== "OWNER" || claims.branchId !== scope.branchId || claims.tenantId !== scope.tenantId) {
    throw new ApiError("Cấu hình món cần phiên chủ gian hàng tại đúng chi nhánh.", 403);
  }
}

export function useBranchMenu(scope: BranchScope) {
  return useQuery({
    queryKey: ["admin", "branch-menu", scope.tenantId, scope.branchId, getSessionEpoch()],
    retry: false,
    refetchOnMount: "always",
    queryFn: async ({ signal }) => {
      requireScope(scope);
      const payload = z.object({ tenantId: z.uuid(), branchId: z.uuid(), products: z.array(productSchema) })
        .parse(await apiClient(menuPath, { signal, cache: "no-store" }));
      if (payload.tenantId !== scope.tenantId || payload.branchId !== scope.branchId) {
        throw new ApiError("Kết quả thực đơn không khớp chi nhánh đang chọn.", 502);
      }
      return payload;
    },
  });
}

function overridePath(productId: string) {
  return "/api/v1/products/" + z.uuid().parse(productId) + "/branch-menu";
}

export async function saveBranchMenuOverride(scope: BranchScope, productId: string, body: MenuOverride, signal: AbortSignal) {
  requireScope(scope);
  const payload: CatalogSchema["Catalog_Update"] = {
    available: body.available ?? undefined,
    priceOverride: body.priceOverride ?? undefined,
  };
  const product = productSchema.parse(await apiClient(overridePath(productId), { method: "PUT", body: payload, signal }));
  if (product.productId !== productId) throw new ApiError("Kết quả lưu không khớp món đã chọn.", 502);
}

export async function removeBranchMenuOverride(scope: BranchScope, productId: string, signal: AbortSignal) {
  requireScope(scope);
  await apiClient(overridePath(productId), { method: "DELETE", signal });
}
