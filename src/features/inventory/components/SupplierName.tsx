import { useQuery } from "@tanstack/react-query";
import { useInventoryScope } from "@/features/inventory/api/use-inventory";
import { suppliers } from "@/features/inventory/api/inventory-api";
import { shortCode } from "@/shared/auth/useStaffNames";

export function SupplierName({ id }: { id: string }) {
  const scope = useInventoryScope();
  const query = useQuery({
    queryKey: [...scope.key, "supplier-name", id], enabled: !!scope.session, retry: false,
    staleTime: 60000, gcTime: 0,
    queryFn: async ({ signal }) => {
      for (let page = 0; page < 50; page++) {
        const result = await suppliers(page, signal);
        const supplier = result.content.find(item => item.supplierId === id);
        if (supplier) return supplier.name;
        if (page + 1 >= result.totalPages) break;
      }
      return null;
    },
  });
  return <>{query.isPending ? "Đang tra cứu…" : query.data ?? "Nhà cung cấp " + shortCode(id)}</>;
}
