import { beforeEach, describe, expect, it } from "vitest";
import {
  endSession,
  getAccessToken,
  getRefreshToken,
  getSessionSnapshot,
  isSessionActive,
  startSession,
  updateSessionTokens,
} from "@/shared/auth/session";

function encodeSegment(value: unknown): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function makeToken(expSeconds: number): string {
  return `${encodeSegment({ alg: "RS256" })}.${encodeSegment({
    sub: "u",
    role: "OWNER",
    tenant_id: "t",
    exp: expSeconds,
  })}.sig`;
}

const token = makeToken(4102444800);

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

  it("giữ phiên hoạt động khi access token hết hạn nhưng refresh token còn hạn và xoay vòng token giữ nguyên profile", () => {
    const startMs = 1_700_000_000_000;
    const shortToken = makeToken(Math.floor((startMs + 60_000) / 1000));
    const refreshedToken = makeToken(Math.floor((startMs + 960_000) / 1000));
    const refreshExp = new Date(startMs + 8 * 3600 * 1000).toISOString();

    startSession(shortToken, startMs, { fullName: "Chủ quán" }, { refreshToken: "r1", refreshExpiresAt: refreshExp });

    const afterAccessExpiry = startMs + 120_000;
    expect(getAccessToken(afterAccessExpiry)).toBeNull();
    expect(getRefreshToken(afterAccessExpiry)).toBe("r1");
    expect(isSessionActive(getSessionSnapshot(), afterAccessExpiry)).toBe(true);

    const updated = updateSessionTokens(refreshedToken, { refreshToken: "r2", refreshExpiresAt: refreshExp }, afterAccessExpiry);
    expect(updated.profile?.fullName).toBe("Chủ quán");
    expect(updated.refreshToken).toBe("r2");
    expect(getAccessToken(afterAccessExpiry)).toBe(refreshedToken);
  });
});
