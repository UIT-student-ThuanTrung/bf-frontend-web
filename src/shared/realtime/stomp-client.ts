import { Client, type IMessage } from "@stomp/stompjs";
import SockJS from "sockjs-client";
import { registerSessionCleanup } from "@/shared/auth/session";
import { env } from "@/shared/config/env";

export interface StompConnectionOptions {
  token: string;
  onConnect?: () => void;
  onDisconnect?: () => void;
  onError?: (error: unknown) => void;
}

/**
 * Tạo client STOMP qua SockJS. Chưa được dùng bởi màn hình nào: POS và KDS hiện đang dùng dữ liệu mẫu.
 * Khi mất kết nối, phải đồng bộ lại trạng thái từ REST sau khi kết nối lại (xem .agent/rules).
 */
export function createStompClient(options: StompConnectionOptions): Client {
  const client = new Client({
    webSocketFactory: () => new SockJS(env.VITE_WS_ENDPOINT),
    connectHeaders: { Authorization: `Bearer ${options.token}` },
    debug: (message: string) => {
      if (import.meta.env.DEV) console.debug("[STOMP]", message);
    },
    reconnectDelay: 5000,
    heartbeatIncoming: 4000,
    heartbeatOutgoing: 4000,
  });

  const unregister = registerSessionCleanup(() => { unregister(); void client.deactivate(); });

  client.onConnect = () => options.onConnect?.();
  client.onDisconnect = () => options.onDisconnect?.();
  client.onStompError = (frame) => options.onError?.(frame);
  client.onWebSocketError = (event) => options.onError?.(event);

  return client;
}

export type { IMessage };
