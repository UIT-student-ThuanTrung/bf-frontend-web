import { ActivationState, Client, type IMessage } from "@stomp/stompjs";
import SockJS from "sockjs-client";
import { registerSessionCleanup } from "@/shared/auth/session";
import { env } from "@/shared/config/env";

export interface StompConnectionOptions {
  token: string;
  channel?: "kitchen";
  onConnect?: () => void;
  onDisconnect?: () => void;
  onError?: (error: unknown) => void;
}

/**
 * Tạo client STOMP qua SockJS. POS dùng sự kiện để đọc lại sơ đồ bàn.
 * Khi mất kết nối, phải đồng bộ lại trạng thái từ REST sau khi kết nối lại (xem .agent/rules).
 */
export function createStompClient(options: StompConnectionOptions): Client {
  const client = new Client({
    webSocketFactory: () => new SockJS(options.channel === "kitchen"
      ? new URL("/ws/kitchen", new URL(env.VITE_WS_ENDPOINT, window.location.origin)).href
      : env.VITE_WS_ENDPOINT),
    connectHeaders: { Authorization: `Bearer ${options.token}` },
    // CONNECT includes authorization. Never log STOMP frames.
    debug: () => {},
    reconnectDelay: 5000,
    heartbeatIncoming: 4000,
    heartbeatOutgoing: 4000,
  });

  const unregister = registerSessionCleanup(() => { unregister(); void client.deactivate(); });

  client.onChangeState = state => { if (state === ActivationState.INACTIVE) unregister(); };
  client.onWebSocketClose = () => options.onDisconnect?.();
  client.onConnect = () => options.onConnect?.();
  client.onDisconnect = () => options.onDisconnect?.();
  client.onStompError = (frame) => options.onError?.(frame);
  client.onWebSocketError = (event) => options.onError?.(event);

  return client;
}

export type { IMessage };
