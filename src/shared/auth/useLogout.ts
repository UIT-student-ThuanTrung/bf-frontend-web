import { useCallback, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/shared/api/client";
import { endSession, getSessionEpoch, getSessionSnapshot, setBootstrapBlocked, setSessionNotice } from "@/shared/auth/session";
export function useLogout(loginPath: string) {
  const navigate = useNavigate(); const client = useQueryClient(); const busy = useRef(false); const [pending, setPending] = useState(false);
  const logout = useCallback(async () => {
    if (busy.current) return; busy.current = true; setPending(true); const generation = getSessionEpoch(); let failed = false;
    try { if (getSessionSnapshot()) await apiClient("/api/v1/auth/logout", { method: "POST", noRefresh: true, signal: AbortSignal.timeout(5000) }); } catch { failed = true; }
    finally { busy.current = false; setPending(false); if (generation === getSessionEpoch()) { setBootstrapBlocked(true); endSession(); await client.cancelQueries(); client.clear(); setSessionNotice(failed ? "Đã đóng phiên trên thiết bị; chưa xác nhận thu hồi phiên trên máy chủ." : "Đã đăng xuất."); navigate(loginPath, { replace: true }); } }
  }, [client, navigate, loginPath]);
  return { logout, pending };
}
