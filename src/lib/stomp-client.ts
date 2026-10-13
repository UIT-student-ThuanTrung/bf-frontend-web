import { Client, type IMessage } from "@stomp/stompjs";
import SockJS from "sockjs-client";
import { env } from "@/lib/env";

export interface StompConnectionOptions {
  token?: string;
  tenantId?: string;
  onConnect?: () => void;
  onDisconnect?: () => void;
  onError?: (error: unknown) => void;
}

export function createStompClient(options: StompConnectionOptions = {}): Client {
  const { token, tenantId, onConnect, onDisconnect, onError } = options;

  const connectHeaders: Record<string, string> = {};
  if (token) {
    connectHeaders.Authorization = `Bearer ${token}`;
  }
  if (tenantId) {
    connectHeaders["X-Tenant-Id"] = tenantId;
  }

  const client = new Client({
    webSocketFactory: () => new SockJS(env.NEXT_PUBLIC_WS_ENDPOINT),
    connectHeaders,
    debug: (msg: string) => {
      if (process.env.NODE_ENV === "development") {
        console.debug("[STOMP]", msg);
      }
    },
    reconnectDelay: 5000,
    heartbeatIncoming: 4000,
    heartbeatOutgoing: 4000,
  });

  client.onConnect = () => {
    onConnect?.();
  };

  client.onDisconnect = () => {
    onDisconnect?.();
  };

  client.onStompError = (frame) => {
    onError?.(frame);
  };

  client.onWebSocketError = (event) => {
    onError?.(event);
  };

  return client;
}

export type { IMessage };
