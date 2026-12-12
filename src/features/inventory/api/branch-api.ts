import { apiClient, ApiError } from "@/shared/api/client";
import type { components } from "@/shared/api/generated/schema";
import { getSessionSnapshot, getSessionEpoch, applyOwnerBranchToken } from "@/shared/auth/session";
import { canSelectInventoryBranch } from "@/shared/auth/roles";
import { branchListSchema, branchSelectionSchema } from "@/features/inventory/api/schemas";

// Nguồn: Auth/Gateway snapshots tại canonical Docs/main8c11553. Không gửi tenant/branch headers.
export async function branches(signal: AbortSignal) {
  const session = getSessionSnapshot();
  if (!session || session.claims.profile !== "tenant") throw new ApiError("Cần đăng nhập gian hàng.", 401);
  const data = branchListSchema.parse(await apiClient("/api/v1/auth/branches", { signal }));
  const ids = data.branches.map(b => b.branchId);
  const owner = canSelectInventoryBranch(session.claims.role);
  if (data.tenantId !== session.claims.tenantId || data.canSwitch !== (owner && ids.length > 0) || new Set(ids).size !== ids.length || (data.currentBranchId !== null && (data.currentBranchId !== session.claims.branchId || !ids.includes(data.currentBranchId))) || (!owner && (ids.length > 1 || ids.some(id => id !== session.claims.branchId)))) throw new ApiError("Ngữ cảnh chi nhánh từ máy chủ không khớp phiên. Hãy đăng nhập lại hoặc tải lại.", 502);
  return data;
}
export async function selectBranch(branchId: string, signal: AbortSignal) {
  const session = getSessionSnapshot(); const epoch = getSessionEpoch();
  if (!session || !canSelectInventoryBranch(session.claims.role)) throw new ApiError("Nhân viên chỉ dùng chi nhánh được phân công.", 403);
  const body: components["schemas"]["Auth_SwitchBranchRequest"] = { branchId };
  const data = branchSelectionSchema.parse(await apiClient("/api/v1/auth/switch-branch", { method: "POST", body, signal }));
  if (data.currentBranch.branchId !== branchId) throw new ApiError("Chi nhánh trả về không khớp lựa chọn.", 502);
  // Token không đi qua Query mutation cache; chỉ shared session giữ chứng thực trong bộ nhớ.
  applyOwnerBranchToken(data.accessToken, { epoch, subject: session.claims.subject, tenantId: session.claims.tenantId, branchId });
}
