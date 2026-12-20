import { ApiError } from "@/shared/api/client";
import { getSessionEpoch, getSessionSnapshot, registerSessionCleanup } from "@/shared/auth/session";
import type { PaymentRequest, DraftInput, ConfirmInput, AdjustmentInput } from "@/features/inventory/receipts/api/receipt-api";

export type ReceiptAttempt =
  | { kind: "payment"; target: string; body: PaymentRequest }
  | { kind: "create"; key: string; body: DraftInput }
  | { kind: "copy"; key: string; target: string }
  | { kind: "save"; target: string; etag: string; body: DraftInput }
  | { kind: "confirm"; target: string; etag: string; body: ConfirmInput }
  | { kind: "adjust"; target: string; body: AdjustmentInput };
// Chỉ giữ trong bộ nhớ để explicit retry qua đóng/mở view cùng phiên. Không PIN,
// không offline queue; đổi actor/tenant/branch/epoch xóa cả grant trong request cũ.
const attempts = new Map<string, ReceiptAttempt>();
registerSessionCleanup(() => attempts.clear());
export function attemptSlot(kind: ReceiptAttempt["kind"], target = "new") {
  const session = getSessionSnapshot();
  return JSON.stringify([getSessionEpoch(), session?.claims.subject, session?.claims.tenantId, session?.claims.branchId, kind, target]);
}
export const getAttempt = (slot: string) => attempts.get(slot);
export function beginAttempt(slot: string, value: ReceiptAttempt): ReceiptAttempt {
  const previous = attempts.get(slot);
  if (previous) {
    if (JSON.stringify(previous) !== JSON.stringify(value)) throw new ApiError("Lần gửi trước chưa rõ kết quả. Giữ nguyên mã, nội dung và đích; kiểm tra kết quả trước khi tạo lần ghi khác.", 409);
    return previous;
  }
  const stable = structuredClone(value); attempts.set(slot, stable); return stable;
}
export function clearAttempt(slot: string) { attempts.delete(slot); }
