import { apiClient, ApiError } from "@/shared/api/client";
import type { components } from "@/shared/api/generated/schema";
import { getSessionSnapshot, getSessionEpoch, applyOwnerBranchToken } from "@/shared/auth/session";
import { canSelectInventoryBranch } from "@/shared/auth/roles";
import { branchListSchema, branchSchema, branchSelectionSchema } from "@/features/inventory/api/schemas";

// Nguồn: Auth/Gateway snapshots tại canonical Docs/main8c11553. Không gửi tenant/branch headers.
export async function branches(signal: AbortSignal) {
  const session = getSessionSnapshot();
  if (!session || session.claims.profile !== "tenant") throw new ApiError("Cần đăng nhập gian hàng.", 401);
  const epoch = getSessionEpoch();
  const read = () => apiClient("/api/v1/auth/branches", { signal });
  const result = await read().catch(async (error: unknown) => {
    // Only the initial, read-only branch lookup can recover from this Gateway admission failure.
    if (!(error instanceof ApiError) || error.status !== 503 || error.message !== "Access authority unavailable" ||
        error.retryAfter != null || signal.aborted || getSessionEpoch() !== epoch) throw error;
    await new Promise(resolve => setTimeout(resolve, 250));
    if (signal.aborted || getSessionEpoch() !== epoch || getSessionSnapshot()?.accessToken !== session.accessToken) throw error;
    return read();
  });
  const data = branchListSchema.parse(result);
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


export interface CreateBranchInput {
  branchCode?: string;
  name: string;
  address?: string;
  phone?: string;
}

export async function createBranch(body: CreateBranchInput, signal: AbortSignal) {
  const session = getSessionSnapshot();
  if (!session || session.claims.profile !== "tenant" || session.claims.role !== "OWNER") {
    throw new ApiError("Chỉ chủ gian hàng được tạo chi nhánh.", 403);
  }
  if (!body.name.trim()) throw new ApiError("Vui lòng nhập tên chi nhánh.", 400);
  const trimmedCode = body.branchCode?.trim();
  const payload = {
    ...(trimmedCode ? { branchCode: trimmedCode } : {}),
    name: body.name.trim(),
    ...(body.address?.trim() ? { address: body.address.trim() } : {}),
    ...(body.phone?.trim() ? { phone: body.phone.trim() } : {}),
  };
  const data = await apiClient("/api/v1/auth/branches", { method: "POST", body: payload, signal });
  return branchSchema.parse(data);
}
