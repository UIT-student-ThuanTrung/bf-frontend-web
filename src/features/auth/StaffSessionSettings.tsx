import { MessageBox } from "@/shared/ui/MessageBox";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Clock, ShieldAlert, ShieldCheck } from "lucide-react";
import { getSessionEpoch } from "@/shared/auth/session";
import { useSession } from "@/shared/auth/useSession";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { lockedStaff, savePolicy, useStaffPolicy } from "./api/session-policy";

export function StaffSessionSettings({ unlock }: { unlock: (id: string) => Promise<void> }) {
  const policy = useStaffPolicy();
  const current = useSession()?.claims;
  const epoch = getSessionEpoch();
  const staff = useQuery({
    queryKey: ["locked-staff", epoch, current?.tenantId, current?.branchId],
    queryFn: ({ signal }) => lockedStaff(signal),
    retry: false,
    gcTime: 0,
    refetchInterval: 30000,
  });
  const action = useMutation({
    mutationFn: (id: string) => unlock(id),
    onSuccess: async () => {
      if (getSessionEpoch() === epoch) await staff.refetch();
    },
  });
  const save = useMutation({
    mutationFn: (form: FormData) => savePolicy(Number(form.get("idleMinutes")), form.has("keepKds")),
    onSuccess: async () => {
      if (getSessionEpoch() === epoch) await policy.refetch();
    },
  });

  const lockedCount = staff.data?.length ?? 0;

  return (
    <section className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 lg:grid-cols-12">
      <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm lg:col-span-7">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <Clock className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Phiên nhân viên tại chi nhánh</h3>
            <p className="text-xs text-slate-500">Tự động bảo vệ máy POS/Bếp khi nhân viên rời quầy</p>
          </div>
        </div>

        {policy.isError ? (
          <MessageBox tone="error" action={{ label: "Thử tải lại", run: () => void policy.refetch() }}>
            Không tải được cấu hình phiên.
          </MessageBox>
        ) : !policy.data ? (
          <p role="status" className="text-xs text-slate-500">
            Đang tải cấu hình…
          </p>
        ) : (
          <form
            key={policy.data.idleMinutes + String(policy.data.keepKds)}
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(new FormData(e.currentTarget));
            }}
          >
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-full sm:w-64">
                <label className="grid gap-1 text-xs font-semibold text-slate-700">
                  <span>Tự đăng xuất sau số phút không thao tác</span>
                  <div className="relative">
                    <Input
                      name="idleMinutes"
                      type="number"
                      required
                      min={1}
                      step={1}
                      defaultValue={policy.data.idleMinutes}
                      className="pr-14"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400"
                    >
                      phút
                    </span>
                  </div>
                </label>
              </div>
              <Button type="submit" disabled={save.isPending}>
                Lưu cấu hình phiên
              </Button>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200/80 bg-slate-50/80 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-blue-50/40">
              <input
                type="checkbox"
                name="keepKds"
                defaultChecked={policy.data.keepKds}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Giữ đăng nhập KDS trong hạn phiên</span>
            </label>

            {save.isError && <MessageBox tone="error">Chưa lưu được cấu hình phiên.</MessageBox>}
            {save.isSuccess && <MessageBox tone="success">Đã lưu cấu hình phiên.</MessageBox>}
          </form>
        )}
      </div>

      <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm lg:col-span-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                lockedCount > 0 ? "bg-amber-50 text-amber-600" : "bg-emerald-50 text-emerald-600"
              }`}
            >
              {lockedCount > 0 ? (
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
            <h4 className="text-sm font-bold text-slate-900">Đang khóa đăng nhập PIN</h4>
          </div>
          {staff.data && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                lockedCount > 0 ? "bg-amber-100 text-amber-800" : "bg-emerald-50 text-emerald-700"
              }`}
            >
              {lockedCount} bị khóa
            </span>
          )}
        </div>

        {staff.isError ? (
          <MessageBox tone="error" action={{ label: "Thử tải lại", run: () => void staff.refetch() }}>
            Không tải được danh sách nhân viên bị khóa.
          </MessageBox>
        ) : !staff.data ? (
          <p role="status" className="text-xs text-slate-500">
            Đang tải danh sách…
          </p>
        ) : !staff.data.length ? (
          <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/60 px-3 py-2.5 text-xs font-medium text-emerald-800">
            Không có nhân viên bị khóa PIN.
          </div>
        ) : (
          <div className="max-h-36 space-y-2 overflow-y-auto pr-1">
            {staff.data.map((person) => (
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-amber-50/60 px-3 py-2 text-xs"
                key={person.staffId}
              >
                <span className="font-semibold text-slate-900">
                  {person.fullName} · <span className="font-normal text-slate-600">{person.username}</span>
                </span>
                <Button
                  size="sm"
                  type="button"
                  disabled={action.isPending || staff.isFetching}
                  onClick={() => action.mutate(person.staffId)}
                >
                  Mở khóa PIN
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
