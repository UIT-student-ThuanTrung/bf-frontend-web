import { afterEach, describe, expect, it } from "vitest";
import { endSession, startSession } from "@/shared/auth/session";
import { branchA, branchB, token } from "@/test/inventory-fixtures";
import { attemptSlot, beginAttempt, clearAttempt, getAttempt } from "@/features/inventory/receipts/lib/receipt-attempts";

describe("Receipt unknown outcome chỉ explicit same-key replay", () => {
  afterEach(() => endSession());
  it("giữ snapshot bất biến và chặn đổi body/key khi chưa rõ", () => { startSession(token({ branch_id: branchA })); const slot = attemptSlot("create"); const attempt = { kind: "create" as const, key: crypto.randomUUID(), body: { paymentMode: "PAID", lines: [] } }; beginAttempt(slot, attempt); attempt.body.paymentMode = "DEBT"; expect(getAttempt(slot)?.kind).toBe("create"); expect(() => beginAttempt(slot, attempt)).toThrow(/chưa rõ/); expect(() => beginAttempt(slot, { ...attempt, key: crypto.randomUUID() })).toThrow(); clearAttempt(slot); expect(getAttempt(slot)).toBeUndefined(); });
  it("đổi branch/session xóa cả pending proof, không reuse grant của context cũ", () => { startSession(token({ branch_id: branchA })); const slot = attemptSlot("confirm", "receipt"); beginAttempt(slot, { kind: "confirm", target: "receipt", etag: '"server"', body: { confirmKey: crypto.randomUUID(), acknowledgeWarnings: true, approvalId: crypto.randomUUID() } }); startSession(token({ branch_id: branchB })); expect(getAttempt(slot)).toBeUndefined(); expect(attemptSlot("confirm", "receipt")).not.toBe(slot); });
});
