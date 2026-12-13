import { useBranches } from "@/features/inventory/api/use-inventory";
import { useSession } from "@/shared/auth/useSession";

export function useActiveBranch() {
  const session = useSession();
  const query = useBranches();
  const branchId = session?.claims.branchId ?? "";
  const branches = query.isError ? [] : (query.data?.branches ?? []).map(branch => ({
    branchId: branch.branchId,
    branchCode: branch.branchCode,
    branchName: branch.name,
    timezone: branch.timezone,
  }));
  return { branchId, branch: branches.find(branch => branch.branchId === branchId) ?? null, branches };
}
