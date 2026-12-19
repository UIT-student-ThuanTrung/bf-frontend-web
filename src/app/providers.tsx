import { useEffect, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError, bootstrapSession, ensureSessionFresh, setBeforeAuth, setUnauthorizedHandler } from "@/shared/api/client";
import {
  endSession, getSessionEpoch, getSessionSnapshot, hasValidRefreshToken, RefreshUnavailableError,
  setBootstrapBlocked, setSessionNotice, subscribeSession,
} from "@/shared/auth/session";

export function AppProviders({ children, restoreSession = false }: { children: ReactNode; restoreSession?: boolean }) {
  const [ready, setReady] = useState(!restoreSession);
  const [client] = useState(() => new QueryClient({
    defaultOptions: {
      queries: { staleTime: 60_000, refetchOnWindowFocus: false, retry: (count, error) =>
        count < 1 && !(error instanceof ApiError && error.status === 401) },
      mutations: { retry: false },
    },
  }));

  useEffect(() => {
    let mounted = true;
    let generation = getSessionEpoch();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const expired = () => {
      setBootstrapBlocked(true);
      setSessionNotice("Phiên đã hết hạn. Vui lòng đăng nhập lại.");
      endSession();
    };
    function update() {
      if (generation !== getSessionEpoch()) {
        generation = getSessionEpoch();
        void client.cancelQueries();
        client.clear();
      }
      clearTimeout(timer);
      const session = getSessionSnapshot();
      if (!session) return;
      const renewable = !session.scoped && (session.refreshExpiresAt !== undefined || !!session.refreshToken);
      const delay = session.claims.expiresAt - Date.now() - (renewable ? 30_000 : 0);
      timer = setTimeout(renewable ? refresh : expired, Math.max(0, Math.min(delay, 2147483647)));
    }
    function refresh() {
      const attemptEpoch = getSessionEpoch();
      void ensureSessionFresh().catch((error: unknown) => {
        if (!mounted || attemptEpoch !== getSessionEpoch() || !(error instanceof RefreshUnavailableError)) return;
        if (hasValidRefreshToken(getSessionSnapshot())) timer = setTimeout(refresh, 5_000);
        else expired();
      });
    }
    setBeforeAuth(ensureSessionFresh);
    setUnauthorizedHandler(expired);
    const unsubscribe = subscribeSession(update);
    const visible = () => {
      if (document.visibilityState === "visible") void ensureSessionFresh().catch(() => undefined);
    };
    document.addEventListener("visibilitychange", visible);
    update();
    if (restoreSession) void bootstrapSession().finally(() => { if (mounted) setReady(true); });
    return () => {
      mounted = false;
      clearTimeout(timer);
      unsubscribe();
      document.removeEventListener("visibilitychange", visible);
      setBeforeAuth(null);
      setUnauthorizedHandler(null);
    };
  }, [client, restoreSession]);

  return <QueryClientProvider client={client}>{ready ? children : <p role="status">Đang khôi phục phiên…</p>}</QueryClientProvider>;
}
