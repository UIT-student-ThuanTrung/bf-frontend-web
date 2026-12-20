export const USER_ROLES = ["OWNER", "MANAGER", "CASHIER", "WAITER", "KITCHEN", "STOREKEEPER", "SUPER_ADMIN"] as const;

export type UserRole = (typeof USER_ROLES)[number];

/** Các khu vực giao diện; App Kho responsive dùng chung SPA theo approved Batch3. */
export type AppArea = "admin" | "pos" | "kds" | "platform" | "warehouse";

const DEVICE_AREAS = {
  pos: { label: "POS", path: "/pos/tables" },
  kds: { label: "Bếp / Bar", path: "/kds/kitchen" },
  warehouse: { label: "Kho", path: "/warehouse" },
} as const;

export type DeviceArea = keyof typeof DEVICE_AREAS;

export function isDeviceArea(value: string | null): value is DeviceArea {
  return value === "pos" || value === "kds" || value === "warehouse";
}

export function deviceAreaLabel(area: DeviceArea) { return DEVICE_AREAS[area].label; }

export function deviceLoginPath(area?: DeviceArea) {
  return area ? `/device/login?area=${area}` : "/device/login";
}

export function deviceLanding(area: DeviceArea | undefined, role: UserRole) {
  if (!area || (area === "pos" && role === "CASHIER")) return defaultRouteForRole(role);
  return DEVICE_AREAS[area].path;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: "Quản trị nền tảng",
  OWNER: "Chủ cửa hàng",
  MANAGER: "Quản lý",
  CASHIER: "Thu ngân",
  WAITER: "Phục vụ",
  KITCHEN: "Bếp / Bar",
  STOREKEEPER: "Thủ kho",
};

const AREA_ROLES: Record<AppArea, readonly UserRole[]> = {
  warehouse: ["OWNER", "MANAGER", "STOREKEEPER"],
  platform: ["SUPER_ADMIN"],
  admin: ["OWNER", "MANAGER"],
  pos: ["OWNER", "MANAGER", "CASHIER", "WAITER"],
  kds: ["OWNER", "MANAGER", "KITCHEN"],
};

export function canAccessArea(role: UserRole, area: AppArea): boolean {
  return AREA_ROLES[area].includes(role);
}

/**
 * Trang mặc định sau khi đăng nhập. Không được trả về route yêu cầu vai trò khác,
 * vì sẽ gây vòng lặp chuyển hướng (lỗi cũ của middleware với STOREKEEPER).
 */
export function defaultRouteForRole(role: UserRole): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "/platform/tenants";
    case "OWNER":
    case "MANAGER":
      return "/admin/dashboard";
    case "CASHIER":
      return "/pos/shift";
    case "WAITER":
      return "/pos/tables";
    case "KITCHEN":
      return "/kds/kitchen";
    case "STOREKEEPER":
      return "/warehouse";
  }
}

export function canManageInventory(role: UserRole): boolean { return role === "OWNER" || role === "MANAGER"; }
export function canSelectInventoryBranch(role: UserRole): boolean { return role === "OWNER"; }
export function warehouseLoginPath(role?: UserRole): string { return role === "OWNER" ? "/login" : "/device/login"; }
