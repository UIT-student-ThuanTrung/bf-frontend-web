import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { endSession, startSession } from "@/shared/auth/session";
import { branchA, ingredientId, inventoryView, json, mockInventory, otherId, token } from "@/test/inventory-fixtures";
import { WaiterPush } from "./WaiterPush";

afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });

// MOCK: browser permission and opaque test endpoint. No real push or external delivery.
function browser(permission: string) {
  startSession(token({ role: "WAITER", branch_id: branchA, sub: otherId }));
  const requestPermission = vi.fn(async () => permission);
  const unsubscribe = vi.fn(async () => true);
  const subscribe = vi.fn(async () => ({ endpoint: "https://example.invalid/sub", unsubscribe }));
  vi.stubGlobal("isSecureContext", true);
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", { requestPermission });
  const register = vi.fn(async () => ({ active: true, pushManager: { subscribe } }));
  const original = window.navigator;
  vi.stubGlobal("navigator", Object.create(original, {
    serviceWorker: { value: { register } }, onLine: { value: true },
  }));
  const updates: unknown[] = [];
  mockInventory(async (url, opts) => {
    expect(url.endsWith("/kitchen/waiter-push")).toBe(true);
    if (opts?.method === "PUT") {
      updates.push(JSON.parse(String(opts.body)));
      return json(1);
    }
    return json({ enabled: true, applicationServerKey: btoa("fixture") });
  });
  inventoryView(<WaiterPush watches={[{ itemId: ingredientId, tableId: branchA }]} />);
  return { requestPermission, updates, register, unsubscribe };
}

it("only subscribes on explicit opt-in and drops the lease on session change", async () => {
  const { requestPermission, updates, unsubscribe } = browser("granted");
  const enable = await screen.findByText("Bật thông báo nền");
  expect(requestPermission).not.toHaveBeenCalled();
  fireEvent.click(enable);
  await waitFor(() => expect(updates).toHaveLength(1));
  expect(updates[0]).toEqual({ endpoint: "https://example.invalid/sub", watches: [{ itemId: ingredientId, tableId: branchA }] });
  endSession();
  await waitFor(() => expect(unsubscribe).toHaveBeenCalledOnce());
  expect(updates.at(-1)).toEqual({ endpoint: "https://example.invalid/sub", watches: [] });
});

it("keeps notifications off when permission is denied", async () => {
  const { register, updates } = browser("denied");
  fireEvent.click(await screen.findByText("Bật thông báo nền"));
  await screen.findByRole("alert");
  expect(register).not.toHaveBeenCalled();
  expect(updates).toHaveLength(0);
});
