import { useState, type FormEvent } from "react";
import { ReservationSettings } from "@/features/pos/components/Reservations";
import { Navigate } from "react-router";
import { ApiError } from "@/shared/api/client";
import { useSession } from "@/shared/auth/useSession";
import { useAction } from "@/shared/lib/use-action";
import { Button } from "@/shared/ui/Button";
import { Dialog } from "@/shared/ui/Dialog";
import { Input } from "@/shared/ui/Input";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { TakeawayDialog } from "./TakeawayDialog";
import { BranchMenuDialog } from "./BranchMenuDialog";
import { createBranch } from "@/features/inventory/api/branch-api";
import { useBranches } from "@/features/inventory/api/use-inventory";

export function BranchManagementPage() {
  const session = useSession();
  if (session?.claims.role === "MANAGER" && session.claims.branchId) {
    return <section className="cp4-screen"><h1>Chi nhánh hiện tại</h1><ReservationSettings key={session.claims.branchId} /></section>;
  }
  if (session?.claims.role !== "OWNER") return <Navigate to="/admin/dashboard" replace />;
  return <OwnerBranches key={session.claims.tenantId + "/" + session.claims.branchId} />;
}

function OwnerBranches() {
  const query = useBranches();
  const [policy, setPolicy] = useState(false);
  const [menu, setMenu] = useState(false);
  const current = query.data?.branches.find(branch => branch.branchId === query.data?.currentBranchId);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Chi nhánh</h1>
        <Button type="button" onClick={() => { setNotice(""); setOpen(true); }}>Tạo chi nhánh</Button>
      </header>
      {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
      {query.isPending && <p role="status">Đang tải danh sách chi nhánh…</p>}
      {query.isError && <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} />}
      {current && <ReservationSettings key={`reservation-${current.branchId}`} />}
      {current && <Button type="button" variant="secondary" onClick={() => { setNotice(""); setPolicy(true); }}>
        Cấu hình mang đi · {current.branchCode}
      </Button>}
      {current && query.data && <Button type="button" variant="secondary" onClick={() => setMenu(true)}>
        Giá và trạng thái bán · {current.branchCode}
      </Button>}
      {menu && current && query.data && <BranchMenuDialog key={current.branchId}
        name={current.name} scope={{ tenantId: query.data.tenantId, branchId: current.branchId }}
        onClose={() => setMenu(false)} />}
      {query.isSuccess && !current && <p>Chọn chi nhánh để cập nhật cấu hình.</p>}
      {policy && current && <TakeawayDialog key={`takeaway-${current.branchId}`} branch={current} onClose={() => setPolicy(false)}
        saved={() => { setPolicy(false); setNotice("Đã lưu cấu hình mang đi cho " + current.name); }} />}
      {query.isSuccess && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm" aria-label="Danh sách chi nhánh">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-3">Mã chi nhánh</th>
                <th scope="col" className="px-4 py-3">Tên chi nhánh</th>
                <th scope="col" className="px-4 py-3">Múi giờ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {query.data.branches.map(branch => (
                <tr key={branch.branchId}>
                  <td className="px-4 py-3 font-medium">{branch.branchCode}</td>
                  <td className="px-4 py-3">{branch.name}</td>
                  <td className="px-4 py-3">{branch.timezone}</td>
                </tr>
              ))}
              {!query.data.branches.length && <tr><td colSpan={3} className="px-4 py-3">Chưa có chi nhánh.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {open && <CreateBranchDialog onClose={() => setOpen(false)} onCreated={name => {
        setOpen(false);
        setNotice(`Đã tạo chi nhánh ${name}.`);
        void query.refetch();
      }} />}
    </section>
  );
}

function CreateBranchDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (name: string) => void }) {
  const action = useAction();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void action.run(async signal => {
      try {
        const branch = await createBranch({
          branchCode: code.trim(),
          name: name.trim(),
          address: address.trim() || undefined,
          phone: phone.trim() || undefined,
        }, signal);
        onCreated(branch.name);
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          if (error.code === "BRANCH_PLAN_LIMIT_REACHED") {
            action.setMessage("Gian hàng đã đạt giới hạn chi nhánh đang hoạt động theo gói.");
            return;
          }
          if (!error.code || error.code === "BRANCH_CODE_ALREADY_EXISTS") {
            action.setMessage("Mã chi nhánh đã được sử dụng trong gian hàng này.");
            return;
          }
        }
        throw error;
      }
    });
  }

  return <Dialog title="Tạo chi nhánh" onClose={onClose} busy={action.busy}>
    <form onSubmit={submit} className="space-y-4">
      <Input id="branch-code" label="Mã chi nhánh" required maxLength={30}
        pattern="[A-Za-z0-9][A-Za-z0-9_\x2D]{0,29}" value={code} onChange={event => setCode(event.target.value)}
        disabled={action.busy} />
      <Input id="branch-name" label="Tên chi nhánh" required maxLength={120} value={name}
        onChange={event => setName(event.target.value)} disabled={action.busy} />
      <Input id="branch-address" label="Địa chỉ" maxLength={255} value={address}
        onChange={event => setAddress(event.target.value)} disabled={action.busy} />
      <Input id="branch-phone" label="Số điện thoại" type="tel" maxLength={15} value={phone}
        pattern="\+?[0-9]{7,14}" onChange={event => setPhone(event.target.value)} disabled={action.busy} />
      {action.message && <p role="alert" className="text-sm text-red-700">{action.message}</p>}
      <Button type="submit" disabled={action.busy || !code.trim() || !name.trim()}>
        {action.busy ? "Đang tạo…" : "Lưu chi nhánh"}
      </Button>
    </form>
  </Dialog>;
}
