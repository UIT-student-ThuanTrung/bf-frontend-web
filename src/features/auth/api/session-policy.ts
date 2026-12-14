import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import type { components } from "@/shared/api/generated/schema";
import { apiClient } from "@/shared/api/client";
import { getSessionEpoch, getSessionSnapshot } from "@/shared/auth/session";
import { useSession } from "@/shared/auth/useSession";

const path = "/api/v1/auth/branches/current/session-policy";
const id = z.string().uuid();
const scope = { tenantId: id, branchId: id };
const policy = z.object({ ...scope, idleMinutes: z.number().int().positive(), keepKds: z.boolean() }) satisfies z.ZodType<components["schemas"]["Auth_SessionPolicy"]>;
const employee = z.object({ ...scope, staffId: id, username: z.string(), fullName: z.string() }) satisfies z.ZodType<components["schemas"]["Auth_LockedStaff"]>;
function scoped<T extends { tenantId: string; branchId: string }>(result: T): T {
  const current = getSessionSnapshot()?.claims;
  if (result.tenantId !== current?.tenantId || result.branchId !== current.branchId) throw new Error("Sai chi nhánh");
  return result;
}
export function useStaffPolicy() {
  const claims = useSession()?.claims;
  return useQuery({
    queryKey: ["session-policy", getSessionEpoch(), claims?.tenantId, claims?.branchId],
    enabled: !!claims?.branchId, retry: false, gcTime: 0, refetchInterval: 60000,
    queryFn: async ({ signal }) => scoped(policy.parse(await apiClient(path, { signal }))),
  });
}
export async function savePolicy(idleMinutes: number, keepKds: boolean) {
  return scoped(policy.parse(await apiClient(path, { method: "PUT", body: { idleMinutes, keepKds } satisfies components["schemas"]["Auth_ChangeSessionPolicy"] })));
}
export async function lockedStaff(signal: AbortSignal) {
  return employee.array().parse(await apiClient("/api/v1/auth/staffs/locked", { signal })).map(scoped);
}
