import { useEffect, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { setUnauthorizedHandler } from "@/shared/api/client";
import { endSession } from "@/shared/auth/session";

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  );

  // Khi API trả 401 với token đang dùng, xóa phiên. Các route được bảo vệ sẽ tự chuyển về màn hình đăng nhập.
  useEffect(() => {
    setUnauthorizedHandler(() => endSession());
    return () => setUnauthorizedHandler(null);
  }, []);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
