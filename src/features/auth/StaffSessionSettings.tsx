import { useMutation, useQuery } from "@tanstack/react-query";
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
    queryFn: ({ signal }) => lockedStaff(signal), retry: false, gcTime: 0, refetchInterval: 30000,
  });
  const action = useMutation({
    mutationFn: (id: string) => unlock(id), onSuccess: async () => { if (getSessionEpoch() === epoch) await staff.refetch(); },
  });
  const save = useMutation({
    mutationFn: (form: FormData) => savePolicy(Number(form.get("idleMinutes")), form.has("keepKds")),
    onSuccess: async () => { if (getSessionEpoch() === epoch) await policy.refetch(); },
  });
  return <section className="space-y-3 rounded-lg border p-4">
    <h3 className="font-semibold">Phiên nhân viên tại chi nhánh</h3>
    {policy.isError ? <p role="alert">Không tải được cấu hình phiên.</p> : !policy.data ?
      <p role="status">Đang tải cấu hình…</p> :
      <form key={policy.data.idleMinutes + String(policy.data.keepKds)} className="flex flex-wrap items-center gap-3"
        onSubmit={e => { e.preventDefault(); save.mutate(new FormData(e.currentTarget)); }}>
        <label>Tự đăng xuất sau số phút không thao tác
          <Input name="idleMinutes" type="number" required min={1} step={1} defaultValue={policy.data.idleMinutes} />
        </label>
        <label><input type="checkbox" name="keepKds" defaultChecked={policy.data.keepKds} /> Giữ đăng nhập KDS trong hạn phiên</label>
        <Button type="submit" disabled={save.isPending}>Lưu cấu hình phiên</Button>
        {save.isError && <p role="alert">Chưa lưu được cấu hình phiên.</p>}
        {save.isSuccess && <p role="status">Đã lưu cấu hình phiên.</p>}
      </form>}
    <h4 className="font-semibold">Đang khóa đăng nhập PIN</h4>
    {staff.isError ? <p role="alert">Không tải được danh sách nhân viên bị khóa.</p> : !staff.data ?
      <p role="status">Đang tải danh sách…</p> : !staff.data.length ? <p>Không có nhân viên bị khóa PIN.</p> :
      staff.data.map(person => <div className="flex flex-wrap items-center justify-between gap-2" key={person.staffId}>
        <span>{person.fullName} · {person.username}</span>
        <Button type="button" disabled={action.isPending || staff.isFetching}
          onClick={() => action.mutate(person.staffId)}>Mở khóa PIN</Button>
      </div>)}
  </section>;
}
