import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { endSession, startSession, updateSessionTokens } from "@/shared/auth/session";
import { branchA, branchB, inventoryView, json, mockInventory, otherId, tenantId, token } from "@/test/inventory-fixtures";
import { StaffSessionSettings } from "./StaffSessionSettings";
import { useIdleLogout } from "./useIdleLogout";

afterEach(() => { cleanup(); endSession(); vi.useRealTimers(); vi.unstubAllGlobals(); });

function Idle({ kitchen, logout }: { kitchen: boolean; logout: () => Promise<void> }) {
  useIdleLogout(logout, kitchen);
  return null;
}

// MOCK: Auth session policy and branch-scoped PIN lock lookup.
function setup(keepKds = false, foreign = false) {
  startSession(token({ role: "MANAGER", branch_id: branchA, sub: otherId }));
  const policy = { tenantId, branchId: branchA, idleMinutes: 15, keepKds };
  const locked = { tenantId, branchId: foreign ? branchB : branchA, staffId: otherId, fullName: "Phục vụ A", username: "pv-a" };
  return mockInventory(async (url, options) => {
    if (url.endsWith("/staffs/locked")) return json([locked]);
    if (url.endsWith("/session-policy")) {
      if (options?.method === "PUT") Object.assign(policy, JSON.parse(String(options.body)));
      return json(policy);
    }
    throw new Error("unexpected request");
  });
}

it("uses the returned staff ID and persists the manager settings", async () => {
  setup();
  const unlock = vi.fn(async () => {});
  inventoryView(<StaffSessionSettings unlock={unlock} />);
  await screen.findByText("Phục vụ A · pv-a");
  fireEvent.click(screen.getByText("Mở khóa PIN"));
  await vi.waitFor(() => expect(unlock).toHaveBeenCalledWith(otherId));
  fireEvent.change(await screen.findByRole("spinbutton"), { target: { value: "10" } });
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByText("Lưu cấu hình phiên"));
  await screen.findByText("Đã lưu cấu hình phiên.");
  expect(screen.getByRole("spinbutton")).toHaveValue(10);
  expect(screen.getByRole("checkbox")).toBeChecked();
});

it("hides employees returned for another branch", async () => {
  setup(false, true);
  inventoryView(<StaffSessionSettings unlock={async () => {}} />);
  await screen.findByRole("alert");
  expect(screen.queryByText(/pv-a/)).toBeNull();
});

it.each([[false, false, 1], [true, false, 1], [true, true, 0], [false, true, 1]] as const)(
  "limits idle exemption to configured KDS (%s %s)", async (kitchen, keepKds, expected) => {
    vi.useFakeTimers();
    const fetcher = setup(keepKds);
    const logout = vi.fn(async () => {});
    inventoryView(<Idle kitchen={kitchen} logout={logout} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(fetcher).toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(600000); });
    // Rotating access tokens must not count as staff activity.
    act(() => { updateSessionTokens(token({ role: "MANAGER", branch_id: branchA, sub: otherId })); });
    await act(async () => { await vi.advanceTimersByTimeAsync(299800); });
    expect(logout).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect(logout).toHaveBeenCalledTimes(expected);
  });
