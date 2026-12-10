import { env } from "@/shared/config/env";
import { getAccessToken } from "@/shared/auth/session";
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

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorized = handler;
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

  const requestHeaders = new Headers(headers);
  requestHeaders.set("Accept", "application/json");
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  if (body !== undefined && !isFormData) requestHeaders.set("Content-Type", "application/json");

  const token = skipAuth ? null : getAccessToken();
  if (token) requestHeaders.set("Authorization", `Bearer ${token}`);
  if (tenantId) requestHeaders.set("X-Tenant-Id", tenantId);
  const resolvedBranchId = branchId ?? (token ? getActiveBranchId() : undefined);
  if (resolvedBranchId) requestHeaders.set("X-Branch-Id", resolvedBranchId);
  if (idempotencyKey) requestHeaders.set("Idempotency-Key", idempotencyKey);

  const response = await fetch(buildUrl(endpoint, params), {
    ...init,
    headers: requestHeaders,
    body: body !== undefined ? (isFormData ? (body as FormData) : JSON.stringify(body)) : undefined,
  });

  if (!response.ok) {
    const error = await readError(response);
    if (response.status === 401 && token) onUnauthorized?.();
    throw error;
  }

  if (response.status === 204) return undefined as T;

  const json: unknown = await response.json();
  return (isEnvelope(json) ? json.data : json) as T;
}
