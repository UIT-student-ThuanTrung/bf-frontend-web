import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const GATEWAY_TARGET = process.env.VITE_GATEWAY_PROXY_TARGET ?? "https://localhost:28080";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      // The published browser bundle includes the shims needed by SockJS transports.
      { find: /^sockjs-client$/, replacement: "sockjs-client/dist/sockjs.js" },
      { find: "@", replacement: fileURLToPath(new URL("./src", import.meta.url)) },
    ],
  },
  server: {
    // Giữ cổng 3000 như trước khi chuyển từ Next.js để tài liệu và bookmark không thay đổi.
    port: 3000,
    proxy: {
      "/api": {
        target: GATEWAY_TARGET,
        changeOrigin: true,
        secure: false,
      },
      "/ws": {
        target: GATEWAY_TARGET,
        changeOrigin: true,
        secure: false,
        ws: true,
      },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
