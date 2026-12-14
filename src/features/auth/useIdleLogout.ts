import { useEffect, useRef } from "react";
import { useSession } from "@/shared/auth/useSession";
import { getSessionEpoch } from "@/shared/auth/session";
import { useStaffPolicy } from "./api/session-policy";

export function useIdleLogout(logout: () => Promise<void>, kitchen: boolean) {
  const claims = useSession()?.claims;
  const policy = useStaffPolicy();
  const epoch = getSessionEpoch();
  const last = useRef({ epoch, at: Date.now() });
  const minutes = policy.data?.idleMinutes ?? 15;
  const exempt = kitchen && !policy.isError && policy.data?.keepKds === true;

  useEffect(() => {
    if (!claims || exempt) return;
    if (last.current.epoch !== epoch) last.current = { epoch, at: Date.now() };
    let closed = false;
    let timer: ReturnType<typeof setTimeout>;
    const check = (event?: Event) => {
      if (closed || epoch !== getSessionEpoch()) return;
      clearTimeout(timer);
      const now = Date.now();
      if (now - last.current.at >= minutes * 60000) {
        closed = true;
        event?.preventDefault();
        event?.stopImmediatePropagation();
        void logout();
        return;
      }
      if (event?.isTrusted && event.type !== "visibilitychange") last.current.at = now;
      timer = globalThis.setTimeout(check, Math.min(60000, last.current.at + minutes * 60000 - now));
    };
    const events = ["pointerdown", "keydown", "wheel", "input", "visibilitychange"];
    for (const name of events) document.addEventListener(name, check, true);
    check();
    return () => {
      clearTimeout(timer);
      for (const name of events) document.removeEventListener(name, check, true);
    };
  }, [claims, epoch, exempt, logout, minutes]);
}
