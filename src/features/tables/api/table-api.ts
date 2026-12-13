import { apiClient } from "@/shared/api/client";

export type BackendTableStatus = "AVAILABLE" | "OCCUPIED" | "BILLING" | "RESERVED" | "CLEANING" | "INACTIVE";
export type TableShape = "SQUARE" | "RECTANGLE" | "ROUND";

export interface DiningTableResponse {
  id: string;
  tenantId: string;
  branchId: string;
  areaId: string;
  areaName: string;
  tableCode: string;
  tableName: string;
  capacity: number;
  posX?: number | null;
  posY?: number | null;
  shape?: TableShape | null;
  rotation?: number | null;
  status: BackendTableStatus;
  currentOrderId?: string | null;
  currentOrderCode?: string | null;
  currentAmount?: number | null;
  occupiedAt?: string | null;
  occupiedMinutes?: number | null;
  isLocked?: boolean | null;
  lockedBy?: string | null;
  version?: number;
}

export interface AreaResponse {
  id: string;
  tenantId: string;
  branchId: string;
  areaCode: string;
  areaName: string;
  sortOrder?: number | null;
  availableCount?: number;
  totalCount?: number;
  tables: DiningTableResponse[];
}

export interface TableOverviewResponse {
  tenantId: string;
  branchId: string;
  totalTables: number;
  availableCount: number;
  occupiedCount: number;
  billingCount: number;
  reservedCount: number;
  areas: AreaResponse[];
}

export interface TableQrResponse {
  tableId: string;
  tenantId: string;
  branchId: string;
  tableCode: string;
  tableName: string;
  qrUrl: string;
  qrPayload: string;
}

export interface CreateAreaRequest {
  areaCode?: string;
  areaName: string;
  sortOrder?: number;
}

export interface CreateTableRequest {
  areaId: string;
  tableCode?: string;
  tableName: string;
  capacity: number;
  posX?: number;
  posY?: number;
  shape?: TableShape;
  rotation?: number;
}

export interface TablePositionItem {
  tableId: string;
  posX: number;
  posY: number;
  capacity?: number;
  shape?: TableShape;
  rotation?: number;
}

export interface UpdateTablePositionsRequest {
  positions: TablePositionItem[];
}

export function getTableOverview(branchId?: string): Promise<TableOverviewResponse> {
  return apiClient<TableOverviewResponse>("/api/v1/tables/overview", { params: { branchId } });
}

export function listAreas(branchId?: string): Promise<AreaResponse[]> {
  return apiClient<AreaResponse[]>("/api/v1/areas", { params: { branchId } });
}

export function createArea(body: CreateAreaRequest, branchId?: string): Promise<AreaResponse> {
  return apiClient<AreaResponse>("/api/v1/areas", { method: "POST", body, params: { branchId } });
}

export function deleteArea(id: string, branchId?: string): Promise<void> {
  return apiClient<void>(`/api/v1/areas/${id}`, { method: "DELETE", params: { branchId } });
}

export function createTable(body: CreateTableRequest, branchId?: string): Promise<DiningTableResponse> {
  return apiClient<DiningTableResponse>("/api/v1/tables", { method: "POST", body, params: { branchId } });
}

export function deleteTable(id: string, branchId?: string): Promise<void> {
  return apiClient<void>(`/api/v1/tables/${id}`, { method: "DELETE", params: { branchId } });
}

export function updateTableLayout(
  body: UpdateTablePositionsRequest,
  branchId?: string,
): Promise<DiningTableResponse[]> {
  return apiClient<DiningTableResponse[]>("/api/v1/tables/layout", {
    method: "PATCH",
    body,
    params: { branchId },
  });
}

export function getTableQr(tableId: string, branchId?: string): Promise<TableQrResponse> {
  return apiClient<TableQrResponse>(`/api/v1/tables/${tableId}/qr`, { params: { branchId } });
}

export function lockTable(tableId: string, lockedBy?: string): Promise<{ locked: boolean; message: string }> {
  return apiClient(`/api/v1/tables/${tableId}/lock`, { method: "POST", body: { lockedBy } });
}

export function unlockTable(tableId: string): Promise<void> {
  return apiClient<void>(`/api/v1/tables/${tableId}/lock`, { method: "DELETE" });
}
