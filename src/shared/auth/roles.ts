export const USER_ROLES = ["OWNER", "MANAGER", "CASHIER", "WAITER", "KITCHEN", "STOREKEEPER", "SUPER_ADMIN"] as const;

export type UserRole = (typeof USER_ROLES)[number];

/** Các khu vực giao diện web. App Kho (STOREKEEPER) là ứng dụng mobile riêng, không nằm trong danh sách này. */
export type AppArea = "admin" | "pos" | "kds" | "platform";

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
    case "WAITER":
      return "/pos/tables";
    case "KITCHEN":
      return "/kds/kitchen";
    case "STOREKEEPER":
      return "/";
  }
}
