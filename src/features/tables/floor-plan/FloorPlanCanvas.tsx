import { useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from "react";
import type { DiningTableResponse } from "@/features/tables/api/table-api";
import {
  computeTableGeometry,
  DEFAULT_GRID_SIZE,
  hitTestTable,
  snapToGrid,
  type TableDraftState,
} from "./geometry";
import { TableNode } from "./TableNode";

export interface FloorPlanCanvasProps {
  tables: DiningTableResponse[];
  drafts: Record<string, TableDraftState>;
  isEditMode: boolean;
  snapGrid: boolean;
  zoom: number;
  pan: { x: number; y: number };
  selectedTableId: string | null;
  showPosInfo?: boolean;
  heightClassName?: string;
  onPanChange: (next: { x: number; y: number }) => void;
  onZoomChange: (next: number) => void;
  onSelectTable: (tableId: string) => void;
  onMoveTable: (tableId: string, posX: number, posY: number) => void;
  onTransferChair: (sourceTableId: string, targetTableId: string) => void;
}

type InteractionState =
  | { type: "idle" }
  | {
      type: "pan";
      pointerId: number;
      startClientX: number;
      startClientY: number;
      originPanX: number;
      originPanY: number;
    }
  | {
      type: "drag-table";
      pointerId: number;
      tableId: string;
      startClientX: number;
      startClientY: number;
      originPosX: number;
      originPosY: number;
      hasMoved: boolean;
    }
  | {
      type: "drag-chair";
      pointerId: number;
      sourceTableId: string;
      canvasX: number;
      canvasY: number;
      hoveredTargetId: string | null;
    };

const DRAG_THRESHOLD_PX = 5;

export function FloorPlanCanvas({
  tables,
  drafts,
  isEditMode,
  snapGrid,
  zoom,
  pan,
  selectedTableId,
  showPosInfo = false,
  heightClassName = "h-[540px]",
  onPanChange,
  onZoomChange,
  onSelectTable,
  onMoveTable,
  onTransferChair,
}: FloorPlanCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [interaction, setInteraction] = useState<InteractionState>({ type: "idle" });

  function clientToCanvas(clientX: number, clientY: number) {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - pan.x) / zoom,
      y: (clientY - rect.top - pan.y) / zoom,
    };
  }

  function findDropTargetTable(canvasX: number, canvasY: number, sourceTableId: string): string | null {
    for (const tb of tables) {
      if (tb.id === sourceTableId) continue;
      const d = drafts[tb.id];
      if (!d) continue;
      const geom = computeTableGeometry(d.capacity, d.shape);
      if (hitTestTable(canvasX, canvasY, d.posX, d.posY, geom, d.rotation)) {
        return tb.id;
      }
    }
    return null;
  }

  function handleBackgroundPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setInteraction({
      type: "pan",
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originPanX: pan.x,
      originPanY: pan.y,
    });
  }

  function handleTablePointerDown(tableId: string, e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !isEditMode) return;
    e.stopPropagation();
    const d = drafts[tableId];
    if (!d) return;
    containerRef.current?.setPointerCapture(e.pointerId);
    setInteraction({
      type: "drag-table",
      pointerId: e.pointerId,
      tableId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originPosX: d.posX,
      originPosY: d.posY,
      hasMoved: false,
    });
  }

  function handleChairPointerDown(tableId: string, _chairIndex: number, e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !isEditMode) return;
    e.stopPropagation();
    const pos = clientToCanvas(e.clientX, e.clientY);
    containerRef.current?.setPointerCapture(e.pointerId);
    setInteraction({
      type: "drag-chair",
      pointerId: e.pointerId,
      sourceTableId: tableId,
      canvasX: pos.x,
      canvasY: pos.y,
      hoveredTargetId: null,
    });
  }

  function handlePointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (interaction.type === "idle") return;

    if (interaction.type === "pan") {
      const dx = e.clientX - interaction.startClientX;
      const dy = e.clientY - interaction.startClientY;
      onPanChange({
        x: interaction.originPanX + dx,
        y: interaction.originPanY + dy,
      });
      return;
    }

    if (interaction.type === "drag-table") {
      const rawDx = e.clientX - interaction.startClientX;
      const rawDy = e.clientY - interaction.startClientY;
      const movedEnough = interaction.hasMoved || Math.hypot(rawDx, rawDy) >= DRAG_THRESHOLD_PX;
      if (!movedEnough) return;

      if (!interaction.hasMoved) {
        setInteraction({ ...interaction, hasMoved: true });
      }

      const nextX = interaction.originPosX + rawDx / zoom;
      const nextY = interaction.originPosY + rawDy / zoom;
      const finalX = snapGrid ? snapToGrid(nextX, DEFAULT_GRID_SIZE) : Math.round(nextX);
      const finalY = snapGrid ? snapToGrid(nextY, DEFAULT_GRID_SIZE) : Math.round(nextY);
      onMoveTable(interaction.tableId, Math.max(40, finalX), Math.max(40, finalY));
      return;
    }

    if (interaction.type === "drag-chair") {
      const pos = clientToCanvas(e.clientX, e.clientY);
      const hovered = findDropTargetTable(pos.x, pos.y, interaction.sourceTableId);
      setInteraction({
        ...interaction,
        canvasX: pos.x,
        canvasY: pos.y,
        hoveredTargetId: hovered,
      });
    }
  }

  function handlePointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    if (interaction.type === "idle") return;
    if (containerRef.current?.hasPointerCapture(e.pointerId)) {
      containerRef.current.releasePointerCapture(e.pointerId);
    }

    if (interaction.type === "drag-table") {
      onSelectTable(interaction.tableId);
    } else if (interaction.type === "drag-chair" && interaction.hoveredTargetId) {
      onTransferChair(interaction.sourceTableId, interaction.hoveredTargetId);
      onSelectTable(interaction.hoveredTargetId);
    }

    setInteraction({ type: "idle" });
  }

  function handleWheel(e: ReactWheelEvent<HTMLDivElement>) {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    const nextZoom = Math.min(1.8, Math.max(0.5, Number((zoom + delta).toFixed(2))));
    onZoomChange(nextZoom);
  }

  const gridPixelSize = DEFAULT_GRID_SIZE * zoom;
  const cursorClass =
    interaction.type === "pan"
      ? "cursor-grabbing"
      : interaction.type === "drag-chair"
        ? "cursor-grabbing"
        : "cursor-grab";

  return (
    <div
      ref={containerRef}
      onPointerDown={handleBackgroundPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      style={{
        backgroundImage: isEditMode
          ? "radial-gradient(circle, rgba(100,116,139,0.28) 1px, transparent 1px)"
          : "radial-gradient(circle, rgba(148,163,184,0.2) 1px, transparent 1px)",
        backgroundSize: `${gridPixelSize}px ${gridPixelSize}px`,
        backgroundPosition: `${pan.x}px ${pan.y}px`,
      }}
      className={`relative w-full ${heightClassName} overflow-hidden rounded-2xl border ${
        isEditMode ? "border-amber-300 bg-slate-50/80 ring-2 ring-amber-200/60" : "border-slate-200 bg-slate-50/50"
      } select-none touch-none ${cursorClass}`}
    >
      {/* Transformed world layer */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: "0 0",
        }}
      >
        {tables.map((tb) => {
          const draft = drafts[tb.id];
          if (!draft) return null;

          const isDraggingThis = interaction.type === "drag-table" && interaction.tableId === tb.id && interaction.hasMoved;
          const isChairDropTarget = interaction.type === "drag-chair" && interaction.hoveredTargetId === tb.id;
          const isChairSource = interaction.type === "drag-chair" && interaction.sourceTableId === tb.id;

          return (
            <TableNode
              key={tb.id}
              table={tb}
              draft={draft}
              isEditMode={isEditMode}
              isSelected={selectedTableId === tb.id}
              isDragging={isDraggingThis}
              isChairDropTarget={isChairDropTarget}
              isChairSource={isChairSource}
              showPosInfo={showPosInfo}
              onSelect={onSelectTable}
              onTablePointerDown={handleTablePointerDown}
              onChairPointerDown={handleChairPointerDown}
            />
          );
        })}

        {/* Ghost chair following pointer during drag-chair */}
        {interaction.type === "drag-chair" && (
          <div
            style={{
              position: "absolute",
              left: interaction.canvasX,
              top: interaction.canvasY,
              transform: "translate(-50%, -50%)",
              zIndex: 60,
            }}
            className="pointer-events-none flex flex-col items-center gap-1"
          >
            <div className="w-7 h-4 rounded-t-md rounded-b-sm bg-emerald-500 border-2 border-emerald-800 shadow-lg scale-110">
              <div className="w-full h-1 bg-white/40 rounded-t-sm" />
            </div>
            <span className="rounded bg-slate-900/85 px-1.5 py-0.5 text-[10px] font-semibold text-white whitespace-nowrap shadow">
              {interaction.hoveredTargetId ? "Thả để gắn vào bàn" : "Kéo vào bàn đích"}
            </span>
          </div>
        )}
      </div>

      {/* Bottom hint pill */}
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-white/90 backdrop-blur border border-slate-200 px-3 py-1 text-[11px] font-medium text-slate-600 shadow-sm">
        {isEditMode
          ? "Kéo mặt bàn để di chuyển • Kéo ghế thả sang bàn khác để dồn ghế (tự căn chỉnh bàn) • Bấm Lưu sơ đồ khi xong"
          : "Giữ chuột nền để di chuyển sơ đồ • Ctrl + Cuộn để thu phóng • Bấm vào bàn để thao tác"}
      </div>
    </div>
  );
}
