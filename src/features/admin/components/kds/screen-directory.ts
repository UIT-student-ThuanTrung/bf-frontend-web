import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/shared/api/client";
import { getSessionEpoch } from "@/shared/auth/session";
import { useSession } from "@/shared/auth/useSession";

export const directoryPath = "/api/v1/kitchen/kds-screens";
export type Screen = { id: string; tenantId: string; branchId: string; displayName: string };

export function useScreens(branchId?: string) {
  const epoch = getSessionEpoch();
  const tenantId = useSession()?.claims.tenantId;
  const directory = useQuery({
    queryKey: ["kds-screens", tenantId, branchId, epoch],
    enabled: Boolean(tenantId && branchId), retry: false, gcTime: 0,
    queryFn: ({ signal }) => apiClient<Screen[]>(directoryPath, { signal, cache: "no-store" }),
  });
  const registered = (directory.data ?? []).filter(row => row.tenantId === tenantId &&
    row.branchId === branchId && typeof row.id === "string" && typeof row.displayName === "string");
  return { directory, registered };
}
