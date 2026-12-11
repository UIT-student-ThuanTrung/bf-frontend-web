import { useEffect, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError, setBeforeAuth, setUnauthorizedHandler } from "@/shared/api/client";
import { endSession, ensureStaffFresh, getSessionEpoch, getSessionSnapshot, setSessionNotice, subscribeSession } from "@/shared/auth/session";
import { refreshStaff } from "@/features/auth/api/auth-api";
export function AppProviders({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 60000, refetchOnWindowFocus: false, retry: (count, error) => count < 1 && !(error instanceof ApiError && error.status === 401) }, mutations: { retry: false } } }));
  useEffect(() => {
    let generation = getSessionEpoch(); let timer: ReturnType<typeof setTimeout> | undefined;
    const fresh = () => ensureStaffFresh(refreshStaff);
    const update = () => {
      if (generation !== getSessionEpoch()) { generation = getSessionEpoch(); void client.cancelQueries(); client.clear(); }
      clearTimeout(timer); const s = getSessionSnapshot(); if (!s) return;
      const delay = s.refreshToken ? s.claims.expiresAt - Date.now() - 30000 : s.claims.expiresAt - Date.now();
      timer = setTimeout(() => { if (s.refreshToken) void fresh().catch(() => undefined); else { endSession(); setSessionNotice("Phiên đã hết hạn. Vui lòng đăng nhập lại."); } }, Math.max(0, Math.min(delay, 2147483647)));
    };
    const visible = () => { if (document.visibilityState === "visible") { const s = getSessionSnapshot(); if (s?.refreshToken) void fresh().catch(() => undefined); else if (s && s.claims.expiresAt <= Date.now()) { endSession(); setSessionNotice("Phiên đã hết hạn."); } } };
    setBeforeAuth(fresh); setUnauthorizedHandler(() => { endSession(); setSessionNotice("Phiên không còn hiệu lực. Vui lòng đăng nhập lại."); });
    const unsubscribe = subscribeSession(update); update(); document.addEventListener("visibilitychange", visible);
    return () => { clearTimeout(timer); unsubscribe(); document.removeEventListener("visibilitychange", visible); setBeforeAuth(null); setUnauthorizedHandler(null); };
  }, [client]);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
