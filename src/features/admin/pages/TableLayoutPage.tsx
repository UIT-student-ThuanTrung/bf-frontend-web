import { useStaffNames } from "@/shared/auth/useStaffNames";
import { businessLabel } from "@/shared/lib/business-labels";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Download, LayoutGrid, Map, Minus, Plus, Printer, QrCode, RefreshCw, RotateCw, Trash2 } from "lucide-react";
import QRCode from "qrcode";
import {
  createArea,
  createTable,
  deleteArea,
  deleteTable,
  getTableOverview,
  getTableQr,
  updateTableLayout,
  type DiningTableResponse,
  type TablePositionItem,
  type TableShape,
} from "@/features/tables/api/table-api";
import { FloorPlanCanvas } from "@/features/tables/floor-plan/FloorPlanCanvas";
import { FloorPlanToolbar } from "@/features/tables/floor-plan/FloorPlanToolbar";
import { tableStatusLabel } from "@/features/tables/table-status";
import {
  autoArrangeDraftMap,
  buildInitialDraftMap,
  normalizeRotation,
  type TableDraftState,
} from "@/features/tables/floor-plan/geometry";
import { ApiError } from "@/shared/api/client";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

const SHAPE_CYCLE: TableShape[] = ["SQUARE", "RECTANGLE", "ROUND"];
const SHAPE_LABELS: Record<TableShape, string> = {
  SQUARE: "Vuông",
  RECTANGLE: "Chữ nhật",
  ROUND: "Tròn",
};

/**
 * Figma WEB-05 — Quản lý Khu vực, Sơ đồ Bàn tương tác & Mã QR từng bàn (US-26), nối trực tiếp table-service.
 */
export function TableLayoutPage() {
  const { names } = useStaffNames();
  const queryClient = useQueryClient();
  const { branch } = useActiveBranch();

  const [activeAreaId, setActiveAreaId] = useState<string>("");
  const [selectedTableId, setSelectedTableId] = useState<string>("");
  const [pageError, setPageError] = useState<string | null>(null);
  const [pageNotice, setPageNotice] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<"map" | "grid">("map");
  const [isEditMode, setIsEditMode] = useState(false);
  const [snapGrid, setSnapGrid] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [drafts, setDrafts] = useState<Record<string, TableDraftState>>({});
  const [baselineDrafts, setBaselineDrafts] = useState<Record<string, TableDraftState>>({});

  const [showAreaModal, setShowAreaModal] = useState(false);
  const [newAreaCode, setNewAreaCode] = useState("");
  const [newAreaName, setNewAreaName] = useState("");
  const [areaNameError, setAreaNameError] = useState<string | undefined>();

  const [showTableModal, setShowTableModal] = useState(false);
  const [newTableCode, setNewTableCode] = useState("");
  const [newTableName, setNewTableName] = useState("");
  const [newTableCapacity, setNewTableCapacity] = useState("4");
  const [newTableShape, setNewTableShape] = useState<TableShape>("SQUARE");
  const [tableFieldErrors, setTableFieldErrors] = useState<{ name?: string; capacity?: string }>({});

  const overviewQuery = useQuery({
    queryKey: ["tables", "overview", branch?.branchId],
    queryFn: () => getTableOverview(branch?.branchId),
    refetchInterval: isEditMode ? false : 15_000,
  });

  const areas = overviewQuery.data?.areas ?? [];
  const activeArea = areas.find((a) => a.id === activeAreaId) ?? areas[0] ?? null;
  const areaTables: DiningTableResponse[] = useMemo(() => activeArea?.tables ?? [], [activeArea]);
  const selectedTable = areaTables.find((t) => t.id === selectedTableId) ?? areaTables[0] ?? null;

  // Sync draft state from server whenever area changes or fresh data arrives (outside edit mode)
  useEffect(() => {
    if (isEditMode) return;
    const initial = buildInitialDraftMap(areaTables);
    setDrafts(initial);
    setBaselineDrafts(initial);
  }, [areaTables, isEditMode]);

  const changedItems: TablePositionItem[] = useMemo(() => {
    const items: TablePositionItem[] = [];
    for (const tb of areaTables) {
      const cur = drafts[tb.id];
      const base = baselineDrafts[tb.id];
      if (!cur || !base) continue;

      const serverDiff =
        cur.posX !== (tb.posX ?? 0) ||
        cur.posY !== (tb.posY ?? 0) ||
        cur.capacity !== tb.capacity ||
        cur.shape !== (tb.shape ?? "SQUARE") ||
        cur.rotation !== normalizeRotation(tb.rotation ?? 0);

      const draftDiff =
        cur.posX !== base.posX ||
        cur.posY !== base.posY ||
        cur.capacity !== base.capacity ||
        cur.shape !== base.shape ||
        cur.rotation !== base.rotation;

      if (draftDiff || (isEditMode && serverDiff)) {
        items.push({
          tableId: tb.id,
          posX: cur.posX,
          posY: cur.posY,
          capacity: cur.capacity,
          shape: cur.shape,
          rotation: cur.rotation,
        });
      }
    }
    return items;
  }, [areaTables, drafts, baselineDrafts, isEditMode]);

  const hasUnsavedChanges = changedItems.length > 0;
  const selectedDraft = selectedTable ? drafts[selectedTable.id] : undefined;

  const qrQuery = useQuery({
    queryKey: ["tables", "qr", selectedTable?.id],
    queryFn: () => getTableQr(selectedTable!.id, branch?.branchId),
    enabled: Boolean(selectedTable?.id),
    retry: false,
  });

  const [qrImageUrl, setQrImageUrl] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    const url = qrQuery.data?.qrUrl;
    if (!url) {
      setQrImageUrl(null);
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(url, {
      width: 240,
      margin: 1,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((dataUrl) => {
        if (!cancelled) setQrImageUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setQrImageUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [qrQuery.data?.qrUrl]);

  function showNotice(msg: string) {
    setPageNotice(msg);
    window.setTimeout(() => {
      setPageNotice((prev) => (prev === msg ? null : prev));
    }, 3200);
  }

  function handleSelectArea(areaId: string) {
    if (areaId === activeArea?.id) return;
    if (isEditMode && hasUnsavedChanges) {
      const ok = window.confirm("Bạn có thay đổi sơ đồ chưa lưu ở khu vực này. Chuyển khu vực và hủy thay đổi?");
      if (!ok) return;
    }
    setIsEditMode(false);
    setActiveAreaId(areaId);
    setSelectedTableId("");
    setPan({ x: 0, y: 0 });
    setZoom(1);
    setPageError(null);
  }

  function handleEnterEditMode() {
    const snapshot = buildInitialDraftMap(areaTables);
    setDrafts(snapshot);
    setBaselineDrafts(snapshot);
    setViewMode("map");
    setIsEditMode(true);
    setPageError(null);
  }

  function handleCancelEditMode() {
    setDrafts(baselineDrafts);
    setIsEditMode(false);
    setPageError(null);
  }

  function handleMoveTable(tableId: string, posX: number, posY: number) {
    setDrafts((prev) => {
      const cur = prev[tableId];
      if (!cur) return prev;
      return { ...prev, [tableId]: { ...cur, posX, posY } };
    });
  }

  function handleTransferChair(sourceTableId: string, targetTableId: string) {
    const sourceTable = areaTables.find((t) => t.id === sourceTableId);
    const targetTable = areaTables.find((t) => t.id === targetTableId);
    if (!sourceTable || !targetTable) return;
    if (sourceTable.status !== "AVAILABLE") {
      setPageError(`Không thể kéo ghế từ ${sourceTable.tableName} khi bàn ở trạng thái ${businessLabel(sourceTable.status)}.`);
      return;
    }

    setDrafts((prev) => {
      const src = prev[sourceTableId];
      const dst = prev[targetTableId];
      if (!src || !dst || src.capacity <= 1) return prev;
      return {
        ...prev,
        [sourceTableId]: { ...src, capacity: src.capacity - 1 },
        [targetTableId]: { ...dst, capacity: dst.capacity + 1 },
      };
    });
    setPageError(null);
    showNotice(`Đã chuyển 1 ghế từ ${sourceTable.tableName} sang ${targetTable.tableName} (bấm Lưu sơ đồ để xác nhận).`);
  }

  function handleRotateSelected() {
    if (!selectedTable) return;
    setDrafts((prev) => {
      const cur = prev[selectedTable.id];
      if (!cur) return prev;
      return {
        ...prev,
        [selectedTable.id]: { ...cur, rotation: normalizeRotation(cur.rotation + 45) },
      };
    });
  }

  function handleCycleShapeSelected() {
    if (!selectedTable) return;
    setDrafts((prev) => {
      const cur = prev[selectedTable.id];
      if (!cur) return prev;
      const idx = SHAPE_CYCLE.indexOf(cur.shape);
      const nextShape = SHAPE_CYCLE[(idx + 1) % SHAPE_CYCLE.length];
      return {
        ...prev,
        [selectedTable.id]: { ...cur, shape: nextShape },
      };
    });
  }

  function handleAdjustSelectedCapacity(delta: number) {
    if (!selectedTable || !isEditMode) return;
    if (delta < 0 && selectedTable.status !== "AVAILABLE") {
      setPageError(`Không thể giảm ghế khi bàn ${selectedTable.tableName} ở trạng thái ${businessLabel(selectedTable.status)}.`);
      return;
    }
    setDrafts((prev) => {
      const cur = prev[selectedTable.id];
      if (!cur) return prev;
      const nextCap = Math.max(1, Math.min(24, cur.capacity + delta));
      return {
        ...prev,
        [selectedTable.id]: { ...cur, capacity: nextCap },
      };
    });
    setPageError(null);
  }

  function handleAutoArrange() {
    setDrafts((prev) => autoArrangeDraftMap(areaTables, prev));
    setPan({ x: 0, y: 0 });
    setZoom(1);
  }

  function handleFitView() {
    setPan({ x: 0, y: 0 });
    setZoom(1);
  }

  const saveLayoutMut = useMutation({
    mutationFn: () => updateTableLayout({ positions: changedItems }, branch?.branchId),
    onSuccess: () => {
      setIsEditMode(false);
      setPageError(null);
      showNotice(`Đã lưu sơ đồ cho ${changedItems.length} bàn trong khu vực ${activeArea?.areaName ?? ""}.`);
      void queryClient.invalidateQueries({ queryKey: ["tables", "overview"] });
    },
    onError: (err) => setPageError(err instanceof ApiError ? err.message : "Không thể lưu sơ đồ bàn."),
  });

  function handleDownloadQr() {
    if (!qrImageUrl || !selectedTable) return;
    const link = document.createElement("a");
    link.href = qrImageUrl;
    link.download = `QR-${selectedTable.tableCode || selectedTable.tableName}.png`;
    link.click();
  }

  function handlePrintQrSticker() {
    if (!qrImageUrl || !selectedTable) return;
    const printWin = window.open("", "_blank", "width=420,height=560");
    if (!printWin) return;
    const esc = (s: string) =>
      s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const areaLabel = esc(selectedTable.areaName ?? activeArea?.areaName ?? "");
    const tableName = esc(selectedTable.tableName);
    const tableCode = esc(selectedTable.tableCode);
    printWin.document.write(`<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Tem QR — ${tableName}</title>
  <style>
    body { margin: 0; padding: 24px; font-family: system-ui, -apple-system, sans-serif; display: flex; justify-content: center; background: #fff; }
    .card { width: 280px; border: 2px solid #0f172a; border-radius: 16px; padding: 20px; text-align: center; }
    .area { font-size: 12px; font-weight: 600; color: #475569; text-transform: uppercase; letter-spacing: 0.05em; }
    .name { font-size: 22px; font-weight: 800; color: #0f172a; margin: 4px 0 2px; }
    .code { font-size: 12px; font-family: monospace; color: #64748b; margin-bottom: 14px; }
    .qr { width: 200px; height: 200px; display: block; margin: 0 auto 14px; }
    .hint { font-size: 12px; color: #334155; font-weight: 500; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="card">
    <div class="area">${areaLabel}</div>
    <div class="name">${tableName}</div>
    <div class="code">${tableCode}</div>
    <img class="qr" src="${qrImageUrl}" alt="QR ${tableName}" />
    <div class="hint">Quét mã QR để xem thực đơn &amp; gọi món</div>
  </div>
  <script>window.onload = function () { window.print(); };</script>
</body>
</html>`);
    printWin.document.close();
  }

  async function handleCopyQrLink() {
    const url = qrQuery.data?.qrUrl;
    if (!url || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard bị chặn trong ngữ cảnh không hỗ trợ
    }
  }

  const createAreaMut = useMutation({
    mutationFn: () =>
      createArea(
        {
          areaCode: newAreaCode.trim() || undefined,
          areaName: newAreaName.trim(),
          sortOrder: areas.length + 1,
        },
        branch?.branchId,
      ),
    onSuccess: (created) => {
      setIsEditMode(false);
      setActiveAreaId(created.id);
      setNewAreaCode("");
      setNewAreaName("");
      setShowAreaModal(false);
      setPageError(null);
      void queryClient.invalidateQueries({ queryKey: ["tables", "overview"] });
    },
    onError: (err) => setPageError(err instanceof ApiError ? err.message : "Không thể tạo khu vực."),
  });

  const createTableMut = useMutation({
    mutationFn: () => {
      const idx = areaTables.length;
      const posX = 128 + (idx % 4) * 208;
      const posY = 128 + Math.floor(idx / 4) * 176;
      return createTable(
        {
          areaId: activeArea!.id,
          tableCode: newTableCode.trim() || undefined,
          tableName: newTableName.trim(),
          capacity: Math.max(1, Number(newTableCapacity) || 4),
          posX,
          posY,
          shape: newTableShape,
          rotation: 0,
        },
        branch?.branchId,
      );
    },
    onSuccess: (created) => {
      setSelectedTableId(created.id);
      setNewTableCode("");
      setNewTableName("");
      setNewTableShape("SQUARE");
      setShowTableModal(false);
      setPageError(null);
      void queryClient.invalidateQueries({ queryKey: ["tables", "overview"] });
    },
    onError: (err) => setPageError(err instanceof ApiError ? err.message : "Không thể tạo bàn."),
  });

  const deleteAreaMut = useMutation({
    mutationFn: (id: string) => deleteArea(id, branch?.branchId),
    onSuccess: () => {
      setIsEditMode(false);
      setActiveAreaId("");
      setSelectedTableId("");
      setPageError(null);
      showNotice("Đã xóa khu vực thành công.");
      void queryClient.invalidateQueries({ queryKey: ["tables", "overview"] });
    },
    onError: (err) => setPageError(err instanceof ApiError ? err.message : "Không thể xóa khu vực."),
  });

  const deleteTableMut = useMutation({
    mutationFn: (id: string) => deleteTable(id, branch?.branchId),
    onSuccess: () => {
      setSelectedTableId("");
      setPageError(null);
      void queryClient.invalidateQueries({ queryKey: ["tables", "overview"] });
    },
    onError: (err) => setPageError(err instanceof ApiError ? err.message : "Không thể xóa bàn."),
  });

  function handleAddArea(e: FormEvent) {
    e.preventDefault();
    const trimmed = newAreaName.trim();
    if (!trimmed) {
      setAreaNameError("Vui lòng nhập tên khu vực.");
      return;
    }
    if (areas.some((a) => a.areaName.trim().toLowerCase() === trimmed.toLowerCase())) {
      setAreaNameError(`Khu vực "${trimmed}" đã tồn tại trong chi nhánh này.`);
      return;
    }
    setAreaNameError(undefined);
    createAreaMut.mutate();
  }

  function handleDeleteActiveArea() {
    if (!activeArea || isEditMode) return;
    const count = activeArea.tables?.length ?? 0;
    const ok = window.confirm(
      count > 0
        ? `Xóa khu vực "${activeArea.areaName}" cùng ${count} bàn bên trong?`
        : `Xóa khu vực "${activeArea.areaName}"?`,
    );
    if (!ok) return;
    deleteAreaMut.mutate(activeArea.id);
  }

  function handleAddTable(e: FormEvent) {
    e.preventDefault();
    if (!activeArea) return;
    const errors: { name?: string; capacity?: string } = {};
    if (!newTableName.trim()) {
      errors.name = "Vui lòng nhập tên bàn.";
    }
    const cap = Number(newTableCapacity);
    if (!Number.isInteger(cap) || cap < 1 || cap > 24) {
      errors.capacity = "Số chỗ ngồi phải là số nguyên từ 1 đến 24.";
    }
    if (Object.keys(errors).length > 0) {
      setTableFieldErrors(errors);
      return;
    }
    setTableFieldErrors({});
    createTableMut.mutate();
  }

  return (
    <div className="space-y-4">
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2/3: Area Tabs & Interactive Floor Plan */}
        <div className="lg:col-span-2 bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Sơ đồ Bố trí Bàn {activeArea ? `— ${activeArea.areaName} (${areaTables.length} bàn)` : "(Chưa có khu vực)"}
              </h2>
              <p className="text-xs text-slate-500">
                Quản lý khu vực phục vụ, bố trí sơ đồ mặt bằng, dồn ghế và mã QR đặt món từng bàn
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("map")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                    viewMode === "map" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Map className="w-3.5 h-3.5" /> Sơ đồ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (isEditMode && hasUnsavedChanges) return;
                    setIsEditMode(false);
                    setViewMode("grid");
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                    viewMode === "grid" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" /> Danh sách
                </button>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowAreaModal(true)}
                disabled={isEditMode || overviewQuery.isLoading}
              >
                + Thêm khu vực
              </Button>
              <Button
                size="sm"
                onClick={() => setShowTableModal(true)}
                disabled={!activeArea || isEditMode || overviewQuery.isLoading}
              >
                + Thêm bàn mới
              </Button>
            </div>
          </div>

          {/* Area tabs */}
          <div className="flex flex-wrap items-center gap-2">
            {areas.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => handleSelectArea(a.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                  a.id === activeArea?.id
                    ? "bg-[var(--color-bg-primary,#0070f4)] text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {a.areaName} ({a.tables?.length ?? a.totalCount ?? 0})
              </button>
            ))}
            {activeArea && !isEditMode && (
              <button
                type="button"
                onClick={handleDeleteActiveArea}
                disabled={deleteAreaMut.isPending}
                title={`Xóa khu vực ${activeArea.areaName}`}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 transition-colors disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" /> Xóa khu vực
              </button>
            )}
          </div>

          {overviewQuery.isLoading ? (
            <p className="text-sm text-slate-500 py-8 text-center">Đang tải sơ đồ khu vực &amp; bàn...</p>
          ) : overviewQuery.isError && !overviewQuery.data ? (
            <p role="alert" className="text-sm text-red-700 py-8 text-center">Không tải được trạng thái bàn.</p>
          ) : areaTables.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-200 rounded-xl space-y-1">
              <p className="text-sm font-medium text-slate-700">
                {activeArea ? `Khu vực "${activeArea.areaName}" chưa có bàn nào.` : "Chưa có khu vực bàn ăn nào."}
              </p>
              <p className="text-xs text-slate-500">Hãy bấm &ldquo;+ Thêm khu vực&rdquo; rồi &ldquo;+ Thêm bàn mới&rdquo;.</p>
            </div>
          ) : viewMode === "map" ? (
            <div className="space-y-3">
              <FloorPlanToolbar
                isEditMode={isEditMode}
                canEdit={Boolean(activeArea)}
                hasUnsavedChanges={hasUnsavedChanges}
                changedCount={changedItems.length}
                isSaving={saveLayoutMut.isPending}
                snapGrid={snapGrid}
                zoom={zoom}
                selectedShape={selectedDraft?.shape}
                hasSelectedTable={Boolean(selectedTable)}
                onEnterEditMode={handleEnterEditMode}
                onCancelEditMode={handleCancelEditMode}
                onSaveLayout={() => saveLayoutMut.mutate()}
                onToggleSnapGrid={() => setSnapGrid((prev) => !prev)}
                onAutoArrange={handleAutoArrange}
                onRotateSelected={handleRotateSelected}
                onCycleShapeSelected={handleCycleShapeSelected}
                onZoomIn={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
                onZoomOut={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                onFitView={handleFitView}
              />

              <FloorPlanCanvas
                tables={areaTables}
                drafts={drafts}
                isEditMode={isEditMode}
                snapGrid={snapGrid}
                zoom={zoom}
                pan={pan}
                selectedTableId={selectedTable?.id ?? null}
                onPanChange={setPan}
                onZoomChange={setZoom}
                onSelectTable={setSelectedTableId}
                onMoveTable={handleMoveTable}
                onTransferChair={handleTransferChair}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {areaTables.map((tb) => {
                const isSelected = selectedTable?.id === tb.id;
                return (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => setSelectedTableId(tb.id)}
                    className={`p-4 rounded-[var(--radius-lg,12px)] text-left transition-all flex flex-col gap-2 ${
                      isSelected
                        ? "bg-[var(--color-bg-primary-soft,#eff6ff)] border-2 border-[var(--color-bg-primary,#0070f4)]"
                        : "bg-[var(--color-bg-canvas,#f8fafc)] border border-[var(--color-border-default,#e2e8f0)] hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="font-semibold text-base text-slate-900">{tb.tableName}</span>
                      <Badge
                        status={
                          tb.isLocked
                            ? "warning"
                            : tb.status === "OCCUPIED"
                              ? "success"
                              : tb.status === "RESERVED"
                                ? "info"
                                : "neutral"
                        }
                      >
                        {tableStatusLabel(tb)}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-600">
                      {tb.tableCode} • {tb.capacity} chỗ • {SHAPE_LABELS[tb.shape ?? "SQUARE"]}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right 1/3: Table Inspector & QR */}
        <div className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-5 h-fit">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">Chi tiết &amp; Mã QR Bàn</h3>
            {selectedTable && <Badge status="info">{selectedTable.areaName}</Badge>}
          </div>

          {selectedTable ? (
            <>
              {isEditMode && selectedDraft && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wide text-amber-900">
                      Thuộc tính sơ đồ (Bản nháp)
                    </span>
                    <span className="text-[11px] font-mono text-amber-800">
                      ({selectedDraft.posX}, {selectedDraft.posY})
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-700 font-medium">Số ghế ngồi</span>
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleAdjustSelectedCapacity(-1)}
                        disabled={selectedDraft.capacity <= 1 || selectedTable.status !== "AVAILABLE"}
                        className="h-7 w-7 rounded-lg border border-slate-300 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="min-w-[36px] text-center font-bold text-slate-900">
                        {selectedDraft.capacity}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAdjustSelectedCapacity(1)}
                        className="h-7 w-7 rounded-lg border border-slate-300 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-100"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-700 font-medium">Mẫu bàn</span>
                    <div className="inline-flex gap-1">
                      {SHAPE_CYCLE.map((shape) => (
                        <button
                          key={shape}
                          type="button"
                          onClick={() =>
                            setDrafts((prev) => ({
                              ...prev,
                              [selectedTable.id]: { ...prev[selectedTable.id], shape },
                            }))
                          }
                          className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                            selectedDraft.shape === shape
                              ? "bg-slate-900 text-white"
                              : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {SHAPE_LABELS[shape]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-700 font-medium">Góc xoay</span>
                    <button
                      type="button"
                      onClick={handleRotateSelected}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-800 font-semibold hover:bg-slate-100"
                    >
                      <RotateCw className="w-3 h-3" /> {selectedDraft.rotation}° (+45°)
                    </button>
                  </div>
                </div>
              )}

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 flex flex-col items-center gap-3 text-center">
                <div className="h-44 w-44 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-inner p-2">
                  {qrImageUrl ? (
                    <img
                      src={qrImageUrl}
                      alt={`Mã QR ${selectedTable.tableName}`}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <QrCode className="w-24 h-24 text-slate-300" />
                  )}
                </div>
                <div>
                  <p className="font-semibold text-slate-900">{selectedTable.tableName}</p>
                  <p className="text-xs font-mono text-slate-500">{selectedTable.tableCode}</p>
                </div>
                <p className="text-xs text-slate-500">
                  {qrQuery.isLoading
                    ? "Đang tạo mã QR..."
                    : qrImageUrl
                      ? "Quét mã QR để xem thực đơn & gọi món tại bàn"
                      : "Bấm làm mới để tải mã QR bàn"}
                </p>
              </div>

              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Sức chứa</span>
                  <span className="font-semibold text-slate-900">
                    {selectedDraft?.capacity ?? selectedTable.capacity} khách
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Trạng thái thao tác</span>
                  <span className="font-semibold text-slate-900">
                    {selectedTable.isLocked ? `Đang giữ bởi ${(selectedTable.lockedBy && names.get(selectedTable.lockedBy)) || "nhân viên chưa rõ tên"}` : "Sẵn sàng"}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <Button onClick={handlePrintQrSticker} disabled={!qrImageUrl} className="w-full">
                  <Printer className="w-4 h-4" /> In tem QR dán bàn
                </Button>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" onClick={handleDownloadQr} disabled={!qrImageUrl} className="w-full">
                    <Download className="w-4 h-4" /> Tải ảnh PNG
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => void handleCopyQrLink()}
                    disabled={!qrQuery.data?.qrUrl}
                    className="w-full"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-600" /> Đã sao chép
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" /> Sao chép link
                      </>
                    )}
                  </Button>
                </div>
                <Button variant="ghost" onClick={() => void qrQuery.refetch()} className="w-full">
                  <RefreshCw className="w-4 h-4" /> Làm mới mã QR
                </Button>
                <Button
                  variant="danger"
                  disabled={deleteTableMut.isPending || isEditMode}
                  onClick={() => deleteTableMut.mutate(selectedTable.id)}
                  className="w-full"
                >
                  <Trash2 className="w-4 h-4" /> Xóa bàn
                </Button>
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500">Chọn một bàn để xem chi tiết và mã QR.</p>
          )}
        </div>
      </div>

      {/* Add Area Modal */}
      {showAreaModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleAddArea} noValidate className="w-full max-w-sm bg-white rounded-2xl p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">Thêm khu vực mới</h3>
            <Input
              id="area-name"
              label="Tên khu vực"
              placeholder="Ví dụ: Tầng 1"
              value={newAreaName}
              error={areaNameError}
              onChange={(e) => {
                setNewAreaName(e.target.value);
                if (areaNameError) setAreaNameError(undefined);
              }}
              required
            />
            <Input
              id="area-code"
              label="Mã khu vực"
              value=""
              placeholder="Hệ thống tự động sinh (VD: KV-001)"
              readOnly
              className="bg-slate-100 text-slate-500 cursor-not-allowed"
            />
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setAreaNameError(undefined);
                  setShowAreaModal(false);
                }}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={createAreaMut.isPending}>
                {createAreaMut.isPending ? "Đang lưu..." : "Lưu khu vực"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Add Table Modal */}
      {showTableModal && activeArea && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleAddTable} noValidate className="w-full max-w-sm bg-white rounded-2xl p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">Thêm bàn vào {activeArea.areaName}</h3>
            <Input
              id="tb-name"
              label="Tên bàn"
              placeholder="Ví dụ: Bàn 01"
              value={newTableName}
              error={tableFieldErrors.name}
              onChange={(e) => {
                setNewTableName(e.target.value);
                if (tableFieldErrors.name) setTableFieldErrors((prev) => ({ ...prev, name: undefined }));
              }}
              required
            />
            <Input
              id="tb-code"
              label="Mã bàn"
              value=""
              placeholder="Hệ thống tự động sinh (VD: TB-001)"
              readOnly
              className="bg-slate-100 text-slate-500 cursor-not-allowed"
            />
            <Input
              id="tb-cap"
              label="Số chỗ ngồi"
              type="number"
              min={1}
              max={24}
              value={newTableCapacity}
              error={tableFieldErrors.capacity}
              onChange={(e) => {
                setNewTableCapacity(e.target.value);
                if (tableFieldErrors.capacity) setTableFieldErrors((prev) => ({ ...prev, capacity: undefined }));
              }}
              required
            />
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-700">Mẫu bàn</span>
              <div className="grid grid-cols-3 gap-2">
                {SHAPE_CYCLE.map((shape) => (
                  <button
                    key={shape}
                    type="button"
                    onClick={() => setNewTableShape(shape)}
                    className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                      newTableShape === shape
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {SHAPE_LABELS[shape]}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setTableFieldErrors({});
                  setShowTableModal(false);
                }}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={createTableMut.isPending}>
                {createTableMut.isPending ? "Đang tạo..." : "Tạo bàn"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
