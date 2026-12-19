import { useState } from "react";
import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Layers, Pencil, Plus, Trash2, Users, UtensilsCrossed } from "lucide-react";
import {
  createPrepArea,
  deletePrepArea,
  listPrepAreas,
  updatePrepArea,
  type CreatePrepAreaRequest,
  type PrepAreaResponse,
  type UpdatePrepAreaRequest,
} from "@/features/kds/api/kds-api";
import { StaffAssignmentModal } from "@/features/admin/components/kds/StaffAssignmentModal";
import { StationDishAvailabilityPanel } from "@/features/admin/components/kds/StationDishAvailabilityPanel";
import { StationFormModal } from "@/features/admin/components/kds/StationFormModal";
import { StationMappingsPanel } from "@/features/admin/components/kds/StationMappingsPanel";
import { ApiError } from "@/shared/api/client";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";

/**
 * Figma WEB-06 — Cấu hình Khu vực Chế biến, Định tuyến Món & Phân công Nhân viên KDS (US-39 / QĐ-11).
 */
export function KitchenStationsPage() {
  const queryClient = useQueryClient();
  const { branch } = useActiveBranch();

  const [selectedStationId, setSelectedStationId] = useState<string>("");
  const [detailTab, setDetailTab] = useState<"mappings" | "availability">("mappings");
  const [stationModal, setStationModal] = useState<{ mode: "create" | "edit"; station?: PrepAreaResponse } | null>(
    null,
  );
  const [showStaffModal, setShowStaffModal] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [pageNotice, setPageNotice] = useState<string | null>(null);

  const prepAreasQuery = useQuery({
    queryKey: ["kitchen", "prep-areas", branch?.branchId],
    queryFn: () => listPrepAreas(branch?.branchId),
  });

  const stations = prepAreasQuery.data ?? [];
  const selectedStation = stations.find((s) => s.id === selectedStationId) ?? stations[0] ?? null;

  function showNotice(msg: string) {
    setPageNotice(msg);
    window.setTimeout(() => {
      setPageNotice((prev) => (prev === msg ? null : prev));
    }, 3200);
  }

  const createMut = useMutation({
    mutationFn: (body: CreatePrepAreaRequest) => createPrepArea(body, branch?.branchId),
    onSuccess: (created) => {
      setStationModal(null);
      setSelectedStationId(created.id);
      setPageError(null);
      showNotice(`Đã tạo trạm "${created.areaName}".`);
      void queryClient.invalidateQueries({ queryKey: ["kitchen", "prep-areas"] });
    },
    onError: (err) => setPageError(err instanceof ApiError ? err.message : "Không thể tạo trạm chế biến."),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdatePrepAreaRequest }) =>
      updatePrepArea(id, body, branch?.branchId),
    onSuccess: (updated) => {
      setStationModal(null);
      setPageError(null);
      showNotice(`Đã cập nhật trạm "${updated.areaName}".`);
      void queryClient.invalidateQueries({ queryKey: ["kitchen", "prep-areas"] });
    },
    onError: (err) => setPageError(err instanceof ApiError ? err.message : "Không thể cập nhật trạm chế biến."),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deletePrepArea(id, branch?.branchId),
    onSuccess: () => {
      setSelectedStationId("");
      setPageError(null);
      showNotice("Đã xóa trạm chế biến.");
      void queryClient.invalidateQueries({ queryKey: ["kitchen", "prep-areas"] });
    },
    onError: (err) => setPageError(err instanceof ApiError ? err.message : "Không thể xóa trạm chế biến."),
  });

  function handleDeleteStation(station: PrepAreaResponse) {
    const ok = window.confirm(`Xóa trạm chế biến "${station.areaName}" (${station.areaCode})?`);
    if (!ok) return;
    deleteMut.mutate(station.id);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Cấu hình Khu vực Chế biến &amp; Định tuyến Món Bếp/Bar (US-39)
          </h1>
          <p className="text-sm text-slate-600">
            Tách phiếu đa khu vực, chỉnh sửa trạm/máy in, ánh xạ nhóm món và phân công nhân viên theo từng trạm bếp/bar
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/kds/kitchen"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Mở màn hình KDS
          </Link>
          <Button
            variant="secondary"
            disabled={stations.length === 0}
            onClick={() => setShowStaffModal(true)}
          >
            <Users className="w-4 h-4" /> Phân công nhân viên
          </Button>
          <Button onClick={() => setStationModal({ mode: "create" })}>
            <Plus className="w-4 h-4" /> Thêm trạm chế biến
          </Button>
        </div>
      </div>

      {pageError && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-medium px-4 py-3 rounded-xl">
          {pageError}
        </div>
      )}

      {pageNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium px-4 py-3 rounded-xl">
          {pageNotice}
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Station cards */}
          <div className="lg:col-span-5 space-y-4">
            {stations.map((st) => {
              const isSelected = selectedStation?.id === st.id;
              return (
                <div
                  key={st.id}
                  onClick={() => setSelectedStationId(st.id)}
                  className={`cursor-pointer rounded-[var(--radius-xl,16px)] p-5 space-y-3 transition-all ${
                    isSelected
                      ? "bg-blue-50/50 border-2 border-[var(--color-bg-primary,#0070f4)] shadow-sm"
                      : "bg-white border border-[var(--color-border-default,#e2e8f0)] shadow-sm hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">{st.areaName}</h2>
                      <p className="text-xs font-mono text-slate-500">{st.areaCode}</p>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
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
                        {st.printerName
                          ? `${st.printerName}${st.printerIp ? ` (${st.printerIp}:${st.printerPort ?? 9100})` : ""}`
                          : "Chưa gán"}
                      </strong>
                    </p>
                    {st.kdsDeviceId && (
                      <p className="truncate">
                        Thiết bị KDS: <strong className="font-mono text-slate-800">{st.kdsDeviceId}</strong>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={(e) => {
                        e.stopPropagation();
                        setStationModal({ mode: "edit", station: st });
                      }}
                    >
                      <Pencil className="w-3.5 h-3.5" /> Sửa trạm
                    </Button>
                    {!st.isDefault && (
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={deleteMut.isPending}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteStation(st);
                        }}
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Xóa
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Selected Station Detail Workspace */}
          <div className="lg:col-span-7 bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-5">
            {selectedStation ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      Cấu hình chi tiết — {selectedStation.areaName}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Mã trạm: <span className="font-mono">{selectedStation.areaCode}</span>
                    </p>
                  </div>

                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                    <button
                      type="button"
                      onClick={() => setDetailTab("mappings")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                        detailTab === "mappings"
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" /> Ánh xạ món ({selectedStation.mappingCount ?? 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailTab("availability")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                        detailTab === "availability"
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <UtensilsCrossed className="w-3.5 h-3.5" /> Trạng thái còn/hết món
                    </button>
                  </div>
                </div>

                {detailTab === "mappings" ? (
                  <StationMappingsPanel
                    key={`mappings-${selectedStation.id}`}
                    station={selectedStation}
                    branchId={branch?.branchId}
                    onError={setPageError}
                    onNotice={showNotice}
                  />
                ) : (
                  <StationDishAvailabilityPanel
                    key={`avail-${selectedStation.id}`}
                    station={selectedStation}
                    onError={setPageError}
                    onNotice={showNotice}
                  />
                )}
              </>
            ) : (
              <p className="text-sm text-slate-500 text-center py-8">Chọn một trạm ở bên trái để cấu hình chi tiết.</p>
            )}
          </div>
        </div>
      )}

      {stationModal && (
        <StationFormModal
          mode={stationModal.mode}
          branchId={branch?.branchId}
          initial={stationModal.station}
          defaultSortOrder={stations.length + 1}
          isSubmitting={createMut.isPending || updateMut.isPending}
          onClose={() => setStationModal(null)}
          onSubmitCreate={(body) => createMut.mutate(body)}
          onSubmitEdit={(id, body) => updateMut.mutate({ id, body })}
        />
      )}

      {showStaffModal && (
        <StaffAssignmentModal
          stations={stations}
          branchId={branch?.branchId}
          onClose={() => setShowStaffModal(false)}
          onNotice={showNotice}
        />
      )}
    </div>
  );
}
