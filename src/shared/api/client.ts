import { env } from "@/shared/config/env";
import {
  beginSessionBootstrap,
  finishSessionBootstrap,
  getAccessToken,
  getRefreshToken,
  getSessionSnapshot,
  isAccessTokenExpiringSoon,
  updateSessionTokens,
} from "@/shared/auth/session";
import { getActiveBranchId } from "@/shared/auth/branch-context";
import type { ApiErrorResponse } from "@/shared/api/types";

export interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined>;
  /** Không gắn Bearer token. Dùng cho các endpoint đăng nhập và xác định gian hàng. */
  skipAuth?: boolean;
  /**
   * Header X-Tenant-Id CHỈ dùng cho endpoint công khai trước khi có token (ví dụ đăng nhập PIN nhân viên).
   * Request đã xác thực lấy tenant từ JWT, không gửi header này.
   */
  tenantId?: string;
  /** Header X-Branch-Id để chọn chi nhánh đang thao tác (Multi-branch). */
  branchId?: string;
  /** Header Idempotency-Key chống trùng lặp thao tác (VietQR, Refund, Payment). */
  idempotencyKey?: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly fieldErrors?: Record<string, string[]>;

  constructor(message: string, status: number, code?: string, fieldErrors?: Record<string, string[]>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler | null = null;
let inflightRefresh: Promise<string | null> | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorized = handler;
}

interface RefreshPayload {
  accessToken?: string;
  refreshToken?: string | null;
  refreshExpiresAt?: string | null;
  fullName?: string;
  username?: string;
  status?: string;
}

async function performTokenRefresh(allowCookieOnly: boolean): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken && !allowCookieOnly) return null;

  try {
    const response = await fetch(buildUrl("/api/v1/auth/refresh"), {
      method: "POST",
      credentials: "include",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(refreshToken ? { refreshToken } : {}),
    });
    if (!response.ok) return null;
    const raw: unknown = await response.json();
    const payload = (isEnvelope(raw) ? raw.data : raw) as RefreshPayload | null;
    if (!payload?.accessToken) return null;

    const updated = updateSessionTokens(
      payload.accessToken,
      {
        refreshToken: payload.refreshToken,
        refreshExpiresAt: payload.refreshExpiresAt,
      },
      Date.now(),
      {
        fullName: payload.fullName,
        username: payload.username,
        status: payload.status,
      },
    );
    return updated.accessToken;
  } catch {
    return null;
  }
}

function refreshAccessToken(allowCookieOnly = true): Promise<string | null> {
  if (!inflightRefresh) {
    inflightRefresh = performTokenRefresh(allowCookieOnly).finally(() => {
      inflightRefresh = null;
    });
  }
  return inflightRefresh;
}

/**
 * Khôi phục phiên đăng nhập từ HttpOnly Refresh Cookie khi người dùng tải lại trang (F5).
 */
export async function bootstrapSession(): Promise<boolean> {
  if (getSessionSnapshot() !== null) return true;
  beginSessionBootstrap();
  try {
    const accessToken = await refreshAccessToken(true);
    return Boolean(accessToken);
  } finally {
    finishSessionBootstrap();
  }
}

function buildUrl(endpoint: string, params?: RequestOptions["params"]): string {
  const base = endpoint.startsWith("http")
    ? endpoint
    : `${env.VITE_API_GATEWAY_URL}${endpoint.startsWith("/") ? "" : "/"}${endpoint}`;
  if (!params) return base;

  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.append(key, String(value));
  }
  const query = search.toString();
  if (!query) return base;
  return `${base}${base.includes("?") ? "&" : "?"}${query}`;
}

async function readError(response: Response): Promise<ApiError> {
  let data: Partial<ApiErrorResponse> = {};
  try {
    data = (await response.json()) as Partial<ApiErrorResponse>;
  } catch {
    // Phản hồi lỗi không phải JSON: dùng thông báo mặc định.
  }
  return new ApiError(
    data.message ?? `Yêu cầu thất bại (HTTP ${response.status})`,
    response.status,
    data.errorCode,
    data.errors,
  );
}

function isEnvelope(value: unknown): value is { data: unknown } {
  return typeof value === "object" && value !== null && "data" in value;
}

export async function apiClient<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { body, params, skipAuth, tenantId, branchId, idempotencyKey, headers, ...init } = options;

  let token = skipAuth ? null : getAccessToken();
  if (!skipAuth && (!token || isAccessTokenExpiringSoon(60_000))) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      token = refreshed;
    } else if (!token && getSessionSnapshot() !== null) {
      onUnauthorized?.();
      throw new ApiError("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.", 401);
    }
  }

  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const serializedBody =
    body !== undefined ? (isFormData ? (body as FormData) : JSON.stringify(body)) : undefined;

  const sendRequest = (bearer: string | null) => {
    const requestHeaders = new Headers(headers);
    requestHeaders.set("Accept", "application/json");
    if (body !== undefined && !isFormData) requestHeaders.set("Content-Type", "application/json");
    if (bearer) requestHeaders.set("Authorization", `Bearer ${bearer}`);
    if (tenantId) requestHeaders.set("X-Tenant-Id", tenantId);
    const resolvedBranchId = branchId ?? (bearer ? getActiveBranchId() : undefined);
    if (resolvedBranchId) requestHeaders.set("X-Branch-Id", resolvedBranchId);
    if (idempotencyKey) requestHeaders.set("Idempotency-Key", idempotencyKey);

    return fetch(buildUrl(endpoint, params), {
      ...init,
      credentials: "include",
      headers: requestHeaders,
      body: serializedBody,
    });
  };

  let response = await sendRequest(token);

  if (response.status === 401 && !skipAuth) {
    const refreshed = await refreshAccessToken();
    if (refreshed && refreshed !== token) {
      token = refreshed;
      response = await sendRequest(token);
    }
  }

  if (!response.ok) {
    const error = await readError(response);
    if (response.status === 401 && !skipAuth) onUnauthorized?.();
    throw error;
  }

  if (response.status === 204) return undefined as T;

  const json: unknown = await response.json();
  return (isEnvelope(json) ? json.data : json) as T;
}
