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
  return id.length > 12 ? "#" + id.slice(0, 8).toUpperCase() : id;
}

export function useStaffNames() {
  const session = useSession();
  const claims = session?.claims;
  const { data } = useQuery({
    queryKey: ["staff-names", getSessionEpoch(), claims?.tenantId, claims?.branchId],
    enabled: claims?.role === "OWNER",
    retry: false, gcTime: 0, staleTime: 60000,
    queryFn: async ({ signal }) => {
      const rows = await listStaffs(signal);
      return rows.filter(row => row.tenantId === claims?.tenantId);
    },
  });
  const names = new Map((data ?? []).map(row => [row.userId, row.fullName || row.username]));
  if (claims && session?.profile?.fullName) names.set(claims.subject, session.profile.fullName);
  const person = (id?: string | null) => id ? names.get(id) ?? "Nhân viên " + shortCode(id) : "Chưa rõ người thực hiện";
  return { names, person };
}
