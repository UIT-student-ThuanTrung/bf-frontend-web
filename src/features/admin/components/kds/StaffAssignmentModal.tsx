import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { listStaffs } from "@/features/auth/api/auth-api";
import {
  assignStaffToPrepAreas,
  getStaffAssignments,
  type PrepAreaResponse,
} from "@/features/kds/api/kds-api";
import { ApiError } from "@/shared/api/client";
import { useSession } from "@/shared/auth/useSession";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { RequiredMark } from "@/shared/ui/RequiredMark";

export interface StaffAssignmentModalProps {
  stations: PrepAreaResponse[];
  branchId?: string;
  onClose: () => void;
  onNotice: (msg: string) => void;
}

function searchable(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/đ/g, "d").trim();
}

export function StaffAssignmentModal({ stations, branchId, onClose, onNotice }: StaffAssignmentModalProps) {
  const tenantId = useSession()?.claims.tenantId;
  const [search, setSearch] = useState("");
  const [userId, setUserId] = useState("");
  const [selectedStationIds, setSelectedStationIds] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const staffQuery = useQuery({
    queryKey: ["auth", "staffs", tenantId],
    queryFn: ({ signal }) => listStaffs(signal),
    enabled: Boolean(tenantId),
  });
  const staff = (staffQuery.data ?? []).filter((member) => member.roleCode === "KITCHEN" && member.status === "ACTIVE");
  const selectedStaff = staff.find((member) => member.userId === userId);
  const searchTerm = searchable(search);
  const matches = staff.filter((member) =>
    member.userId === userId || searchable(member.fullName + " " + member.username).includes(searchTerm),
  );

  const lookupMut = useMutation({
    mutationFn: (id: string) => getStaffAssignments(id, branchId),
    onSuccess: (rows) => setSelectedStationIds(rows.map((row) => row.prepAreaId)),
    onError: (error) => setErrorMsg(error instanceof ApiError ? error.message : "Không thể tải phân công hiện tại."),
  });

  const assignMut = useMutation({
    mutationFn: () => assignStaffToPrepAreas({ userId, prepAreaIds: selectedStationIds }, branchId),
    onSuccess: () => {
      onNotice(`Đã lưu phân công trạm KDS cho ${selectedStaff?.fullName ?? "nhân viên"}.`);
      onClose();
    },
    onError: (error) => setErrorMsg(error instanceof ApiError ? error.message : "Không thể lưu phân công nhân viên."),
  });
  const lookupDone = lookupMut.isSuccess;
  const canSave = Boolean(selectedStaff && lookupDone && selectedStationIds.length && !assignMut.isPending);

  function selectStaff(id: string) {
    setUserId(id);
    setErrorMsg(null);
    setSelectedStationIds([]);
    lookupMut.reset();
    if (id) lookupMut.mutate(id);
  }

  function toggleStation(id: string) {
    setSelectedStationIds((previous) =>
      previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id],
    );
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (canSave) assignMut.mutate();
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg bg-white rounded-2xl p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-blue-600" />
          <h3 className="text-base font-semibold text-slate-900">Phân công nhân viên Bếp/Bar vào trạm KDS</h3>
        </div>

        {errorMsg && <p role="alert" className="text-sm text-red-700">{errorMsg}</p>}
        {staffQuery.isError && <p role="alert" className="text-sm text-red-700">Không tải được danh sách nhân viên.</p>}

        <Input
          id="kds-staff-search"
          label="Tìm nhân viên bếp"
          placeholder="Nhập họ tên hoặc tên đăng nhập"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <label htmlFor="kds-staff" className="block text-sm font-medium text-slate-700">Nhân viên<RequiredMark /></label>
        <select
          id="kds-staff"
          required
          value={userId}
          onChange={(event) => selectStaff(event.target.value)}
          disabled={staffQuery.isPending || staffQuery.isError || lookupMut.isPending || assignMut.isPending}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">{staffQuery.isPending ? "Đang tải nhân viên…" : "Chọn nhân viên"}</option>
          {matches.map((member) => <option key={member.userId} value={member.userId}>{member.fullName} ({member.username})</option>)}
        </select>
        {staffQuery.isSuccess && matches.length === 0 && <p className="text-sm text-slate-500">Không tìm thấy nhân viên bếp đang hoạt động.</p>}
        {lookupMut.isPending && <p role="status" className="text-sm text-slate-500">Đang tải phân công hiện tại…</p>}
        {lookupMut.isError && selectedStaff && <Button type="button" variant="secondary" onClick={() => selectStaff(userId)}>Tải lại phân công</Button>}

        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-slate-700">
            Chọn ít nhất một trạm KDS<RequiredMark />
          </legend>
          {lookupDone && <p className="text-xs text-slate-600">Đã tải phân công hiện tại.</p>}
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-slate-50/50">
            {stations.map((st) => {
              const checked = selectedStationIds.includes(st.id);
              return (
                <label
                  key={st.id}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs cursor-pointer ${
                    checked ? "bg-blue-50/70" : "hover:bg-white"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleStation(st.id)} disabled={!lookupMut.isSuccess || assignMut.isPending}
                      className="rounded border-slate-300"
                    />
                    <div>
                      <p className="font-semibold text-slate-900">{st.areaName}</p>
                      <p className="text-[11px] font-mono text-slate-500">{st.areaCode}</p>
                    </div>
                  </div>
                  {st.isDefault && <span className="text-[11px] font-semibold text-blue-600">Mặc định</span>}
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={assignMut.isPending}>
            Hủy
          </Button>
          <Button type="submit" disabled={!canSave}>
            {assignMut.isPending ? "Đang lưu..." : "Lưu phân công"}
          </Button>
        </div>
      </form>
    </div>
  );
}
