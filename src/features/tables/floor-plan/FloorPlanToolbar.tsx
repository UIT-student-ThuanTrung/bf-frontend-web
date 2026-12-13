import {
  Check,
  Grid3X3,
  LayoutGrid,
  Maximize2,
  Pencil,
  RotateCw,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { TableShape } from "@/features/tables/api/table-api";
import { Button } from "@/shared/ui/Button";

export interface FloorPlanToolbarProps {
  isEditMode: boolean;
  canEdit: boolean;
  hasUnsavedChanges: boolean;
  changedCount: number;
  isSaving: boolean;
  snapGrid: boolean;
  zoom: number;
  selectedShape?: TableShape;
  hasSelectedTable: boolean;
  onEnterEditMode: () => void;
  onCancelEditMode: () => void;
  onSaveLayout: () => void;
  onToggleSnapGrid: () => void;
  onAutoArrange: () => void;
  onRotateSelected: () => void;
  onCycleShapeSelected: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitView: () => void;
}

const SHAPE_LABELS: Record<TableShape, string> = {
  SQUARE: "Vuông",
  RECTANGLE: "Chữ nhật",
  ROUND: "Tròn",
};

export function FloorPlanToolbar({
  isEditMode,
  canEdit,
  hasUnsavedChanges,
  changedCount,
  isSaving,
  snapGrid,
  zoom,
  selectedShape,
  hasSelectedTable,
  onEnterEditMode,
  onCancelEditMode,
  onSaveLayout,
  onToggleSnapGrid,
  onAutoArrange,
  onRotateSelected,
  onCycleShapeSelected,
  onZoomIn,
  onZoomOut,
  onFitView,
}: FloorPlanToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
      {/* Left: Edit Mode controls */}
      <div className="flex flex-wrap items-center gap-2">
        {!isEditMode ? (
          canEdit && (
            <Button size="sm" variant="secondary" onClick={onEnterEditMode}>
              <Pencil className="w-3.5 h-3.5" /> Chỉnh sửa sơ đồ
            </Button>
          )
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 px-2.5 py-1 text-xs font-semibold">
              <Pencil className="w-3 h-3" /> Đang chỉnh sửa
              {changedCount > 0 && <span className="text-amber-900">({changedCount} bàn thay đổi)</span>}
            </span>

            <Button
              size="sm"
              variant="secondary"
              disabled={!hasSelectedTable}
              onClick={onRotateSelected}
              title="Xoay bàn đang chọn 45°"
            >
              <RotateCw className="w-3.5 h-3.5" /> Xoay 45°
            </Button>

            <Button
              size="sm"
              variant="secondary"
              disabled={!hasSelectedTable}
              onClick={onCycleShapeSelected}
              title="Đổi mẫu bàn đang chọn"
            >
              Mẫu: {selectedShape ? SHAPE_LABELS[selectedShape] : "—"}
            </Button>

            <Button
              size="sm"
              variant={snapGrid ? "primary" : "secondary"}
              onClick={onToggleSnapGrid}
              title="Bật/tắt tự động bắt lưới"
            >
              <Grid3X3 className="w-3.5 h-3.5" /> Lưới
            </Button>

            <Button size="sm" variant="secondary" onClick={onAutoArrange} title="Xếp gọn toàn bộ bàn theo hàng">
              <LayoutGrid className="w-3.5 h-3.5" /> Xếp gọn
            </Button>
          </>
        )}
      </div>

      {/* Right: Zoom & Save/Cancel */}
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
          <button
            type="button"
            onClick={onZoomOut}
            className="px-2 py-1.5 text-slate-600 hover:bg-slate-100 transition-colors"
            title="Thu nhỏ"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="px-2 text-xs font-semibold text-slate-700 min-w-[46px] text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={onZoomIn}
            className="px-2 py-1.5 text-slate-600 hover:bg-slate-100 transition-colors"
            title="Phóng to"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onFitView}
            className="px-2 py-1.5 text-slate-600 hover:bg-slate-100 border-l border-slate-200 transition-colors"
            title="Căn vừa khung hình"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {isEditMode && (
          <>
            <Button size="sm" variant="secondary" onClick={onCancelEditMode} disabled={isSaving}>
              <Undo2 className="w-3.5 h-3.5" /> Hủy
            </Button>
            <Button size="sm" onClick={onSaveLayout} disabled={!hasUnsavedChanges || isSaving}>
              <Check className="w-3.5 h-3.5" /> {isSaving ? "Đang lưu..." : "Lưu sơ đồ"}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
