import { MessageBox } from "@/shared/ui/MessageBox";
import { useScreens } from "../components/kds/screen-directory";
import { shortCode } from "@/shared/auth/useStaffNames";
import { useState } from "react";
import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Layers, Pencil, Plus, Printer, Trash2, Users, UtensilsCrossed } from "lucide-react";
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
import { ReadError } from "@/shared/ui/ReadFeedback";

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
    retry: false,
  });

  const stations = prepAreasQuery.data ?? [];
  const { registered } = useScreens(stations.some(st => st.kdsDeviceId) ? branch?.branchId : undefined);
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
            Trạm chế biến và phân công món
          </h1>
          <p className="text-sm text-slate-600">
            Chọn trạm để xem món được gán, máy in và trạng thái món.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/kds/kitchen"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Mở màn hình bếp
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

      {pageError && <MessageBox tone="error">{pageError}</MessageBox>}

      {pageNotice && <MessageBox tone="success">{pageNotice}</MessageBox>}

      {prepAreasQuery.isLoading ? (
        <p role="status" className="text-sm text-slate-500 py-8 text-center">Đang tải danh sách trạm chế biến...</p>
      ) : prepAreasQuery.isError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <h2 className="mb-2 font-semibold">Không tải được danh sách trạm</h2>
          <ReadError error={prepAreasQuery.error} busy={prepAreasQuery.isFetching} retry={() => void prepAreasQuery.refetch()} />
        </div>
      ) : stations.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-200 rounded-2xl p-12 text-center space-y-1">
          <p className="text-sm font-medium text-slate-700">Chưa có khu vực chế biến nào.</p>
          <p className="text-xs text-slate-500">Bấm &ldquo;+ Thêm trạm chế biến&rdquo; để tạo Bếp Nóng, Quầy Bar...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Station cards */}
          <section aria-label="Danh sách trạm chế biến" className="flex min-w-0 snap-x gap-3 overflow-x-auto p-1 lg:col-span-5 lg:block lg:space-y-3 lg:overflow-visible lg:p-0">
            {stations.map((st) => {
              const isSelected = selectedStation?.id === st.id;
              return (
                <article
                  key={st.id}
                  className={`relative w-[min(82vw,22rem)] shrink-0 snap-start overflow-hidden rounded-[var(--radius-xl,16px)] border shadow-sm transition-colors lg:w-full ${
                    isSelected
                      ? "border-[var(--color-bg-primary,#0070f4)] bg-blue-50/50 ring-1 ring-blue-100"
                      : "border-[var(--color-border-default,#e2e8f0)] bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 px-4 py-3">
                    <h2 className="min-w-0">
                      <button type="button" aria-pressed={isSelected} aria-controls="station-detail" onClick={() => setSelectedStationId(st.id)}
                        className="rounded text-left text-base font-semibold text-slate-900 hover:text-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 after:absolute after:inset-0 after:cursor-pointer after:content-['']">
                        <span className="block break-words">{st.areaName}</span>
                        <span className="block text-xs font-normal font-mono text-slate-600">{st.areaCode}</span>
                      </button>
                    </h2>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {st.isDefault && <Badge status="info">Mặc định</Badge>}
                      <Badge status={st.isActive !== false ? "success" : "neutral"}>
                        {st.isActive !== false ? "Đang hoạt động" : "Tạm ngưng"}
                      </Badge>
                    </div>
                  </div>

                  <dl className="grid gap-2 px-4 py-3 text-sm sm:grid-cols-2">
                    <div className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2">
                      <dt className="flex items-center gap-1.5 text-xs text-slate-600"><Layers className="h-3.5 w-3.5" aria-hidden="true" /> Món và nhóm món đã gán</dt>
                      <dd className="mt-1 font-semibold text-slate-900">{st.mappingCount ?? 0}</dd>
                    </div>
                    <div className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2">
                      <dt className="flex items-center gap-1.5 text-xs text-slate-600"><Printer className="h-3.5 w-3.5" aria-hidden="true" /> Máy in trạm</dt>
                      <dd className="mt-1 break-words font-medium text-slate-900">{st.printerName || <Badge status="warning">Chưa gán máy in</Badge>}</dd>
                      {st.printerIp && <dd className="break-all text-xs text-slate-600">{st.printerIp}:{st.printerPort ?? 9100}</dd>}
                    </div>
                    <div><dt>Cách nhận món</dt><dd className="font-semibold">
                      {st.serviceMode === "MANUAL" ? "Thủ công" : st.serviceMode === "PRINTER" ? "Máy in bếp" : "Màn hình bếp"}
                    </dd></div>
                    {st.kdsDeviceId && (
                      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 sm:col-span-2">
                        <dt className="text-xs text-slate-600">Màn hình bếp</dt>
                        <dd className="mt-1 text-sm">Đã liên kết · {registered.find(row => row.id === st.kdsDeviceId)?.displayName ?? st.areaName} ({st.areaCode})
                          <details><summary className="cursor-pointer text-xs">Mã hỗ trợ {shortCode(st.kdsDeviceId)}</summary>
                            <code className="break-all text-xs">{st.kdsDeviceId}</code>
                          </details>
                        </dd>
                      </div>
                    )}
                  </dl>

                  <div className="relative flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-2.5">
                    {isSelected && <span className="text-xs font-semibold text-blue-700">Đang xem</span>}
                    <div className="ml-auto flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setStationModal({ mode: "edit", station: st })}
                      >
                        <Pencil className="w-3.5 h-3.5" /> Sửa trạm
                      </Button>
                      {!st.isDefault && (
                        <Button size="sm" variant="danger" disabled={deleteMut.isPending} onClick={() => handleDeleteStation(st)}>
                          <Trash2 className="w-3.5 h-3.5" /> Xóa
                        </Button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </section>

          {/* Right: Selected Station Detail Workspace */}
          <section id="station-detail" aria-label="Chi tiết trạm" className="min-w-0 lg:col-span-7 bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-4 sm:p-5 space-y-4">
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

                  <div className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                    <button
                      type="button"
                      aria-pressed={detailTab === "mappings"}
                      onClick={() => setDetailTab("mappings")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                        detailTab === "mappings"
                          ? "bg-blue-100 text-blue-800"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" /> Phân món ({selectedStation.mappingCount ?? 0})
                    </button>
                    <button
                      type="button"
                      aria-pressed={detailTab === "availability"}
                      onClick={() => setDetailTab("availability")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                        detailTab === "availability"
                          ? "bg-blue-100 text-blue-800"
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
          </section>
        </div>
      )}

      {stationModal && (
        <StationFormModal
          stations={stations}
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
