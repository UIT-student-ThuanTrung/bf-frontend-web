import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createPrepArea, deletePrepArea, listPrepAreas } from "@/features/kds/api/kds-api";
import { ApiError } from "@/shared/api/client";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

function nextStationCode(codes: string[]): string {
  let max = 0;
  for (const c of codes) {
    const m = c.match(/^TRAM-(\d+)$/i);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `TRAM-${String(max + 1).padStart(2, "0")}`;
}

/**
 * Figma WEB-06 — Cấu hình Khu vực Chế biến & Trạm KDS (US-39 / QĐ-11), nối trực tiếp kitchen-service.
 */
export function KitchenStationsPage() {
  const queryClient = useQueryClient();
  const { branch } = useActiveBranch();

  const [showModal, setShowModal] = useState(false);
  const [areaName, setAreaName] = useState("");
  const [printerName, setPrinterName] = useState("");
  const [printerIp, setPrinterIp] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);

  const prepAreasQuery = useQuery({
    queryKey: ["kitchen", "prep-areas", branch?.branchId],
    queryFn: () => listPrepAreas(branch?.branchId),
  });

  const stations = prepAreasQuery.data ?? [];
  const autoStationCode = nextStationCode(stations.map((s) => s.areaCode));

  const createMut = useMutation({
    mutationFn: () =>
      createPrepArea(
        {
          areaCode: autoStationCode,
          areaName: areaName.trim(),
          printerName: printerName.trim() || undefined,
          printerIp: printerIp.trim() || undefined,
          printerPort: printerIp.trim() ? 9100 : undefined,
          isDefault,
          sortOrder: stations.length + 1,
        },
        branch?.branchId,
      ),
    onSuccess: () => {
      setShowModal(false);
      setAreaName("");
      setPrinterName("");
      setPrinterIp("");
      setIsDefault(false);
      setPageError(null);
      void queryClient.invalidateQueries({ queryKey: ["kitchen", "prep-areas"] });
    },
    onError: (err) => setPageError(err instanceof ApiError ? err.message : "Không thể tạo trạm chế biến."),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deletePrepArea(id, branch?.branchId),
    onSuccess: () => {
      setPageError(null);
      void queryClient.invalidateQueries({ queryKey: ["kitchen", "prep-areas"] });
    },
    onError: (err) => setPageError(err instanceof ApiError ? err.message : "Không thể xóa trạm chế biến."),
  });

  function handleCreateStation(e: FormEvent) {
    e.preventDefault();
    if (!areaName.trim()) return;
    createMut.mutate();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Cấu hình Khu vực Chế biến &amp; Định tuyến Món Bếp/Bar (US-39)
          </h1>
          <p className="text-sm text-slate-600">
            Tách phiếu đa khu vực, ánh xạ nhóm món và phân công nhân viên theo từng trạm bếp/bar
          </p>
        </div>
        <Button onClick={() => setShowModal(true)}>+ Thêm trạm chế biến</Button>
      </div>

      {pageError && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-medium px-4 py-3 rounded-xl">
          {pageError}
        </div>
      )}

      {prepAreasQuery.isLoading ? (
        <p className="text-sm text-slate-500 py-8 text-center">Đang tải danh sách trạm chế biến...</p>
      ) : stations.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-200 rounded-2xl p-12 text-center space-y-1">
          <p className="text-sm font-medium text-slate-700">Chưa có khu vực chế biến nào.</p>
          <p className="text-xs text-slate-500">Bấm &ldquo;+ Thêm trạm chế biến&rdquo; để tạo Bếp Nóng, Quầy Bar...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {stations.map((st) => (
            <div
              key={st.id}
              className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">{st.areaName}</h2>
                  <p className="text-xs font-mono text-slate-500">{st.areaCode}</p>
                </div>
                <div className="flex items-center gap-2">
                  {st.isDefault && <Badge status="info">Mặc định</Badge>}
                  <Badge status={st.isActive !== false ? "success" : "neutral"}>
                    {st.isActive !== false ? "Đang hoạt động" : "Tạm ngưng"}
                  </Badge>
                </div>
              </div>

              <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-slate-100">
                <p>
                  Số món/nhóm món ánh xạ: <strong className="text-slate-900">{st.mappingCount ?? 0}</strong>
                </p>
                <p>
                  Máy in trạm:{" "}
                  <strong className="text-slate-900">
                    {st.printerName ? `${st.printerName}${st.printerIp ? ` (${st.printerIp}:${st.printerPort ?? 9100})` : ""}` : "Chưa gán"}
                  </strong>
                </p>
              </div>

              {!st.isDefault && (
                <div className="flex justify-end">
                  <Button size="sm" variant="danger" disabled={deleteMut.isPending} onClick={() => deleteMut.mutate(st.id)}>
                    Xóa trạm
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateStation} className="w-full max-w-md bg-white rounded-2xl p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">Thêm trạm chế biến mới (US-39)</h3>
            <Input
              id="st-name"
              label="Tên khu vực chế biến"
              placeholder="Bếp Nóng / Quầy Bar"
              value={areaName}
              onChange={(e) => setAreaName(e.target.value)}
              required
            />
            <Input
              id="st-code"
              label="Mã trạm (Tự động)"
              value={autoStationCode}
              readOnly
              className="bg-slate-100 text-slate-600 cursor-not-allowed"
            />
            <Input
              id="st-printer"
              label="Tên máy in (tùy chọn)"
              placeholder="Epson TM-T82"
              value={printerName}
              onChange={(e) => setPrinterName(e.target.value)}
            />
            <Input
              id="st-ip"
              label="IP máy in (tùy chọn)"
              placeholder="192.168.1.101"
              value={printerIp}
              onChange={(e) => setPrinterIp(e.target.value)}
            />
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
              Đặt làm trạm mặc định của chi nhánh
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setShowModal(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={createMut.isPending}>
                {createMut.isPending ? "Đang lưu..." : "Lưu trạm"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
