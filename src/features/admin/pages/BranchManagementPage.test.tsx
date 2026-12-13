import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BranchManagementPage } from "@/features/admin/pages/BranchManagementPage";
import { endSession, startSession } from "@/shared/auth/session";
import { branchA, branchB, json, tenantId, token } from "@/test/inventory-fixtures";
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

  it("does not expose branch creation to MANAGER", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    renderPage("MANAGER");
    expect(await screen.findByText("Tổng quan")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tạo chi nhánh" })).not.toBeInTheDocument();
    expect(fetcher).not.toHaveBeenCalled();
  });
});
