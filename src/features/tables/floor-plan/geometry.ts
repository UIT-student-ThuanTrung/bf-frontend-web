import type { DiningTableResponse, TableShape } from "@/features/tables/api/table-api";

export interface ChairPlacement {
  index: number;
  x: number;
  y: number;
  /** Degrees clockwise; 0 = backrest on top (facing downward toward table center). */
  angle: number;
}

export interface TableGeometry {
  width: number;
  height: number;
  radius?: number;
  hitHalfWidth: number;
  hitHalfHeight: number;
  chairs: ChairPlacement[];
}

export interface TableDraftState {
  id: string;
  posX: number;
  posY: number;
  capacity: number;
  shape: TableShape;
  rotation: number;
}

export const CHAIR_OFFSET = 12;
export const HIT_PADDING = 26;
export const DEFAULT_GRID_SIZE = 16;

export function normalizeRotation(deg: number): number {
  const mod = Math.round(deg) % 360;
  return mod < 0 ? mod + 360 : mod;
}

export function snapToGrid(value: number, gridSize = DEFAULT_GRID_SIZE): number {
  if (gridSize <= 1) return Math.round(value);
  return Math.round(value / gridSize) * gridSize;
}

export function computeTableGeometry(capacity: number, shape: TableShape = "SQUARE"): TableGeometry {
  const cap = Math.max(1, Math.min(24, Math.round(capacity || 1)));

  if (shape === "ROUND") {
    const radius = Math.max(42, Math.round(30 + cap * 3.8));
    const chairDist = radius + CHAIR_OFFSET;
    const chairs: ChairPlacement[] = [];
    for (let i = 0; i < cap; i++) {
      const theta = (i * 2 * Math.PI) / cap - Math.PI / 2;
      const x = Math.cos(theta) * chairDist;
      const y = Math.sin(theta) * chairDist;
      const angle = normalizeRotation((theta * 180) / Math.PI + 90);
      chairs.push({ index: i, x, y, angle });
    }
    return {
      width: radius * 2,
      height: radius * 2,
      radius,
      hitHalfWidth: radius + HIT_PADDING,
      hitHalfHeight: radius + HIT_PADDING,
      chairs,
    };
  }

  let width = 96;
  let height = 96;
  let topCount = 0;
  let bottomCount = 0;
  let leftCount = 0;
  let rightCount = 0;

  if (cap === 1) {
    width = 84;
    height = 74;
    topCount = 1;
  } else if (cap === 2) {
    width = 84;
    height = 74;
    topCount = 1;
    bottomCount = 1;
  } else if (cap === 3) {
    width = 96;
    height = 88;
    topCount = 1;
    bottomCount = 1;
    leftCount = 1;
  } else if (cap === 4) {
    if (shape === "RECTANGLE") {
      width = 120;
      height = 84;
      topCount = 2;
      bottomCount = 2;
    } else {
      width = 96;
      height = 96;
      topCount = 1;
      bottomCount = 1;
      leftCount = 1;
      rightCount = 1;
    }
  } else {
    leftCount = 1;
    rightCount = 1;
    const remaining = cap - 2;
    topCount = Math.ceil(remaining / 2);
    bottomCount = Math.floor(remaining / 2);
    const maxLongSide = Math.max(topCount, bottomCount);
    width = Math.max(116, maxLongSide * 40 + 36);
    height = 92;
  }

  const chairs: ChairPlacement[] = [];
  let idx = 0;

  for (let i = 0; i < topCount; i++) {
    const x = -width / 2 + ((i + 1) * width) / (topCount + 1);
    chairs.push({ index: idx++, x, y: -height / 2 - CHAIR_OFFSET, angle: 0 });
  }
  for (let i = 0; i < bottomCount; i++) {
    const x = -width / 2 + ((i + 1) * width) / (bottomCount + 1);
    chairs.push({ index: idx++, x, y: height / 2 + CHAIR_OFFSET, angle: 180 });
  }
  for (let i = 0; i < leftCount; i++) {
    const y = -height / 2 + ((i + 1) * height) / (leftCount + 1);
    chairs.push({ index: idx++, x: -width / 2 - CHAIR_OFFSET, y, angle: 270 });
  }
  for (let i = 0; i < rightCount; i++) {
    const y = -height / 2 + ((i + 1) * height) / (rightCount + 1);
    chairs.push({ index: idx++, x: width / 2 + CHAIR_OFFSET, y, angle: 90 });
  }

  return {
    width,
    height,
    hitHalfWidth: width / 2 + HIT_PADDING,
    hitHalfHeight: height / 2 + HIT_PADDING,
    chairs,
  };
}

export function hitTestTable(
  pointX: number,
  pointY: number,
  centerX: number,
  centerY: number,
  geometry: TableGeometry,
  rotationDeg: number,
): boolean {
  const dx = pointX - centerX;
  const dy = pointY - centerY;
  const rad = (-rotationDeg * Math.PI) / 180;
  const localX = dx * Math.cos(rad) - dy * Math.sin(rad);
  const localY = dx * Math.sin(rad) + dy * Math.cos(rad);

  if (geometry.radius !== undefined) {
    const maxR = geometry.radius + HIT_PADDING;
    return localX * localX + localY * localY <= maxR * maxR;
  }

  return Math.abs(localX) <= geometry.hitHalfWidth && Math.abs(localY) <= geometry.hitHalfHeight;
}

export function buildInitialDraftMap(tables: DiningTableResponse[]): Record<string, TableDraftState> {
  const result: Record<string, TableDraftState> = {};
  const allUnpositioned =
    tables.length > 1 && tables.every((t) => (t.posX ?? 0) === 0 && (t.posY ?? 0) === 0);

  tables.forEach((t, index) => {
    const col = index % 4;
    const row = Math.floor(index / 4);
    const fallbackX = 128 + col * 208;
    const fallbackY = 128 + row * 176;
    const hasPos = !allUnpositioned && ((t.posX ?? 0) !== 0 || (t.posY ?? 0) !== 0);

    result[t.id] = {
      id: t.id,
      posX: hasPos ? (t.posX ?? fallbackX) : fallbackX,
      posY: hasPos ? (t.posY ?? fallbackY) : fallbackY,
      capacity: Math.max(1, t.capacity || 4),
      shape: t.shape ?? "SQUARE",
      rotation: normalizeRotation(t.rotation ?? 0),
    };
  });

  return result;
}

export function autoArrangeDraftMap(
  tables: DiningTableResponse[],
  currentDrafts: Record<string, TableDraftState>,
): Record<string, TableDraftState> {
  const next: Record<string, TableDraftState> = {};
  tables.forEach((t, index) => {
    const existing = currentDrafts[t.id];
    const col = index % 4;
    const row = Math.floor(index / 4);
    next[t.id] = {
      id: t.id,
      posX: 128 + col * 224,
      posY: 128 + row * 192,
      capacity: existing?.capacity ?? Math.max(1, t.capacity || 4),
      shape: existing?.shape ?? t.shape ?? "SQUARE",
      rotation: existing?.rotation ?? normalizeRotation(t.rotation ?? 0),
    };
  });
  return next;
}
