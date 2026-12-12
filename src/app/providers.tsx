import { useEffect, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { bootstrapSession, setUnauthorizedHandler } from "@/shared/api/client";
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

  // Khi API trả 401 sau khi refresh thất bại, xóa phiên để chuyển về màn hình đăng nhập.
  // Khi tải lại trang (F5), thử khôi phục phiên âm thầm bằng HttpOnly Refresh Cookie.
  useEffect(() => {
    setUnauthorizedHandler(() => endSession());
    void bootstrapSession();
    return () => setUnauthorizedHandler(null);
  }, []);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
