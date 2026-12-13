import type { ReactNode } from "react";
import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { AppProviders } from "@/app/providers";
// MOCK: dữ liệu kiểm thử cho các endpoints canonical; không phải fixture hoặc credential môi trường thật.
export const tenantId = "11111111-1111-4111-8111-111111111111";
export const otherId = "22222222-2222-4222-8222-222222222222";
export function token(payload: Record<string, unknown> = {}) { const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_"); return `${encode({ alg: "RS256" })}.${encode({ sub: "actor", role: "OWNER", tenant_id: tenantId, access_profile: "STAFF", exp: Math.floor(Date.now() / 1000) + 900, ...payload })}.test-signature`; }
export const platformToken = () => token({ role: "SUPER_ADMIN", tenant_id: undefined, is_platform_admin: true, access_profile: "ADMIN" });
export function response(data: unknown, status = 200) { return new Response(JSON.stringify({ success: status < 400, data, message: status < 400 ? "OK" : "Không thể thực hiện yêu cầu" }), { status, headers: { "Content-Type": "application/json" } }); }
export const tenant = { id: tenantId, tenantCode: "demo-tenant", tenantName: "Gian hàng thử", status: "ACTIVE" as const, subscriptionPlan: "GROWTH" as const, ownerPhone: undefined, ownerUsername: undefined, suspensionReason: undefined, createdAt: undefined, ownerFullName: "Chủ thử", ownerEmail: "example@example.invalid", planExpiresAt: "2027-12-31T23:59:00Z" };
export const tenantSummary = { id: tenantId, tenantCode: tenant.tenantCode, tenantName: tenant.tenantName, status: "ACTIVE" };
export const ownerResult = () => ({ accessToken: token(), currentTenant: tenantSummary, availableTenants: [tenantSummary] });
export const staffResult = () => ({ accessToken: token({ role: "CASHIER" }), refreshToken: "r".repeat(43), refreshExpiresAt: new Date(Date.now() + 8 * 3600000).toISOString(), tenantId, userId: "actor", roleCode: "CASHIER", status: "ACTIVE" });
export const pageOf = (content: unknown[]) => ({ content, pageNumber: 0, pageSize: 20, totalElements: content.length, totalPages: 1, isFirst: true, isLast: true });
export function view(children: ReactNode, path = "/login") { return render(<AppProviders><MemoryRouter initialEntries={[path]}><Routes><Route path={path.split("?")[0]} element={children} /><Route path="/admin/dashboard" element={<p>Admin sẵn sàng</p>} /><Route path="/pos/shift" element={<p>Ca POS sẵn sàng</p>} /><Route path="/pos/tables" element={<p>POS sẵn sàng</p>} /><Route path="/platform/tenants" element={<p>Portal sẵn sàng</p>} /><Route path="/login" element={<p>Cần đăng nhập OWNER</p>} /><Route path="/platform/login" element={<p>Cần đăng nhập Portal</p>} /><Route path="/device/setup" element={<p>Cần thiết lập</p>} /><Route path="/device/login" element={<p>Cần nhập PIN</p>} /></Routes></MemoryRouter></AppProviders>); }
