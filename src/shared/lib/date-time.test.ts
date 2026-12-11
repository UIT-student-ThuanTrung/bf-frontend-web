
import { describe, expect, it } from "vitest";
import { formatDateTime } from "@/shared/lib/date-time";
describe("canonical tenant/audit time", () => {
  it("uses Vietnamese date order and Asia/Ho_Chi_Minh across year boundary", () => { expect(formatDateTime("2027-12-31T23:59:00Z")).toBe("01/01/2028 06:59"); });
  it("missing or invalid expiry never becomes a fabricated date", () => { expect(formatDateTime()).toBe("—"); expect(formatDateTime("invalid")).toBe("—"); });
});
