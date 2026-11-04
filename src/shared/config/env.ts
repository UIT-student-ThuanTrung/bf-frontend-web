import { z } from "zod";

const envSchema = z.object({
  VITE_API_GATEWAY_URL: z.url().default("http://localhost:8080"),
  VITE_WS_ENDPOINT: z.url().default("http://localhost:8080/ws-stomp"),
});

// Mọi biến môi trường của frontend đi qua module này. Không đọc import.meta.env ở nơi khác.
export const env = envSchema.parse({
  VITE_API_GATEWAY_URL: import.meta.env.VITE_API_GATEWAY_URL,
  VITE_WS_ENDPOINT: import.meta.env.VITE_WS_ENDPOINT,
});
