import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BranchManagementPage } from "@/features/admin/pages/BranchManagementPage";
import { endSession, startSession } from "@/shared/auth/session";
import { branchA, branchB, failure, json, otherId, tenantId, token } from "@/test/inventory-fixtures";
import type { UserRole } from "@/shared/auth/roles";

function renderPage(role: UserRole) {
  startSession(token({ role, branch_id: branchA }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/admin/branches"]}>
    <Routes>
      <Route path="/admin/branches" element={<BranchManagementPage />} />
      <Route path="/admin/dashboard" element={<p>Tổng quan</p>} />
    </Routes>
  </MemoryRouter></QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  endSession();
  vi.unstubAllGlobals();
});

describe("Owner branch management", () => {
  it("creates a branch and reloads the current tenant's list without switching the session", async () => {
    const main = { branchId: branchA, branchCode: "MAIN", name: "Chi nhánh chính", timezone: "Asia/Ho_Chi_Minh" };
    const created = { ...main, branchId: branchB, branchCode: "CN-02", name: "Chi nhánh số 2" };
    let added = false;
    const fetcher = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        expect(JSON.parse(String(init.body))).toEqual({ branchCode: "cn-02", name: "Chi nhánh số 2" });
        expect(new Headers(init.headers).has("X-Tenant-Id")).toBe(false);
        added = true;
        return json(created, 201);
      }
      return json({ tenantId, currentBranchId: branchA, canSwitch: true, branches: added ? [main, created] : [main] });
    });
    vi.stubGlobal("fetch", fetcher);
    renderPage("OWNER");

    expect(await screen.findByText("Chi nhánh chính")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tạo chi nhánh" }));
    fireEvent.change(screen.getByLabelText("Mã chi nhánh"), { target: { value: "cn-02" } });
    fireEvent.change(screen.getByLabelText("Tên chi nhánh"), { target: { value: "Chi nhánh số 2" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu chi nhánh" }));
    expect(await screen.findByText("Chi nhánh số 2")).toBeInTheDocument();
    expect(fetcher.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(1);
  });

  it.each([
    ["BRANCH_PLAN_LIMIT_REACHED", "Gian hàng đã đạt giới hạn chi nhánh đang hoạt động theo gói."],
    ["BRANCH_CODE_ALREADY_EXISTS", "Mã chi nhánh đã được sử dụng trong gian hàng này."],
  ])("explains conflict %s without clearing the entered branch", async (reason, message) => {
    const main = { branchId: branchA, branchCode: "MAIN", name: "Chi nhánh chính", timezone: "Asia/Ho_Chi_Minh" };
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        return new Response(JSON.stringify({ success: false, message: "Identity operation rejected", errors: { reason } }), {
          status: 409, headers: { "Content-Type": "application/json" },
        });
      }
      return json({ tenantId, currentBranchId: branchA, canSwitch: true, branches: [main] });
    }));
    renderPage("OWNER");
    await screen.findByText("Chi nhánh chính");
    fireEvent.click(screen.getByRole("button", { name: "Tạo chi nhánh" }));
    change("Mã chi nhánh", "cn-02");
    change("Tên chi nhánh", "Chi nhánh số 2");
    fireEvent.click(screen.getByRole("button", { name: "Lưu chi nhánh" }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText("Tên chi nhánh")).toHaveValue("Chi nhánh số 2");
  });

  it("does not expose branch creation to MANAGER", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    renderPage("MANAGER");
    expect(await screen.findByText("Cấu hình giữ bàn")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tạo chi nhánh" })).not.toBeInTheDocument();
    expect(fetcher).not.toHaveBeenCalled();
  });
});

// MOCK: Auth policy on the verified current branch, SCR-ADM-10.
function setupPolicy(mode: "missing" | "stale" | "foreign") {
  const main = { branchId: branchA, branchCode: "MAIN", name: "Trụ sở", timezone: "Asia/Ho_Chi_Minh" };
  const current = { tenantId, branchId: mode === "foreign" ? branchB : branchA, revision: otherId,
    takeawayEnabled: true, timezone: "Asia/Ho_Chi_Minh", businessDayStart: "06:00:00",
    queueStart: 10, queueLimit: 999, validFrom: "2026-01-01T00:00:00Z", validUntil: "2099-01-01T00:00:00Z",
    contactPolicyPublished: true, contactRetentionDays: 3 };
  const writes: unknown[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith("/auth/branches")) return json({ tenantId, currentBranchId: branchA, canSwitch: true, branches: [main] });
    if (!url.endsWith("/auth/branches/current/takeaway-policy")) return failure("Sai đường dẫn", 400);
    if (init?.method === "PUT") {
      const data = JSON.parse(String(init.body));
      writes.push(data);
      return mode === "stale" ? failure("Phiên bản cũ", 409) : json({ ...current, ...data });
    }
    return mode === "missing" ? failure("Chưa cấu hình", 404) : json(current);
  }));
  renderPage("OWNER");
  return writes;
}
function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
it("keeps reservation settings and the takeaway dialog distinct for the same branch", async () => {
  const consoleError = vi.spyOn(console, "error");
  try {
    setupPolicy("missing");
    fireEvent.click(await screen.findByText(/Cấu hình mang đi/));
    expect(await screen.findByLabelText("Bán mang đi")).toBeInTheDocument();
    expect(screen.getByText("Cấu hình giữ bàn")).toBeInTheDocument();
    expect(consoleError.mock.calls.some(([message]) =>
      typeof message === "string" && message.includes("same key"),
    )).toBe(false);
  } finally {
    consoleError.mockRestore();
  }
});
it("requires explicit owner settings and valid contact retention on the current branch", async () => {
  const writes = setupPolicy("missing");
  fireEvent.click(await screen.findByText(/Cấu hình mang đi/));
  expect(await screen.findByLabelText("Bán mang đi")).toHaveValue("");
  expect(screen.getByLabelText("Công bố lưu liên hệ")).toHaveValue("");
  change("Bán mang đi", "yes"); change("Múi giờ", "Asia/Ho_Chi_Minh");
  change("Giờ bắt đầu ngày", "06:00"); change("Số đầu", "10"); change("Số cuối", "999");
  change("Hiệu lực từ", "2026-01-01T00:00:00Z"); change("Hiệu lực đến", "2099-01-01T00:00:00Z");
  change("Công bố lưu liên hệ", "yes"); change("Số ngày lưu liên hệ", "8");
  expect(screen.getByLabelText("Số ngày lưu liên hệ")).toBeInvalid();
  change("Số ngày lưu liên hệ", "3"); fireEvent.click(screen.getByText("Lưu cấu hình"));
  await screen.findByText(/Đã lưu cấu hình mang đi/);
  expect(writes).toEqual([{ branchId: branchA, takeawayEnabled: true, timezone: "Asia/Ho_Chi_Minh",
    businessDayStart: "06:00:00", queueStart: 10, queueLimit: 999,
    validFrom: "2026-01-01T00:00:00Z", validUntil: "2099-01-01T00:00:00Z",
    contactPolicyPublished: true, contactRetentionDays: 3 }]);
});
it("does not overwrite a newer policy and omits retention when unpublished", async () => {
  const writes = setupPolicy("stale");
  fireEvent.click(await screen.findByText(/Cấu hình mang đi/));
  await screen.findByLabelText("Số ngày lưu liên hệ");
  change("Công bố lưu liên hệ", "no"); fireEvent.click(screen.getByText("Lưu cấu hình"));
  await screen.findByText(/Cấu hình đã thay đổi/);
  expect(screen.getByText("Lưu cấu hình")).toBeDisabled();
  expect(writes[0]).toMatchObject({ branchId: branchA, previousRevision: otherId, contactPolicyPublished: false });
  expect(writes[0]).not.toHaveProperty("contactRetentionDays");
});
it("never edits a different branch response", async () => {
  const writes = setupPolicy("foreign");
  fireEvent.click(await screen.findByText(/Cấu hình mang đi/));
  await screen.findByText(/Cấu hình không khớp/);
  expect(screen.queryByText("Lưu cấu hình")).toBeNull();
  expect(writes).toHaveLength(0);
});
