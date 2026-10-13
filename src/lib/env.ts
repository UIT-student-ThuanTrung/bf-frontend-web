import { z } from "zod";

const envSchema = z.object({
  NEXT_PUBLIC_API_GATEWAY_URL: z.string().url().default("http://localhost:8080"),
  NEXT_PUBLIC_WS_ENDPOINT: z.string().default("http://localhost:8080/ws-stomp"),
  AUTH_COOKIE_NAME: z.string().default("bf_access_token"),
  AUTH_REFRESH_COOKIE_NAME: z.string().default("bf_refresh_token"),
});

export const env = envSchema.parse({
  NEXT_PUBLIC_API_GATEWAY_URL: process.env.NEXT_PUBLIC_API_GATEWAY_URL,
  NEXT_PUBLIC_WS_ENDPOINT: process.env.NEXT_PUBLIC_WS_ENDPOINT,
  AUTH_COOKIE_NAME: process.env.AUTH_COOKIE_NAME,
  AUTH_REFRESH_COOKIE_NAME: process.env.AUTH_REFRESH_COOKIE_NAME,
});

