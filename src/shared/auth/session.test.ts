import { beforeEach, describe, expect, it } from "vitest";
import { endSession, getAccessToken, startSession } from "@/shared/auth/session";

function encodeSegment(value: unknown): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const token = `${encodeSegment({ alg: "RS256" })}.${encodeSegment({
  sub: "u",
  role: "OWNER",
  tenant_id: "t",
  exp: 4102444800,
})}.sig`;

describe("session", () => {
  beforeEach(() => endSession());

  it("giữ token trong bộ nhớ và trả về khi còn hiệu lực", () => {
    startSession(token);
    expect(getAccessToken()).toBe(token);
  });

  it("xóa token khi kết thúc phiên", () => {
    startSession(token);
    endSession();
    expect(getAccessToken()).toBeNull();
  });
});
