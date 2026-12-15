import { useEffect, useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { Search, Users } from "lucide-react";
import {
  assignStaffToPrepAreas,
  getStaffAssignments,
  type PrepAreaResponse,
} from "@/features/kds/api/kds-api";
import { ApiError } from "@/shared/api/client";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

interface RecentStaffEntry {
  userId: string;
  label: string;
}

export interface StaffAssignmentModalProps {
  stations: PrepAreaResponse[];
  branchId?: string;
  onClose: () => void;
  onNotice: (msg: string) => void;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getStorageKey(branchId?: string) {
  return `bf.kds.recent_staff.${branchId ?? "default"}`;
}

function loadRecentStaff(branchId?: string): RecentStaffEntry[] {
  try {
    const raw = window.localStorage.getItem(getStorageKey(branchId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentStaffEntry[];
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

function saveRecentStaff(branchId: string | undefined, entry: RecentStaffEntry): RecentStaffEntry[] {
  const existing = loadRecentStaff(branchId).filter((e) => e.userId !== entry.userId);
  const next = [entry, ...existing].slice(0, 8);
  try {
    window.localStorage.setItem(getStorageKey(branchId), JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function StaffAssignmentModal({ stations, branchId, onClose, onNotice }: StaffAssignmentModalProps) {
  const [userIdInput, setUserIdInput] = useState("");
  const [staffLabel, setStaffLabel] = useState("");
  const [selectedStationIds, setSelectedStationIds] = useState<string[]>([]);
  const [recentStaff, setRecentStaff] = useState<RecentStaffEntry[]>(() => loadRecentStaff(branchId));
  const [lookupDone, setLookupDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setRecentStaff(loadRecentStaff(branchId));
  }, [branchId]);

  const lookupMut = useMutation({
    mutationFn: (uid: string) => getStaffAssignments(uid, branchId),
    onSuccess: (rows) => {
      setSelectedStationIds(rows.map((r) => r.prepAreaId));
      setLookupDone(true);
      setErrorMsg(null);
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiError ? err.message : "Không thể tra cứu phân công nhân viên.");
    },
  });

  const assignMut = useMutation({
    mutationFn: () =>
      assignStaffToPrepAreas(
        {
          userId: userIdInput.trim(),
          prepAreaIds: selectedStationIds,
        },
        branchId,
      ),
    onSuccess: () => {
      const uid = userIdInput.trim();
      const updatedRecent = saveRecentStaff(branchId, {
        userId: uid,
        label: staffLabel.trim() || uid.slice(0, 8),
      });
      setRecentStaff(updatedRecent);
      setErrorMsg(null);
      onNotice(`Đã lưu phân công ${selectedStationIds.length} trạm KDS cho nhân viên.`);
      onClose();
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiError ? err.message : "Không thể lưu phân công nhân viên.");
    },
  });

  function handleLookup(uid = userIdInput.trim()) {
    if (!UUID_REGEX.test(uid)) {
      setErrorMsg("User ID nhân viên phải đúng định dạng UUID (lấy từ trang Nhân viên & VietQR).");
      return;
    }
    setUserIdInput(uid);
    setErrorMsg(null);
    lookupMut.mutate(uid);
  }

  function toggleStation(id: string) {
    setSelectedStationIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!UUID_REGEX.test(userIdInput.trim())) {
      setErrorMsg("User ID nhân viên phải đúng định dạng UUID.");
      return;
    }
    if (selectedStationIds.length === 0) {
      setErrorMsg("Hãy chọn ít nhất 1 trạm chế biến để phân công.");
      return;
    }
    assignMut.mutate();
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg bg-white rounded-2xl p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-blue-600" />
          <h3 className="text-base font-semibold text-slate-900">Phân công Nhân viên Bếp/Bar vào Trạm KDS (QĐ-11)</h3>
        </div>

        <p className="text-xs text-slate-500">
          Nhập User ID (UUID) của nhân viên có vai trò <strong>KITCHEN</strong> để xem và cập nhật các trạm bếp/bar được phép truy cập.
        </p>

        {errorMsg && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-medium px-3 py-2 rounded-lg">
            {errorMsg}
          </div>
        )}

        {recentStaff.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Nhân viên đã phân công gần đây
            </span>
            <div className="flex flex-wrap gap-1.5">
              {recentStaff.map((entry) => (
                <button
                  key={entry.userId}
                  type="button"
                  onClick={() => {
                    setStaffLabel(entry.label);
                    handleLookup(entry.userId);
                  }}
                  className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-xs font-medium text-slate-700 transition-colors"
                >
                  {entry.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Input
              id="kds-staff-uid"
              label="User ID nhân viên Bếp (UUID)"
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              value={userIdInput}
              onChange={(e) => {
                setUserIdInput(e.target.value);
                setLookupDone(false);
              }}
              required
            />
          </div>
          <Button type="button" variant="secondary" disabled={lookupMut.isPending} onClick={() => handleLookup()}>
            <Search className="w-3.5 h-3.5" /> {lookupMut.isPending ? "Đang tra..." : "Tra cứu"}
          </Button>
        </div>

        <Input
          id="kds-staff-label"
          label="Tên gợi nhớ (tùy chọn — lưu nhanh trên trình duyệt)"
          placeholder="VD: Anh Nam - Bếp Phở"
          value={staffLabel}
          onChange={(e) => setStaffLabel(e.target.value)}
        />

        <div className="space-y-2">
          <span className="block text-xs font-semibold text-slate-700">
            Chọn các trạm KDS được phép truy cập {lookupDone ? "(đã tải phân công hiện tại)" : ""}
          </span>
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
                      onChange={() => toggleStation(st.id)}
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
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={assignMut.isPending}>
            Hủy
          </Button>
          <Button type="submit" disabled={assignMut.isPending || selectedStationIds.length === 0}>
            {assignMut.isPending ? "Đang lưu..." : "Lưu phân công"}
          </Button>
        </div>
      </form>
    </div>
  );
}
