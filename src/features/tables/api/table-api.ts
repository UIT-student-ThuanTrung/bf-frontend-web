import { apiClient } from "@/shared/api/client";
import type { TableTileState } from "@/shared/ui/TableTile";

export interface TableZone {
  id: string;
  name: string;
  sortOrder: number;
}

export interface ManagedTable {
  id: string;
  zoneId: string;
  zoneName: string;
  name: string;
  capacity: number;
  status: TableTileState;
  qrToken: string;
  lockedBy?: string;
  occupiedMinutes?: number;
  currentTotal?: number;
}

export function listZones(): Promise<TableZone[]> {
  return apiClient<TableZone[]>("/api/v1/tables/zones");
}

export function createZone(name: string): Promise<TableZone> {
  return apiClient<TableZone>("/api/v1/tables/zones", { method: "POST", body: { name } });
}

export function listTables(zoneId?: string): Promise<ManagedTable[]> {
  return apiClient<ManagedTable[]>("/api/v1/tables", { params: { zoneId } });
}

export function createTable(body: { zoneId: string; name: string; capacity: number }): Promise<ManagedTable> {
  return apiClient<ManagedTable>("/api/v1/tables", { method: "POST", body });
}

export function regenerateTableQr(tableId: string): Promise<{ qrToken: string; qrUrl: string }> {
  return apiClient<{ qrToken: string; qrUrl: string }>(`/api/v1/tables/${tableId}/qr/regenerate`, {
    method: "POST",
  });
}

export function acquireTableSoftLock(tableId: string): Promise<{ locked: boolean; lockedBy: string }> {
  return apiClient<{ locked: boolean; lockedBy: string }>(`/api/v1/tables/${tableId}/lock`, { method: "POST" });
}

export function releaseTableSoftLock(tableId: string): Promise<void> {
  return apiClient<void>(`/api/v1/tables/${tableId}/lock`, { method: "DELETE" });
}
