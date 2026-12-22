import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/shared/auth/useSession";
import { getSessionEpoch } from "@/shared/auth/session";
import { branches } from "@/features/inventory/api/branch-api";
import { balances, balance, ingredientDetail, listIngredients, lookupIngredients, movements, suppliers, type BalanceFilters, type MovementFilters } from "@/features/inventory/api/inventory-api";

export function useInventoryScope() {
  const session = useSession(); const epoch = getSessionEpoch();
  const tenantId = session?.claims.tenantId ?? ""; const branchId = session?.claims.branchId;
  return { session, epoch, tenantId, branchId, key: ["inventory", tenantId, branchId ?? "", session?.claims.subject ?? "", epoch] as const };
}
export function useBranches() {
  const scope = useInventoryScope();
  const role = scope.session?.claims.role;
  const enabled = role === "OWNER" || role === "MANAGER" || role === "STOREKEEPER";
  return useQuery({ queryKey: [...scope.key, "branches"], enabled, retry: false, queryFn: ({ signal }) => branches(signal) });
}
export function useIngredients(q: string, active: boolean | undefined, page: number, size: number, lookup: boolean) {
  const scope = useInventoryScope();
  return useQuery({ queryKey: [...scope.key, "ingredients", q, active, page, size, lookup], enabled: !!scope.session, retry: false, queryFn: async ({ signal }) => {
    if (!lookup) return listIngredients(q, active, page, size, signal);
    const content = q ? await lookupIngredients(q, signal) : [];
    return { content, page: 0, size: 20, totalElements: content.length, totalPages: 1 };
  } });
}
export function useIngredient(id: string) {
  const scope = useInventoryScope();
  return useQuery({ queryKey: [...scope.key, "ingredient", id], enabled: !!id && !!scope.session, retry: false, refetchOnMount: "always", queryFn: ({ signal }) => ingredientDetail(id, signal) });
}
export function useSuppliers(page: number) {
  const scope = useInventoryScope();
  return useQuery({ queryKey: [...scope.key, "suppliers", page], enabled: !!scope.session, retry: false, queryFn: ({ signal }) => suppliers(page, signal) });
}
export function useBalanceSummary(filters: BalanceFilters, ready: boolean) {
  const scope = useInventoryScope();
  return useQuery({
    queryKey: [...scope.key, "balances", filters, "summary"],
    enabled: ready && !!scope.branchId, retry: false,
    queryFn: async ({ signal }) => {
      const ids = new Set<string>();
      let value = 0, missing = 0, low = 0, negative = 0;
      let expected: number | undefined;
      for (let page = 0; ; page++) {
        if (scope.epoch !== getSessionEpoch() || signal.aborted) throw new Error("Phiên kho đã thay đổi.");
        const data = await balances(filters, page, 100, signal);
        expected ??= data.totalElements;
        if (data.totalElements !== expected || (!data.content.length && ids.size < expected))
          throw new Error("Danh sách nguyên liệu đã thay đổi.");
        for (const row of data.content) {
          if (ids.has(row.ingredientId)) throw new Error("Danh sách nguyên liệu đã thay đổi.");
          ids.add(row.ingredientId);
          if (row.stockValue == null) missing++;
          else value += row.stockValue;
          if (row.belowMin) low++;
          if (Number(row.quantity) < 0) negative++;
        }
        if (page + 1 >= data.totalPages) {
          if (ids.size !== expected) throw new Error("Chưa tải đủ nguyên liệu.");
          return { total: ids.size, value, missing, low, negative };
        }
      }
    },
  });
}

export function useBalances(filters: BalanceFilters, page: number, size: number, ready: boolean) {
  const scope = useInventoryScope();
  return useQuery({ queryKey: [...scope.key, "balances", filters, page, size], enabled: ready && !!scope.branchId, retry: false, queryFn: ({ signal }) => balances(filters, page, size, signal) });
}
export function useBalance(id: string, ready: boolean) {
  const scope = useInventoryScope();
  return useQuery({ queryKey: [...scope.key, "balance", id], enabled: ready && !!scope.branchId, retry: false, queryFn: ({ signal }) => balance(id, signal) });
}
export function useMovements(filters: MovementFilters, page: number, size: number, ready: boolean) {
  const scope = useInventoryScope();
  return useQuery({ queryKey: [...scope.key, "movements", filters, page, size], enabled: ready && !!scope.branchId, retry: false, queryFn: ({ signal }) => movements(filters, page, size, signal) });
}
