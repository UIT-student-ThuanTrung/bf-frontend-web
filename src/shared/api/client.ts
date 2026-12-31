import { z } from "zod";
import { env } from "@/shared/config/env";
import {
  beginSessionBootstrap, finishSessionBootstrap, getSessionSnapshot, getSessionEpoch, getSessionSignal,
  isBootstrapBlocked, refreshSessionWith, RefreshUnavailableError, updateSessionTokens, type RefreshResult,
} from "@/shared/auth/session";

export interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined>;
  skipAuth?: boolean;
  tenantId?: string;
  branchId?: string;
  idempotencyKey?: string;
  noRefresh?: boolean;
  responseMode?: "json" | "metadata" | "blob";
}
export interface ApiResult<T> { data: T; headers: Headers; status: number }
export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly fieldErrors?: Record<string, string[]>;
  readonly retryAfter?: string;
  readonly requestId?: string;
  constructor(message: string, status: number, code?: string, fieldErrors?: Record<string, string[]>, retryAfter?: string, requestId?: string, readonly authorityUnavailable = false, readonly shiftBlockers?: unknown) {
    super(message); this.name = "ApiError"; this.status = status; this.code = code;
    this.fieldErrors = fieldErrors; this.retryAfter = retryAfter; this.requestId = requestId;
  }
}
let unauthorized: (() => void) | null = null;
let prepare: (() => Promise<void>) | null = null;
export function setUnauthorizedHandler(handler: (() => void) | null) { unauthorized = handler; }
export function setBeforeAuth(handler: (() => Promise<void>) | null) { prepare = handler; }
const refreshSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().nullish(),
  refreshExpiresAt: z.string().nullish(),
  fullName: z.string().nullish(),
  username: z.string().nullish(),
  status: z.string().nullish(),
});

function gatewayUrl(path: string) {
  return new URL(`${env.VITE_API_GATEWAY_URL}${path}`, window.location.origin).toString();
}

// A delegated read cannot share cookies, refresh, retry or invalidate the portal login.
export async function readSupportTenant(id: string, credential: string, signal: AbortSignal): Promise<unknown> {
  const tenantId = z.string().uuid().parse(id);
  const response = await fetch(gatewayUrl(`/api/v1/platform/tenants/${tenantId}`), {
    method: "GET", credentials: "omit", cache: "no-store", redirect: "error",
    signal: AbortSignal.any([signal, getSessionSignal()]),
    headers: { Accept: "application/json", Authorization: `Bearer ${credential}` },
  });
  if (!response.ok) throw new ApiError("Không thể đọc thông tin hỗ trợ.", response.status);
  return z.object({ success: z.literal(true), data: z.unknown() }).parse(await response.json()).data;
}

async function requestRefresh(token: string | null): Promise<RefreshResult> {
  const response = await fetch(gatewayUrl("/api/v1/auth/refresh"), {
    method: "POST", credentials: "include", signal: getSessionSignal(),
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(token ? { refreshToken: token } : {}),
  }).catch((cause: unknown) => {
    if (cause instanceof DOMException && cause.name === "AbortError") throw cause;
    throw new RefreshUnavailableError("Tạm thời không kết nối được để làm mới phiên.", { cause });
  });
  if (response.status >= 500 || response.status === 429) {
    throw new RefreshUnavailableError("Máy chủ tạm thời chưa thể làm mới phiên.");
  }
  if (!response.ok) throw new ApiError("Không thể khôi phục phiên đăng nhập.", response.status);
  const value: unknown = await response.json();
  const payload = refreshSchema.parse(value && typeof value === "object" && "data" in value ? value.data : value);
  return { ...payload, profile: {
    fullName: payload.fullName ?? undefined, username: payload.username ?? undefined, status: payload.status ?? undefined,
  } };
}

export function ensureSessionFresh(force = false) {
  return refreshSessionWith(requestRefresh, force);
}

let bootstrap: Promise<void> | null = null;

export function bootstrapSession(): Promise<void> {
  if (getSessionSnapshot() || isBootstrapBlocked()) return Promise.resolve();
  if (bootstrap) return bootstrap;
  beginSessionBootstrap();
  const generation = getSessionEpoch();
  bootstrap = requestRefresh(null).then(result => {
    if (generation === getSessionEpoch() && !getSessionSnapshot()) {
      updateSessionTokens(result.accessToken, result, Date.now(), result.profile);
    }
  }).catch(() => undefined).finally(() => {
    bootstrap = null;
    finishSessionBootstrap();
  });
  return bootstrap;
}

const errorSchema = z.object({
  data: z.unknown().optional(),
  message: z.string().optional(), errorCode: z.string().optional(), requestId: z.string().optional(),
  errors: z.record(z.string(), z.union([z.string(), z.array(z.string())])).optional(),
});
export function apiClient(endpoint: string, options: RequestOptions & { responseMode: "blob" }): Promise<ApiResult<Blob>>;
export function apiClient(endpoint: string, options: RequestOptions & { responseMode: "metadata" }): Promise<ApiResult<unknown>>;
export function apiClient<T = unknown>(endpoint: string, options?: RequestOptions): Promise<T>;
export async function apiClient(endpoint: string, options: RequestOptions = {}): Promise<unknown> {
  const { body, params, skipAuth, tenantId, branchId, idempotencyKey, noRefresh, responseMode, headers, signal, ...init } = options;
  if (!endpoint.startsWith("/api/")) throw new Error("Đường dẫn API không hợp lệ.");
  if (tenantId && !skipAuth) throw new Error("Không truyền tenant header vào request đã xác thực.");
  if (!skipAuth && !noRefresh) {
    try {
      await prepare?.();
    } catch (error) {
      const active = getSessionSnapshot();
      if (!(error instanceof RefreshUnavailableError) || !active || active.claims.expiresAt <= Date.now()) throw error;
    }
  }
  const session = getSessionSnapshot();
  const token = skipAuth || (session && session.claims.expiresAt <= Date.now()) ? null : session?.accessToken;
  const generation = getSessionEpoch();
  if (!skipAuth && !token) {
    if (!noRefresh && session) unauthorized?.();
    throw new ApiError("Phiên đã kết thúc. Vui lòng đăng nhập lại.", 401);
  }
  const h = new Headers(headers);
  if (!h.has("Accept")) h.set("Accept", responseMode === "blob" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/json");
  const multipart = body instanceof FormData;
  if (multipart) h.delete("Content-Type");
  else if (body !== undefined) h.set("Content-Type", "application/json");
  h.delete("Authorization");
  h.delete("X-Tenant-Id");
  h.delete("X-Branch-Id");
  if (token) h.set("Authorization", `Bearer ${token}`);
  if (skipAuth && tenantId) h.set("X-Tenant-Id", tenantId);
  if (skipAuth && branchId) h.set("X-Branch-Id", branchId);
  if (idempotencyKey) h.set("Idempotency-Key", idempotencyKey);
  const search = new URLSearchParams();
  Object.entries(params ?? {}).forEach(([k, v]) => { if (v !== undefined) search.set(k, String(v)); });
  const signals = [signal, token ? getSessionSignal() : null].filter((s): s is AbortSignal => !!s);
  function assertContext() {
    if (signal?.aborted) throw new DOMException("Đã hủy yêu cầu", "AbortError");
    if (token && generation !== getSessionEpoch()) throw new DOMException("Phiên đã thay đổi", "AbortError");
  }
  const response = await fetch(gatewayUrl(`${endpoint}${search.size ? `?${search}` : ""}`), {
    ...init, credentials: "include", headers: h, signal: signals.length ? AbortSignal.any(signals) : undefined,
    body: body === undefined ? undefined : multipart ? body : JSON.stringify(body),
  });
  assertContext();
  if (!response.ok) {
    let raw: unknown;
    try { raw = await response.json(); } catch { /* Lỗi không JSON dùng thông báo chung. */ }
    assertContext();
    const parsed = errorSchema.safeParse(raw);
    const data = parsed.success ? parsed.data : undefined;
    const fields = data?.errors ? Object.fromEntries(Object.entries(data.errors).map(([k, v]) => [k, typeof v === "string" ? [v] : v])) : undefined;
    if (response.status === 401 && !noRefresh && token && token === getSessionSnapshot()?.accessToken) unauthorized?.();
    throw new ApiError(displayMessage(data?.message, response.status, init.method), response.status, data?.errorCode ?? fields?.code?.[0] ?? fields?.reason?.[0] ?? data?.message?.trim().match(/^[A-Z][A-Z0-9_]+$/)?.[0], fields, response.headers.get("Retry-After") ?? undefined, data?.requestId ?? response.headers.get("X-Request-Id") ?? undefined, response.status === 503 && data?.message?.trim() === "Access authority unavailable",
      endpoint === "/api/v1/cashbook/counter/closing" && response.status === 409 ? data?.data : undefined);
  }
  if (responseMode === "blob") {
    const blob = await response.blob();
    assertContext();
    return { data: blob, headers: response.headers, status: response.status };
  }
  const value: unknown = response.status === 204 ? undefined : await response.json();
  assertContext();
  if (typeof value === "object" && value !== null && "success" in value && value.success === false) throw new ApiError("Máy chủ không xác nhận thao tác thành công.", response.status);
  const data = typeof value === "object" && value !== null && "data" in value ? value.data : value;
  return responseMode === "metadata" ? { data, headers: response.headers, status: response.status } : data;
}
function displayMessage(raw: string | undefined, status: number, method = "GET") {
  const text = raw?.trim();
  if (text === "RESERVATION_NOT_ACTIVE") return "Lượt đặt bàn không còn hiệu lực. Hãy tải lại danh sách.";
  if (text && text.length <= 300 && /[À-ÿĂăĐđĨĩŨũƠơƯưẠ-ỹ]/u.test(text) &&
    !/(?:exception|stacktrace|jdbc|sqlstate|traceback|[<>]|\bHTTP\b|\b[A-Z]+_[A-Z_]+\b|\n)/i.test(text)) return text;
  if (status >= 500 || status === 408) {
    return ["GET", "HEAD"].includes(method.toUpperCase())
      ? "Chưa tải được dữ liệu. Hãy đợi một lúc rồi tải lại."
      : requestGuidance(503);
  }
  if (!text || text.length > 300 || /(?:exception|stacktrace|jdbc|sqlstate|traceback|<html|\bHTTP\b|\b[A-Z]+_[A-Z_]+\b|^Bad Request$|^Forbidden$|^Unauthorized$|^Not Found$|^Conflict$|^Access denied$)/i.test(text)) {
    return requestGuidance(status);
  }
  return text;
}

function requestGuidance(status: number) {
  if (status === 401) return "Phiên đăng nhập không còn hiệu lực. Hãy đăng nhập lại.";
  if (status === 403) return "Bạn chưa có quyền thực hiện thao tác này. Kiểm tra tài khoản và chi nhánh.";
  if (status === 404) return "Không tìm thấy dữ liệu. Hãy tải lại danh sách.";
  if (status === 409 || status === 412) return "Dữ liệu đã thay đổi. Hãy tải lại và kiểm tra trước khi tiếp tục.";
  if (status === 429) return "Có quá nhiều yêu cầu. Hãy đợi một lúc rồi thử lại.";
  if (status >= 500) return "Tạm thời chưa nhận được kết quả. Kiểm tra trạng thái giao dịch trước khi gửi lại.";
  return "Không thể hoàn tất yêu cầu. Hãy kiểm tra thông tin đã nhập.";
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message + (error.status === 429 && error.retryAfter && /^\d+$/.test(error.retryAfter) ? ` Thử lại sau ${error.retryAfter} giây.` : "") + (error.requestId ? ` Mã hỗ trợ: ${error.requestId}.` : "");
  return "Không thể hoàn tất yêu cầu. Kiểm tra kết nối và trạng thái giao dịch trước khi gửi lại.";
}
