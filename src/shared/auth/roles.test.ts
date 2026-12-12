import { describe, expect, it } from "vitest";
import { canAccessArea, defaultRouteForRole } from "@/shared/auth/roles";

describe("canAccessArea", () => {
  it("chỉ cho OWNER và MANAGER vào Web Admin", () => {
    expect(canAccessArea("OWNER", "admin")).toBe(true);
    expect(canAccessArea("MANAGER", "admin")).toBe(true);
    expect(canAccessArea("CASHIER", "admin")).toBe(false);
  });

  it("cho KITCHEN vào KDS nhưng không vào POS", () => {
    expect(canAccessArea("KITCHEN", "kds")).toBe(true);
    expect(canAccessArea("KITCHEN", "pos")).toBe(false);
  });
});

describe("defaultRouteForRole", () => {
  it("trả về route nằm trong khu vực của vai trò đó", () => {
    expect(defaultRouteForRole("OWNER")).toBe("/admin/dashboard");
    expect(defaultRouteForRole("CASHIER")).toBe("/pos/tables");
    expect(defaultRouteForRole("KITCHEN")).toBe("/kds/kitchen");
  });

  it("STOREKEEPER không được trỏ tới khu vực admin (tránh vòng lặp chuyển hướng)", () => {
    expect(defaultRouteForRole("STOREKEEPER")).toBe("/warehouse");
  });
});

it("SUPER_ADMIN vào Portal và không đi vào tenant workspace", () => {
  expect(canAccessArea("SUPER_ADMIN", "platform")).toBe(true);
  expect(canAccessArea("SUPER_ADMIN", "admin")).toBe(false);
  expect(canAccessArea("OWNER", "platform")).toBe(false);
  expect(defaultRouteForRole("SUPER_ADMIN")).toBe("/platform/tenants");
});
