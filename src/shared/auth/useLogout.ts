import { useCallback } from "react";
import { useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { endSession, getAccessToken } from "@/shared/auth/session";
import { apiClient } from "@/shared/api/client";

/**
 * Thu hồi token tức thì tại API Gateway (Redis Blacklist), xóa phiên cục bộ và cache dữ liệu,
 * rồi chuyển về màn hình đăng nhập tương ứng khu vực.
 */
export function useLogout(loginPath: string) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  return useCallback(async () => {
    const token = getAccessToken();
    if (token) {
      try {
        await apiClient<void>("/api/v1/auth/logout", { method: "POST" });
      } catch {
        // Vẫn xóa phiên cục bộ nếu gateway tạm thời không truy cập được.
      }
    }
    endSession();
    queryClient.clear();
    navigate(loginPath, { replace: true });
  }, [navigate, queryClient, loginPath]);
}
