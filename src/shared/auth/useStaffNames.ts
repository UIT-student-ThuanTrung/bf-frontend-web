import { z } from "zod";
import { apiClient } from "@/shared/api/client";
import { useQuery } from "@tanstack/react-query";
import { listStaffs } from "@/features/auth/api/auth-api";
import { getSessionEpoch } from "./session";
import { useSession } from "./useSession";
import { ROLE_LABELS, USER_ROLES } from "./roles";

export function roleName(code: string) {
  const role = USER_ROLES.find(value => value === code);
  return role ? ROLE_LABELS[role] : code;
}

export function shortCode(id: string) {
  return /^[a-f0-9]{8}-[a-f0-9-]{27}$/i.test(id) ? "#" + id.slice(0, 8).toUpperCase() : id;
}

export function useStaffNames() {
  const session = useSession();
  const claims = session?.claims;
  const limited = !!claims?.branchId && ["CASHIER", "WAITER", "STOREKEEPER"].includes(claims.role);
  const { data, isLoading } = useQuery({
    queryKey: ["staff-names", getSessionEpoch(), claims?.tenantId, claims?.branchId],
    enabled: limited || claims?.role === "OWNER" || claims?.role === "MANAGER",
    retry: false, gcTime: 0, staleTime: 60000,
    queryFn: async ({ signal }) => {
      if (limited) {
        return z.array(z.object({ userId: z.string().uuid(), fullName: z.string().trim().min(1) }))
          .parse(await apiClient("/api/v1/auth/staffs/branch-names", { signal }));
      }
      const rows = await listStaffs(signal);
      return rows.filter(row => row.tenantId === claims?.tenantId && (claims?.role === "OWNER" || row.branchId === claims?.branchId))
        .map(row => ({ userId: row.userId, fullName: row.fullName || row.username }));
    },
  });
  const names = new Map((data ?? []).map(row => [row.userId, row.fullName]));
  if (claims && session?.profile?.fullName) names.set(claims.subject, session.profile.fullName);
  const person = (id?: string | null) => id ? names.get(id) ?? "Nhân viên " + shortCode(id) : "Chưa rõ người thực hiện";
  return { names, person, loading: isLoading };
}
