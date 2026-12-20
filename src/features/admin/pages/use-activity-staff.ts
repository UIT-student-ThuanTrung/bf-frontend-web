import { useQuery } from "@tanstack/react-query";
import { listStaffs } from "@/features/auth/api/auth-api";
import { ApiError } from "@/shared/api/client";
import { getSessionEpoch } from "@/shared/auth/session";
import { useSession } from "@/shared/auth/useSession";

export function useActivityStaff() {
  const claims = useSession()?.claims;
  const query = useQuery({
    queryKey: ["activity-staff", getSessionEpoch()],
    enabled: claims?.role === "OWNER",
    queryFn: async ({ signal }) => {
      const rows = await listStaffs(signal);
      if (!Array.isArray(rows)) throw new ApiError("Không đọc được danh sách nhân viên.", 502);
      return rows;
    },
    retry: false,
  });
  const names = new Map<string, string>();
  if (claims?.role === "OWNER") names.set(claims.subject, "Chủ cửa hàng");
  for (const member of query.data ?? []) {
    if (member.tenantId === claims?.tenantId) {
      names.set(member.userId, member.fullName ? `${member.fullName} (${member.username})` : member.username);
    }
  }
  return { names, isError: query.isError };
}
