import { ApiError } from "@/shared/api/client";
import type { Opening } from "@/features/inventory/api/inventory-api";
import type { OpeningReceipt } from "@/features/inventory/api/schemas";

export interface OpeningAttempt { body: Opening; receipt?: OpeningReceipt }
// Draft nghiệp vụ không phải query cache. Giữ key/nội dung qua dialog/navigation/logout;
// mỗi actor/tenant/branch/ingredient có slot riêng, không persist chứng thực hoặc hứa offline sync.
const attempts = new Map<string, OpeningAttempt>();
export function openingSlot(actor: string, tenant: string, branch: string, ingredient: string) { return JSON.stringify([actor, tenant, branch, ingredient]); }
export const getOpeningAttempt = (slot: string) => attempts.get(slot);
export function prepareOpeningAttempt(slot: string, quantity: number, unitCost: number): OpeningAttempt {
  const previous = attempts.get(slot);
  if (previous) {
    if (previous.body.quantity !== quantity || previous.body.unitCost !== unitCost) throw new ApiError("Lần xác nhận trước chưa rõ kết quả. Chỉ thử lại cùng nội dung và mã xác nhận.", 409);
    return previous;
  }
  const attempt = { body: { confirmKey: crypto.randomUUID(), quantity, unitCost } };
  attempts.set(slot, attempt); return attempt;
}
export function confirmOpeningAttempt(slot: string, receipt: OpeningReceipt) {
  const attempt = attempts.get(slot);
  if (!attempt || attempt.body.confirmKey !== receipt.confirmKey) throw new Error("Phiếu không khớp lần xác nhận.");
  attempt.receipt = receipt;
}
