import { StaffAccount } from "@/shared/auth/StaffAccount";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/shared/api/client";
import { getSessionEpoch } from "@/shared/auth/session";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { useSession } from "@/shared/auth/useSession";
import type { KdsLayoutContext } from "./KdsLayout";

export function KitchenAccount({ logout, loggingOut }: KdsLayoutContext) {
  const session = useSession();
  const { branch } = useActiveBranch();
  const branchId = session?.claims.branchId;
  const current = useQuery({
    queryKey: ["kds-current-branch", getSessionEpoch(), session?.claims.tenantId, branchId],
    enabled: session?.claims.role === "KITCHEN" && !!branchId,
    retry: false,
    staleTime: 60000,
    queryFn: async ({ signal }) => {
      const value = await apiClient<{ branchId: string; name: string }>("/api/v1/auth/staffs/current-branch", { signal });
      if (value.branchId !== branchId || !value.name?.trim()) throw new Error("Không xác định được chi nhánh");
      return value.name;
    },
  });
  if (!session) return null;

  const role = session.claims.role;
  const location = (role === "KITCHEN" ? current.data : branch?.branchName)
    || (current.isLoading ? "Đang tải chi nhánh…" : "Chưa đọc được chi nhánh");
  return <StaffAccount area="kds" branch={location} logout={logout} loggingOut={loggingOut} />;
}
