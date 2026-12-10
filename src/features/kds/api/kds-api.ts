import { apiClient } from "@/shared/api/client";

export interface KitchenStation {
  id: string;
  code: string;
  name: string;
  printerName: string;
  fallbackPrinter: string;
  mappedCategories: string[];
  assignedStaff: string[];
  online: boolean;
}

export interface KdsMenuItemAvailability {
  productId: string;
  productCode: string;
  name: string;
  stationName: string;
  status: "ACTIVE" | "OUT_OF_STOCK";
  updatedNote?: string;
}

export function listKitchenStations(): Promise<KitchenStation[]> {
  return apiClient<KitchenStation[]>("/api/v1/kitchen/stations");
}

export function sendKdsHeartbeat(stationId: string): Promise<{ ok: boolean; fallbackPrintActive: boolean }> {
  return apiClient<{ ok: boolean; fallbackPrintActive: boolean }>("/api/v1/kds/heartbeat", {
    method: "POST",
    body: { stationId },
  });
}

export function syncKdsTickets(stationId: string): Promise<unknown[]> {
  return apiClient<unknown[]>("/api/v1/kds/tickets", { params: { stationId } });
}

export function acknowledgeKdsAlert(ticketId: string): Promise<void> {
  return apiClient<void>(`/api/v1/kds/tickets/${ticketId}/acknowledge-alert`, { method: "POST" });
}

export function updateKdsItemStatus(
  itemId: string,
  status: "COOKING" | "DONE" | "SERVED",
): Promise<{ itemId: string; status: string; prepDurationSeconds?: number }> {
  return apiClient(`/api/v1/kds/items/${itemId}/status`, { method: "PATCH", body: { status } });
}

export function undoKdsItemStatus(itemId: string): Promise<{ itemId: string; status: string }> {
  return apiClient(`/api/v1/kds/items/${itemId}/undo`, { method: "POST" });
}

export function toggleKdsProductAvailability(
  productId: string,
  status: "ACTIVE" | "OUT_OF_STOCK",
): Promise<KdsMenuItemAvailability> {
  return apiClient<KdsMenuItemAvailability>(`/api/v1/kds/products/${productId}/availability`, {
    method: "PATCH",
    body: { status },
  });
}
