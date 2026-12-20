import { businessLabel } from "@/shared/lib/business-labels";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { DiningTableResponse } from "@/features/tables/api/table-api";
import { computeTableGeometry, type TableDraftState } from "./geometry";
import { formatVnd } from "@/shared/lib/format";
import { tableStatusLabel } from "../table-status";

export interface TableNodeProps {
  table: DiningTableResponse;
  draft: TableDraftState;
  isEditMode: boolean;
  isSelected: boolean;
  isDragging: boolean;
  isChairDropTarget: boolean;
  isChairSource: boolean;
  showPosInfo?: boolean;
  onSelect: (tableId: string) => void;
  onTablePointerDown: (tableId: string, e: ReactPointerEvent<HTMLDivElement>) => void;
  onChairPointerDown: (tableId: string, chairIndex: number, e: ReactPointerEvent<HTMLDivElement>) => void;
}

function getStatusPalette(table: DiningTableResponse) {
  if (table.isLocked) {
    return {
      topBg: "from-amber-500 to-amber-600",
      topBorder: "border-amber-700",
      chairBg: "bg-amber-600 border-amber-800",
      badgeBg: "bg-amber-900/40",
    };
  }
  if (table.status === "OCCUPIED" || table.status === "BILLING") {
    return {
      topBg: "from-emerald-500 to-emerald-600",
      topBorder: "border-emerald-700",
      chairBg: "bg-emerald-600 border-emerald-800",
      badgeBg: "bg-emerald-950/35",
    };
  }
  if (table.status === "RESERVED") {
    return {
      topBg: "from-indigo-500 to-indigo-600",
      topBorder: "border-indigo-700",
      chairBg: "bg-indigo-600 border-indigo-800",
      badgeBg: "bg-indigo-950/35",
    };
  }
  return {
    topBg: "from-sky-500 to-blue-600",
    topBorder: "border-blue-800",
    chairBg: "bg-sky-700 border-blue-900",
    badgeBg: "bg-blue-950/30",
  };
}

export function TableNode({
  table,
  draft,
  isEditMode,
  isSelected,
  isDragging,
  isChairDropTarget,
  isChairSource,
  showPosInfo = false,
  onSelect,
  onTablePointerDown,
  onChairPointerDown,
}: TableNodeProps) {
  const geometry = computeTableGeometry(draft.capacity, draft.shape);
  const palette = getStatusPalette(table);

  const isServiceActive = table.status !== "AVAILABLE";
  const canDragChairOut = isEditMode && !isServiceActive && draft.capacity > 1;
  const chairBlockedTitle = isServiceActive
    ? `Không thể kéo ghế khi bàn ở trạng thái ${businessLabel(table.status)}`
    : draft.capacity <= 1
      ? "Bàn cần tối thiểu 1 ghế"
      : "Giữ chuột kéo ghế sang bàn khác";

  const isRound = draft.shape === "ROUND";

  return (
    <div
      style={{
        position: "absolute",
        left: draft.posX,
        top: draft.posY,
        transform: `translate(-50%, -50%) rotate(${draft.rotation}deg)`,
        zIndex: isDragging ? 40 : isChairDropTarget ? 35 : isSelected ? 20 : 10,
        transition: isDragging ? "none" : "transform 180ms ease, left 180ms ease, top 180ms ease",
      }}
      className="select-none touch-none"
    >
      {/* Drop target glow ring */}
      {isChairDropTarget && (
        <div
          style={{
            width: geometry.width + 44,
            height: geometry.height + 44,
            borderRadius: isRound ? "9999px" : "24px",
          }}
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 border-2 border-dashed border-emerald-500 bg-emerald-400/15 animate-pulse"
        />
      )}

      {/* Chairs rendered around the perimeter */}
      {geometry.chairs.map((chair) => (
        <div
          key={chair.index}
          title={isEditMode ? chairBlockedTitle : undefined}
          onPointerDown={(e) => {
            if (!isEditMode) return;
            e.stopPropagation();
            if (!canDragChairOut) return;
            onChairPointerDown(table.id, chair.index, e);
          }}
          style={{
            position: "absolute",
            left: `calc(50% + ${chair.x}px)`,
            top: `calc(50% + ${chair.y}px)`,
            transform: `translate(-50%, -50%) rotate(${chair.angle}deg)`,
            transition: isDragging ? "none" : "left 200ms ease, top 200ms ease, transform 200ms ease",
          }}
          className={`w-6 h-3.5 rounded-t-md rounded-b-sm border shadow-sm ${palette.chairBg} ${
            isEditMode
              ? canDragChairOut
                ? "cursor-grab hover:scale-125 hover:brightness-110 active:cursor-grabbing"
                : "cursor-not-allowed opacity-75"
              : "pointer-events-none"
          } ${isChairSource ? "opacity-80" : ""}`}
        >
          {/* Chair backrest accent */}
          <div className="w-full h-1 bg-white/30 rounded-t-sm" />
        </div>
      ))}

      {/* Tabletop */}
      <div
        onPointerDown={(e) => {
          if (isEditMode) {
            onTablePointerDown(table.id, e);
          } else {
            e.stopPropagation();
          }
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (!isEditMode) {
            onSelect(table.id);
          }
        }}
        style={{
          width: geometry.width,
          height: geometry.height,
          borderRadius: isRound ? "9999px" : "14px",
          transition: isDragging ? "none" : "width 200ms ease, height 200ms ease, border-radius 200ms ease",
        }}
        className={`relative flex flex-col items-center justify-center bg-gradient-to-br ${palette.topBg} border-2 ${
          isSelected
            ? "border-slate-900 ring-4 ring-blue-500/35 shadow-lg"
            : `${palette.topBorder} shadow-md hover:brightness-105`
        } ${isEditMode ? (isDragging ? "cursor-grabbing shadow-xl" : "cursor-grab") : "cursor-pointer"}`}
      >
        {/* Upright label container (counter-rotated so text is always horizontal) */}
        <div
          style={{ transform: `rotate(${-draft.rotation}deg)` }}
          className="flex flex-col items-center justify-center text-center px-1.5 pointer-events-none"
        >
          <span className="text-xs font-extrabold text-white drop-shadow-sm leading-tight max-w-[84px] truncate">
            {table.tableName}
          </span>
          <span className={`mt-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-semibold text-white/95 ${palette.badgeBg}`}>
            {draft.capacity} ghế
          </span>
          {!isEditMode && <span className="text-[10px] font-semibold leading-tight text-white">{tableStatusLabel(table)}</span>}
          {showPosInfo && (table.status === "OCCUPIED" || table.status === "BILLING") && (
            <span className="mt-0.5 text-[10px] font-bold text-white bg-black/25 px-1.5 rounded">
              {table.currentAmount ? formatVnd(table.currentAmount) : `${table.occupiedMinutes ?? 0}p`}
            </span>
          )}
        </div>
      </div>

      {/* Drop target preview badge */}
      {isChairDropTarget && (
        <div
          style={{
            transform: `translate(-50%, 0) rotate(${-draft.rotation}deg)`,
            top: -(geometry.height / 2 + 34),
          }}
          className="pointer-events-none absolute left-1/2 whitespace-nowrap rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-md"
        >
          +1 ghế ({draft.capacity} → {draft.capacity + 1})
        </div>
      )}
    </div>
  );
}
