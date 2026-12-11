import { describe, expect, it } from "vitest";
import { decodeJwtClaims, InvalidTokenError } from "@/shared/auth/jwt";

function encodeSegment(value: unknown): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function makeToken(payload: Record<string, unknown>): string {
  return `${encodeSegment({ alg: "RS256", typ: "JWT" })}.${encodeSegment(payload)}.signature`;
}

describe("decodeJwtClaims", () => {
  it("đọc claim theo tên snake_case mà backend phát hành", () => {
    const token = makeToken({ sub: "user-1", role: "CASHIER", tenant_id: "tenant-1", branch_id: "branch-1", exp: 4102444800 });

    const claims = decodeJwtClaims(token);

    expect(claims).toEqual({
      profile: "tenant",
      subject: "user-1",
      role: "CASHIER",
      tenantId: "tenant-1",
      branchId: "branch-1",
      expiresAt: 4102444800 * 1000,
    });
  });

  it("chấp nhận tên camelCase để tương thích", () => {
    const token = makeToken({ sub: "user-2", role: "OWNER", tenantId: "tenant-2", exp: 4102444800 });

    expect(decodeJwtClaims(token).tenantId).toBe("tenant-2");
  });

  it("từ chối vai trò không thuộc danh sách", () => {
    const token = makeToken({ sub: "u", role: "SUPER_ADMIN", tenant_id: "t", exp: 4102444800 });

    expect(() => decodeJwtClaims(token)).toThrow(InvalidTokenError);
  });

  it("từ chối token không đúng định dạng", () => {
    expect(() => decodeJwtClaims("abc")).toThrow(InvalidTokenError);
  });
});
