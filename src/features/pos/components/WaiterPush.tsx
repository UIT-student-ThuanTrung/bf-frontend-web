import { MessageBox } from "@/shared/ui/MessageBox";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import type { components } from "@/shared/api/generated/schema";
import { apiClient } from "@/shared/api/client";
import { getSessionEpoch, registerSessionCleanup } from "@/shared/auth/session";

const path = "/api/v1/kitchen/waiter-push";
const configuration = z.object({
  enabled: z.boolean(), applicationServerKey: z.string(),
}) satisfies z.ZodType<components["schemas"]["Kitchen_PushConfiguration"]>;
type Watch = components["schemas"]["Kitchen_Watch"];

async function sync(subscription: PushSubscription, watches: Watch[], signal?: AbortSignal) {
  return z.number().int().nonnegative().parse(await apiClient(path, {
    method: "PUT", noRefresh: true, keepalive: !watches.length, signal,
    body: { endpoint: subscription.endpoint, watches } satisfies components["schemas"]["Kitchen_Subscription"],
  }));
}

async function revoke(subscription: PushSubscription) {
  await Promise.allSettled([sync(subscription, []), subscription.unsubscribe()]);
}

async function waitForActivation(registration: ServiceWorkerRegistration) {
  // A client created on /device/login can reach /pos with client-side routing.
  // Wait for this registration, independently of the client's original scope.
  const pendingWorker = registration.active ?? registration.installing ?? registration.waiting;
  if (!pendingWorker) throw new Error("Service worker was not registered");
  const worker = pendingWorker;
  if (worker.state === "activated") return;

  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => finish(new Error("Service worker did not activate")), 10000);
    function finish(error?: Error) {
      window.clearTimeout(timer);
      worker.removeEventListener("statechange", check);
      if (error) reject(error);
      else resolve();
    }
    function check() {
      if (worker.state === "activated") finish();
      else if (worker.state === "redundant") finish(new Error("Service worker is redundant"));
    }
    worker.addEventListener("statechange", check);
    check();
  });
}

export function WaiterPush({ watches }: { watches: Watch[] }) {
  const epoch = getSessionEpoch();
  const config = useQuery({
    queryKey: ["waiter-push", epoch], retry: false, gcTime: 0,
    enabled: window.isSecureContext === true && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window,
    queryFn: async ({ signal }) => configuration.parse(await apiClient(path, { signal })),
  });
  const [subscription, setSubscription] = useState<PushSubscription>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const current = useRef<PushSubscription | undefined>(undefined);
  const alive = useRef(false);
  const serialized = JSON.stringify(watches);
  useEffect(() => {
    alive.current = true;
    function stop() {
      alive.current = false;
      if (current.current) void revoke(current.current);
      current.current = undefined;
    }
    const unregister = registerSessionCleanup(stop);
    return () => { unregister(); stop(); };
  }, []);
  useEffect(() => {
    if (!subscription) return;
    const controller = new AbortController();
    const lines = z.array(z.object({ itemId: z.string().uuid(), tableId: z.string().uuid() })).parse(JSON.parse(serialized));
    const renew = async () => {
      try {
        const accepted = await sync(subscription, lines, controller.signal);
        if (!controller.signal.aborted) setError(accepted !== lines.length);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    };
    void renew();
    const timer = setInterval(() => void renew(), 45000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [serialized, subscription]);
  if (!config.data?.enabled && !subscription) return null;

  async function toggle() {
    if (busy || !alive.current) return;
    setBusy(true);
    setError(false);
    try {
      if (subscription) {
        current.current = undefined;
        setSubscription(undefined);
        await revoke(subscription);
        return;
      }
      if (!config.data?.enabled) return;
      if (await Notification.requestPermission() !== "granted" || !alive.current) {
        setError(true);
        return;
      }
      const registration = await navigator.serviceWorker.register("/waiter-push.js", { scope: "/pos/" });
      await waitForActivation(registration);
      if (!alive.current || epoch !== getSessionEpoch()) return;
      const key = config.data.applicationServerKey.replaceAll("-", "+").replaceAll("_", "/");
      const next = await registration.pushManager.subscribe({
        userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(key), c => c.charCodeAt(0)),
      });
      if (!alive.current || epoch !== getSessionEpoch()) {
        await next.unsubscribe();
        return;
      }
      current.current = next;
      setSubscription(next);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return <div className="shrink-0">
    <button type="button" className="min-h-12 rounded-lg border px-3" disabled={busy} onClick={() => void toggle()}>
      {subscription ? "Tắt thông báo nền" : "Bật thông báo nền"}
    </button>
    {error && <MessageBox tone="error">Chưa đồng bộ được thông báo nền. Kiểm tra món trong ứng dụng.</MessageBox>}
  </div>;
}
