import { z } from "zod";

const envSchema = z.object({
  // Để trống khi chạy dev để đi qua Vite proxy (/api -> https://localhost:28080, tránh lỗi CORS & self-signed SSL).
  VITE_API_GATEWAY_URL: z.string().default(""),
  VITE_OWNER_MFA_ENABLED: z.enum(["true", "false"]).default("false"),
  VITE_WS_ENDPOINT: z.string().default("/ws/tables"),
  VITE_GUEST_WEB_ORIGIN: z.string().trim().default(""),
});

// Mọi biến môi trường của frontend đi qua module này. Không đọc import.meta.env ở nơi khác.
export const env = envSchema.parse({
  VITE_API_GATEWAY_URL: import.meta.env.VITE_API_GATEWAY_URL,
  VITE_WS_ENDPOINT: import.meta.env.VITE_WS_ENDPOINT,
  VITE_OWNER_MFA_ENABLED: import.meta.env.VITE_OWNER_MFA_ENABLED,
  VITE_GUEST_WEB_ORIGIN: import.meta.env.VITE_GUEST_WEB_ORIGIN,
});
