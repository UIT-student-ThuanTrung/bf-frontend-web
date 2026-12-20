import { MessageBox } from "@/shared/ui/MessageBox";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiClient } from "@/shared/api/client";
import type { components } from "@/shared/api/generated/schema";
import { getSessionEpoch, getSessionSnapshot } from "@/shared/auth/session";
import { Button } from "@/shared/ui/Button";

type Setting = components["schemas"]["Auth_RoleSetting"];
type Matrix = components["schemas"]["Auth_RoleMatrix"];
const path = "/api/v1/auth/role-permissions";
const labels: Record<Setting["permission"], string> = {
  CANCEL_ITEM: "Hủy món",
  DISCOUNT: "Giảm giá",
  REFUND: "Hoàn tiền",
  SHIFT_REPORT: "Xem báo cáo ca",
  STOCK_EXPORT: "Xuất dữ liệu kho",
  STOCK_COST: "Truy cập kho có giá vốn",
  EDIT_MENU: "Sửa thực đơn",
};
const roles = { MANAGER: "Quản lý", CASHIER: "Thu ngân", STOREKEEPER: "Thủ kho", KITCHEN: "Bếp" };

export function RoleMatrix() {
  const epoch = getSessionEpoch();
  const tenant = getSessionSnapshot()?.claims.tenantId;
  const query = useQuery({
    queryKey: ["role-permissions", epoch, tenant],
    retry: false, gcTime: 0,
    queryFn: async ({ signal }) => {
      const result = await apiClient<Matrix>(path, { signal });
      if (!tenant || tenant !== result.tenantId || getSessionEpoch() !== epoch) throw new Error("Sai phiên");
      return result.settings;
    },
  });
  const change = useMutation({
    mutationFn: (body: Setting) => apiClient<Matrix>(path, { method: "PUT", body }),
    onSettled: async () => { if (epoch === getSessionEpoch()) await query.refetch(); },
  });
  return (
    <details className="rounded-xl border border-slate-200 bg-white p-4">
      <summary className="cursor-pointer font-semibold text-slate-900">Phân quyền theo vai trò</summary>
      <p className="my-3 text-sm text-slate-600">
        Áp dụng ngay cho mọi chi nhánh. Quyền chủ cửa hàng (OWNER) luôn được bảo vệ.
        Dấu gạch ngang chỉ quyền không thể chỉnh. Tắt truy cập kho có giá vốn cũng chặn xuất dữ liệu kho.
      </p>
      {query.isError ? <MessageBox tone="error" action={{ label: "Thử lại", run: () => void query.refetch() }}>Không tải được quyền.</MessageBox>
        : query.isPending ? <p>Đang tải quyền…</p> :
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr><th className="p-2 text-left">Thao tác</th>
              {Object.entries(roles).map(([role, name]) => <th key={role} className="p-2">{name}</th>)}
            </tr></thead>
            <tbody>{Object.entries(labels).map(([permission, label]) =>
              <tr key={permission} className="border-t border-slate-100">
                <th scope="row" className="p-2 text-left font-normal">{label}</th>
                {Object.entries(roles).map(([role, name]) => {
                  const entry = query.data.find(row => row.role === role && row.permission === permission);
                  return <td key={role} className="p-2 text-center">{entry ?
                    <input type="checkbox" className="size-5 accent-emerald-700" aria-label={name + " · " + label}
                      checked={entry.allowed} disabled={change.isPending || query.isFetching}
                      onChange={() => change.mutate({ ...entry, allowed: !entry.allowed })} /> : "—"}</td>;
                })}
              </tr>)}</tbody>
          </table>
        </div>}
      <p aria-live="polite" className="text-sm">{change.isPending ? "Đang lưu…" : change.isError ?
        "Không thể xác nhận thay đổi. Kiểm tra lại quyền." : change.isSuccess && !query.isError ? "Đã lưu quyền." : ""}</p>
    </details>
  );
}
