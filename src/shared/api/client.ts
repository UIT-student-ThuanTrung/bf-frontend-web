import { z } from "zod";
import { env } from "@/shared/config/env";
import { getSessionSnapshot, getSessionEpoch, getSessionSignal } from "@/shared/auth/session";
export interface RequestOptions extends Omit<RequestInit, "body"> { body?: unknown; params?: Record<string, string | number | boolean | undefined>; skipAuth?: boolean; tenantId?: string; noRefresh?: boolean }
export class ApiError extends Error {
  readonly status: number; readonly code?: string; readonly fieldErrors?: Record<string, string[]>; readonly retryAfter?: string;
  constructor(message: string, status: number, code?: string, fieldErrors?: Record<string, string[]>, retryAfter?: string) { super(message); this.name = "ApiError"; this.status = status; this.code = code; this.fieldErrors = fieldErrors; this.retryAfter = retryAfter; }
}
let unauthorized: (() => void) | null = null; let prepare: (() => Promise<void>) | null = null;
export function setUnauthorizedHandler(handler: (() => void) | null) { unauthorized = handler; }
export function setBeforeAuth(handler: (() => Promise<void>) | null) { prepare = handler; }
const errorSchema = z.object({ message: z.string().optional(), errorCode: z.string().optional(), errors: z.record(z.string(), z.union([z.string(), z.array(z.string())])).optional() });
export async function apiClient(endpoint: string, options: RequestOptions = {}): Promise<unknown> {
  const { body, params, skipAuth, tenantId, noRefresh, headers, signal, ...init } = options;
  if (!endpoint.startsWith("/api/")) throw new Error("Đường dẫn API không hợp lệ.");
  if (tenantId && !skipAuth) throw new Error("Không truyền tenant header vào request đã xác thực.");
  if (!skipAuth && !noRefresh) await prepare?.();
  const session = getSessionSnapshot(); const token = skipAuth ? null : session?.accessToken; const generation = getSessionEpoch();
  if (!skipAuth && !token) throw new ApiError("Phiên đã kết thúc. Vui lòng đăng nhập lại.", 401);
  const h = new Headers(headers); h.set("Accept", "application/json"); if (body !== undefined) h.set("Content-Type", "application/json");
  if (token) h.set("Authorization", `Bearer ${token}`); if (tenantId) h.set("X-Tenant-Id", tenantId);
  const search = new URLSearchParams(); Object.entries(params ?? {}).forEach(([k, v]) => { if (v !== undefined) search.set(k, String(v)); });
  const signals = [signal, token ? getSessionSignal() : null].filter((s): s is AbortSignal => !!s);
  const response = await fetch(`${env.VITE_API_GATEWAY_URL}${endpoint}${search.size ? `?${search}` : ""}`, { ...init, headers: h, signal: signals.length ? AbortSignal.any(signals) : undefined, body: body === undefined ? undefined : JSON.stringify(body) });
  if (signal?.aborted) throw new DOMException("Đã hủy yêu cầu", "AbortError");
  if (token && generation !== getSessionEpoch()) throw new DOMException("Phiên đã thay đổi", "AbortError");
  if (!response.ok) {
    let raw: unknown; try { raw = await response.json(); } catch { /* Lỗi không JSON dùng thông báo chung. */ }
    const parsed = errorSchema.safeParse(raw); const data = parsed.success ? parsed.data : undefined;
    const fields = data?.errors ? Object.fromEntries(Object.entries(data.errors).map(([k, v]) => [k, typeof v === "string" ? [v] : v])) : undefined;
    if (response.status === 401 && token && token === getSessionSnapshot()?.accessToken) unauthorized?.();
    throw new ApiError(data?.message ?? `Yêu cầu thất bại (HTTP ${response.status}).`, response.status, data?.errorCode, fields, response.headers.get("Retry-After") ?? undefined);
  }
  if (response.status === 204) return undefined;
  const value: unknown = await response.json();
  if (signal?.aborted) throw new DOMException("Đã hủy yêu cầu", "AbortError");
  if (token && generation !== getSessionEpoch()) throw new DOMException("Phiên đã thay đổi", "AbortError");
  if (typeof value === "object" && value !== null && "success" in value && value.success === false) throw new ApiError("Máy chủ không xác nhận thao tác thành công.", response.status);
  return typeof value === "object" && value !== null && "data" in value ? value.data : value;
}
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message + (error.retryAfter ? ` Thử lại sau ${error.retryAfter} giây.` : "");
  return "Không thể hoàn tất yêu cầu. Kiểm tra kết nối và thử lại khi an toàn.";
}
