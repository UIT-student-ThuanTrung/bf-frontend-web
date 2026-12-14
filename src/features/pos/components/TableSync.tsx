import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getSessionEpoch } from "@/shared/auth/session";
import { useSession } from "@/shared/auth/useSession";
import { createStompClient } from "@/shared/realtime/stomp-client";

export function TableSync() {
  const session = useSession();
  const cache = useQueryClient();
  const [offline, warn] = useState(false);
  const token = session?.accessToken;
  const tenant = session?.claims.tenantId;
  const branch = session?.claims.branchId;
  useEffect(() => {
    if (!token || !tenant || !branch) return;
    let active = true;
    const epoch = getSessionEpoch();
    const current = () => active && epoch === getSessionEpoch();
    function refresh() {
      if (current()) void cache.invalidateQueries({ queryKey: ["tables", "overview", epoch, tenant, branch] });
    }
    function disconnected() { if (current()) warn(true); }
    const client = createStompClient({
      token,
      onConnect() {
        if (!current()) return;
        client.subscribe("/topic/tenants/" + tenant + "/branches/" + branch + "/tables", refresh);
        warn(false);
        refresh();
      },
      onError: disconnected,
      onDisconnect: disconnected,
    });
    client.activate();
    return () => { active = false; void client.deactivate(); };
  }, [cache, tenant, branch, token]);
  return offline ? <p role="status">Mất kết nối cập nhật bàn. Đang kết nối lại và tải định kỳ.</p> : null;
}
