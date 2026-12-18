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
import { AddressAutocompleteInput } from "../components/AddressAutocompleteInput";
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
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Chi nhánh</h1>
          <p className="mt-1 text-sm text-slate-500">Quản lý danh sách chi nhánh, cấu hình đặt bàn và chính sách bán mang đi.</p>
        </div>
        <Button type="button" onClick={() => { setNotice(""); setOpen(true); }}>Tạo chi nhánh</Button>
      </header>
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">{notice}</p>}
      {query.isPending && <p role="status" className="text-sm text-slate-500">Đang tải danh sách chi nhánh…</p>}
      {query.isError && <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} />}
      {current && (
        <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center rounded-full bg-blue-600 px-2.5 py-0.5 text-xs font-semibold text-white">Chi nhánh đang làm việc</span>
              <code className="rounded bg-white px-2 py-0.5 text-xs font-semibold text-slate-700 border border-slate-200">{current.branchCode}</code>
              <span className="text-xs text-slate-500">{current.timezone}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="secondary" onClick={() => { setNotice(""); setPolicy(true); }}>
                Cấu hình mang đi · {current.branchCode}
              </Button>
              {query.data && (
                <Button type="button" variant="secondary" onClick={() => setMenu(true)}>
                  Giá và trạng thái bán · {current.branchCode}
                </Button>
              )}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <ReservationSettings key={`reservation-${current.branchId}`} />
          </div>
        </div>
      )}
      {menu && current && query.data && <BranchMenuDialog key={current.branchId}
        name={current.name} scope={{ tenantId: query.data.tenantId, branchId: current.branchId }}
        onClose={() => setMenu(false)} />}
      {query.isSuccess && !current && <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">Chọn chi nhánh để cập nhật cấu hình.</p>}
      {policy && current && <TakeawayDialog key={`takeaway-${current.branchId}`} branch={current} onClose={() => setPolicy(false)}
        saved={() => { setPolicy(false); setNotice("Đã lưu cấu hình mang đi cho " + current.name); }} />}
      {query.isSuccess && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm" aria-label="Danh sách chi nhánh">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th scope="col" className="px-5 py-3.5 font-semibold">Mã chi nhánh</th>
                <th scope="col" className="px-5 py-3.5 font-semibold">Tên chi nhánh</th>
                <th scope="col" className="px-5 py-3.5 font-semibold">Múi giờ</th>
                <th scope="col" className="px-5 py-3.5 font-semibold">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {query.data.branches.map(branch => {
                const isCurrent = branch.branchId === current?.branchId;
                return (
                  <tr key={branch.branchId} className={isCurrent ? "bg-blue-50/40" : "hover:bg-slate-50"}>
                    <td className="px-5 py-3.5 font-medium">
                      <code className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">{branch.branchCode}</code>
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-900">{branch.name}</td>
                    <td className="px-5 py-3.5 text-slate-600">{branch.timezone}</td>
                    <td className="px-5 py-3.5">
                      {isCurrent ? (
                        <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-700">Đang chọn</span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">Hoạt động</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!query.data.branches.length && <tr><td colSpan={4} className="px-5 py-6 text-center text-slate-500">Chưa có chi nhánh.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {open && <CreateBranchDialog onClose={() => setOpen(false)} onCreated={(name, code) => {
        setOpen(false);
        setNotice(`Đã tạo chi nhánh ${name} (${code}).`);
        void query.refetch();
      }} />}
    </section>
  );
}

const BRANCH_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,29}$/;
const BRANCH_PHONE_PATTERN = /^\+?[0-9]{7,14}$/;

function CreateBranchDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (name: string, code: string) => void }) {
  const action = useAction();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ code?: string; name?: string; phone?: string }>({});

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedCode = code.trim();
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    const nextErrors: { code?: string; name?: string; phone?: string } = {};

    if (!trimmedName) {
      nextErrors.name = "Vui lòng nhập tên chi nhánh.";
    }
    if (trimmedCode && !BRANCH_CODE_PATTERN.test(trimmedCode)) {
      nextErrors.code = "Mã chi nhánh chỉ gồm chữ, số, dấu '-' hoặc '_' (tối đa 30 ký tự).";
    }
    if (trimmedPhone && !BRANCH_PHONE_PATTERN.test(trimmedPhone)) {
      nextErrors.phone = "Số điện thoại phải gồm 7–14 chữ số (có thể bắt đầu bằng +).";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      action.setMessage("Vui lòng kiểm tra lại các thông tin bắt buộc trước khi lưu.");
      return;
    }

    setFieldErrors({});
    void action.run(async signal => {
      try {
        const branch = await createBranch({
          branchCode: trimmedCode || undefined,
          name: trimmedName,
          address: address.trim() || undefined,
          phone: trimmedPhone || undefined,
        }, signal);
        onCreated(branch.name, branch.branchCode);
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
    <form onSubmit={submit} noValidate className="space-y-4">
      <div>
        <Input
          id="branch-code"
          label="Mã chi nhánh"
          maxLength={30}
          placeholder="Để trống để tự động sinh (VD: CN-002)"
          value={code}
          error={fieldErrors.code}
          onChange={event => {
            setCode(event.target.value);
            if (fieldErrors.code) setFieldErrors(prev => ({ ...prev, code: undefined }));
          }}
          disabled={action.busy}
        />
        {!fieldErrors.code && (
          <p className="mt-1 text-xs text-slate-500">
            Hệ thống sẽ tự động sinh mã theo định dạng chuẩn (CN-001, CN-002…) nếu bạn để trống.
          </p>
        )}
      </div>
      <Input
        id="branch-name"
        label="Tên chi nhánh"
        required
        maxLength={120}
        placeholder="VD: Chi nhánh Quận 1"
        value={name}
        error={fieldErrors.name}
        onChange={event => {
          setName(event.target.value);
          if (fieldErrors.name) setFieldErrors(prev => ({ ...prev, name: undefined }));
        }}
        disabled={action.busy}
      />
      <AddressAutocompleteInput
        id="branch-address"
        label="Địa chỉ"
        maxLength={255}
        value={address}
        onChange={setAddress}
        disabled={action.busy}
      />
      <Input
        id="branch-phone"
        label="Số điện thoại"
        type="tel"
        maxLength={15}
        placeholder="VD: 0935985407"
        value={phone}
        error={fieldErrors.phone}
        onChange={event => {
          setPhone(event.target.value);
          if (fieldErrors.phone) setFieldErrors(prev => ({ ...prev, phone: undefined }));
        }}
        disabled={action.busy}
      />
      {action.message && <p role="alert" className="text-sm text-red-700">{action.message}</p>}
      <Button type="submit" disabled={action.busy}>
        {action.busy ? "Đang tạo…" : "Lưu chi nhánh"}
      </Button>
    </form>
  </Dialog>;
}
