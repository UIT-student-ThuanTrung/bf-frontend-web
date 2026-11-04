import { useCallback } from "react";
import { useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { endSession } from "@/shared/auth/session";

/** Xóa phiên và cache dữ liệu, rồi chuyển về màn hình đăng nhập tương ứng khu vực. */
export function useLogout(loginPath: string) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  return useCallback(() => {
    endSession();
    queryClient.clear();
    navigate(loginPath, { replace: true });
  }, [navigate, queryClient, loginPath]);
}
