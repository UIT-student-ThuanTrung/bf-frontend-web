export type UserRole = "OWNER" | "CASHIER" | "KITCHEN" | "STOREKEEPER";

export interface TenantInfo {
  id: string;
  name: string;
  code: string;
  status: "ACTIVE" | "INACTIVE" | "SUSPENDED";
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  tenantId: string;
  branchId?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken?: string;
  expiresIn?: number;
}

export interface JwtPayload {
  sub: string;
  email?: string;
  role: UserRole;
  tenantId: string;
  branchId?: string;
  exp: number;
  iat?: number;
}

