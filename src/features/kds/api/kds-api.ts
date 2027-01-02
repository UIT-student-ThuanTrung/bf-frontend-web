import type { components } from "@/shared/api/generated/schema";
import { apiClient } from "@/shared/api/client";

export type PrinterRole = "CASHIER_RECEIPT" | "KITCHEN" | "BAR" | "CUP_LABEL";
export type PrinterConnectionType = "LAN" | "USB" | "BLUETOOTH";
export type PaperWidth = "MM_58" | "MM_80" | "LABEL_40X30" | "LABEL_50X30";
export type PrinterProtocol = "ESC_POS" | "TSPL" | "ZPL" | "HTML";

export type ServiceMode = "KDS" | "PRINTER" | "MANUAL";
export interface PrepAreaResponse {
  serviceMode?: ServiceMode;
  id: string;
  tenantId: string;
  branchId: string;
  areaCode: string;
  areaName: string;
  printerId?: string | null;
  printerName?: string | null;
  printerIp?: string | null;
  printerPort?: number | null;
  kdsDeviceId?: string | null;
  isDefault?: boolean;
  isActive?: boolean;
  sortOrder?: number;
  mappingCount?: number;
}

export interface CreatePrepAreaRequest {
  serviceMode?: ServiceMode;
  areaCode?: string;
  areaName: string;
  printerId?: string;
  printerName?: string;
  printerIp?: string;
  printerPort?: number;
  kdsDeviceId?: string;
  isDefault?: boolean;
  sortOrder?: number;
}

export interface UpdatePrepAreaRequest {
  serviceMode?: ServiceMode;
  areaCode?: string;
  areaName?: string;
  printerId?: string;
  clearPrinter?: boolean;
  printerName?: string;
  printerIp?: string;
  printerPort?: number;
  kdsDeviceId?: string;
  isDefault?: boolean;
  isActive?: boolean;
  sortOrder?: number;
}

export type PrepTargetType = "CATEGORY" | "PRODUCT";

export interface PrepAreaMappingResponse {
  id: string;
  tenantId: string;
  branchId: string;
  prepAreaId: string;
  prepAreaName: string;
  targetType: PrepTargetType;
  targetId: string;
  priority?: number | null;
  createdAt?: string | null;
}

export interface AssignMappingRequest {
  targetType: PrepTargetType;
  targetIds: string[];
  priority?: number;
}

export interface AssignStaffRequest {
  userId: string;
  prepAreaIds: string[];
}

export interface StaffAssignmentResponse {
  id: string;
  tenantId: string;
  branchId: string;
  userId: string;
  prepAreaId: string;
  prepAreaCode: string;
  prepAreaName: string;
  createdAt?: string | null;
}

export interface BranchPrinterResponse {
  id: string;
  name: string;
  role: PrinterRole;
  prepAreaId?: string | null;
  connectionType: PrinterConnectionType;
  ipAddress?: string | null;
  port?: number | null;
  deviceIdentifier?: string | null;
  paperWidth?: PaperWidth | null;
  commandProtocol?: PrinterProtocol | null;
  cashDrawerEnabled: boolean;
  defaultCopies: number;
  fallbackPrinterId?: string | null;
  autoFailover: boolean;
  healthStatus?: string | null;
  lastErrorMessage?: string | null;
  active: boolean;
}

export interface CreateBranchPrinterRequest {
  name: string;
  role: PrinterRole;
  prepAreaId?: string | null;
  connectionType: PrinterConnectionType;
  ipAddress?: string | null;
  port?: number | null;
  deviceIdentifier?: string | null;
  paperWidth?: PaperWidth;
  commandProtocol?: PrinterProtocol;
  cashDrawerEnabled?: boolean;
  defaultCopies?: number;
  fallbackPrinterId?: string | null;
  autoFailover?: boolean;
}

export interface PrintAuditLogResponse {
  id: string;
  printerId?: string | null;
  action: string;
  documentType?: string;
  actorName?: string;
  reason?: string;
  createdAt?: string;
}

export interface PrintQueueJob {
  id: string;
  documentType: string;
  printerId?: string | null;
  printerName?: string | null;
  status: string;
  createdAt: string;
}

export function listPrintJobs(branchId: string, signal: AbortSignal) {
  return apiClient<PrintQueueJob[]>("/api/v1/print/jobs", { params: { branchId }, signal, cache: "no-store" });
}

export type BackendKitchenItemStatus = "QUEUED" | "IN_PROGRESS" | "DONE" | "SERVED" | "CANCELLED";

export interface KitchenTicketItemResponse {
  serviceMode?: ServiceMode;
  servingTableName?: string | null;
  id: string;
  ticketId: string;
  orderId: string;
  productName: string;
  variantName?: string | null;
  quantity: number;
  optionsSummary?: string | null;
  note?: string | null;
  status: BackendKitchenItemStatus;
  cancelReason?: string | null;
  modified?: boolean;
  modificationSummary?: string | null;
  alertAcknowledgedAt?: string | null;
  servedAt?: string | null;
  cancelledAt?: string | null;
  prepDurationSeconds?: number | null;
  canUndo?: boolean;
}

type KitchenSource = Pick<components["schemas"]["Kitchen_KitchenTicketResponse"], "queueNo" | "orderType">;

export function ticketLocation(ticket: KitchenSource & { tableName?: string | null }) {
  if (ticket.orderType !== "TAKEAWAY") return ticket.tableName ?? "Mang về";
  const no = ticket.queueNo;
  return typeof no === "string" && /^\d{3,10}$/.test(no) ? "Mang đi #" + no : "Mang đi";
}

export interface KitchenTicketResponse extends KitchenSource {
  id: string;
  prepAreaId: string;
  prepAreaName: string;
  ticketNumber: string;
  orderCode: string;
  sequenceNo?: number;
  fallbackPrintTriggered?: boolean;
  hasUnacknowledgedAlert?: boolean;
  tableName?: string | null;
  status: string;
  receivedAt?: string;
  items: KitchenTicketItemResponse[];
}

export interface PrepAreaDishStatusResponse {
  productId: string;
  productCode?: string;
  productName: string;
  /** Jackson serializes Lombok `boolean isAvailable` as `available`; keep both for compatibility. */
  available?: boolean;
  isAvailable?: boolean;
  unavailableReason?: string | null;
  reasonDetail?: string | null;
  availableAgainAt?: string | null;
}

export function isDishAvailable(dish: Pick<PrepAreaDishStatusResponse, "available" | "isAvailable">): boolean {
  if (typeof dish.available === "boolean") return dish.available;
  if (typeof dish.isAvailable === "boolean") return dish.isAvailable;
  return true;
}

// Prep Areas (US-39)
export function listPrepAreas(branchId?: string): Promise<PrepAreaResponse[]> {
  return apiClient<PrepAreaResponse[]>("/api/v1/kitchen/prep-areas", { params: { branchId } });
}

export function listMyStations(branchId?: string): Promise<PrepAreaResponse[]> {
  return apiClient<PrepAreaResponse[]>("/api/v1/kitchen/prep-areas/my-stations", { params: { branchId } });
}

export function createPrepArea(body: CreatePrepAreaRequest, branchId?: string): Promise<PrepAreaResponse> {
  return apiClient<PrepAreaResponse>("/api/v1/kitchen/prep-areas", { method: "POST", body, params: { branchId } });
}

export function updatePrepArea(
  id: string,
  body: UpdatePrepAreaRequest,
  branchId?: string,
): Promise<PrepAreaResponse> {
  return apiClient<PrepAreaResponse>(`/api/v1/kitchen/prep-areas/${id}`, {
    method: "PUT",
    body,
    params: { branchId },
  });
}

export function deletePrepArea(id: string, branchId?: string): Promise<void> {
  return apiClient<void>(`/api/v1/kitchen/prep-areas/${id}`, { method: "DELETE", params: { branchId } });
}

export function listPrepAreaMappings(prepAreaId: string, branchId?: string): Promise<PrepAreaMappingResponse[]> {
  return apiClient<PrepAreaMappingResponse[]>(`/api/v1/kitchen/prep-areas/${prepAreaId}/mappings`, {
    params: { branchId },
  });
}

export function assignPrepAreaMappings(
  prepAreaId: string,
  body: AssignMappingRequest,
  branchId?: string,
): Promise<PrepAreaMappingResponse[]> {
  return apiClient<PrepAreaMappingResponse[]>(`/api/v1/kitchen/prep-areas/${prepAreaId}/mappings`, {
    method: "POST",
    body,
    params: { branchId },
  });
}

export function deletePrepAreaMapping(prepAreaId: string, mappingId: string, branchId?: string): Promise<void> {
  return apiClient<void>(`/api/v1/kitchen/prep-areas/${prepAreaId}/mappings/${mappingId}`, {
    method: "DELETE",
    params: { branchId },
  });
}

export function assignStaffToPrepAreas(
  body: AssignStaffRequest,
  branchId?: string,
): Promise<StaffAssignmentResponse[]> {
  return apiClient<StaffAssignmentResponse[]>("/api/v1/kitchen/staff-assignments", {
    method: "POST",
    body,
    params: { branchId },
  });
}

export function getStaffAssignments(userId: string, branchId?: string): Promise<StaffAssignmentResponse[]> {
  return apiClient<StaffAssignmentResponse[]>(`/api/v1/kitchen/staff-assignments/${userId}`, {
    params: { branchId },
  });
}

// Printers & Print Hub (US-31)
export function listPrinters(branchId?: string): Promise<BranchPrinterResponse[]> {
  return apiClient<BranchPrinterResponse[]>("/api/v1/print/printers", { params: { branchId } });
}

export function createPrinter(body: CreateBranchPrinterRequest, branchId?: string): Promise<BranchPrinterResponse> {
  return apiClient<BranchPrinterResponse>("/api/v1/print/printers", { method: "POST", body, params: { branchId } });
}

export function deletePrinter(printerId: string, branchId?: string): Promise<void> {
  return apiClient<void>(`/api/v1/print/printers/${printerId}`, { method: "DELETE", params: { branchId } });
}

export function testPrinter(printerId: string, branchId?: string): Promise<unknown> {
  return apiClient(`/api/v1/print/printers/${printerId}/test`, { method: "POST", params: { branchId } });
}

export function openCashDrawer(printerId: string, reason: string): Promise<unknown> {
  return apiClient("/api/v1/print/cash-drawer/open", { method: "POST", body: { printerId, reason } });
}

export function listPrintAuditLogs(branchId?: string): Promise<PrintAuditLogResponse[]> {
  return apiClient<PrintAuditLogResponse[]>("/api/v1/print/audit-logs", { params: { branchId } });
}

// KDS Tickets & 1-Touch (US-10, US-11)
export function listKitchenTickets(prepAreaId?: string): Promise<KitchenTicketResponse[]> {
  return apiClient<KitchenTicketResponse[]>("/api/v1/kitchen/tickets", { params: { prepAreaId } });
}

export function syncStationTickets(prepAreaId: string): Promise<{ tickets?: KitchenTicketResponse[] }> {
  return apiClient(`/api/v1/kitchen/stations/${prepAreaId}/sync`);
}

export function sendStationHeartbeat(prepAreaId: string, deviceId: string): Promise<unknown> {
  return apiClient(`/api/v1/kitchen/stations/${prepAreaId}/heartbeat`, {
    method: "POST",
    body: { deviceId, status: "ONLINE" },
  });
}

export function acknowledgeItemAlert(ticketItemId: string): Promise<KitchenTicketItemResponse> {
  return apiClient<KitchenTicketItemResponse>(`/api/v1/kitchen/items/${ticketItemId}/acknowledge-alert`, {
    method: "POST",
  });
}

export function advanceItemStatus(ticketItemId: string): Promise<KitchenTicketItemResponse> {
  return apiClient<KitchenTicketItemResponse>(`/api/v1/kitchen/items/${ticketItemId}/status`, { method: "PATCH" });
}

export function undoItemStatus(ticketItemId: string): Promise<unknown> {
  return apiClient(`/api/v1/kitchen/items/${ticketItemId}/undo`, { method: "POST" });
}

export function serveKitchenItem(ticketItemId: string): Promise<KitchenTicketItemResponse> {
  return apiClient<KitchenTicketItemResponse>(`/api/v1/kitchen/items/${ticketItemId}/serve`, { method: "POST" });
}

export function enqueueCupLabelsPrint(ticketId: string) {
  return apiClient<{ status: string; printerId?: string | null; errorMessage?: string | null }>(
    `/api/v1/kitchen/tickets/${ticketId}/print-labels`, { method: "POST" },
  );
}

// KDS Dish Availability (US-12)
export function listPrepAreaDishesStatus(prepAreaId: string): Promise<PrepAreaDishStatusResponse[]> {
  return apiClient<PrepAreaDishStatusResponse[]>(`/api/v1/kitchen/prep-areas/${prepAreaId}/dishes-status`);
}

export interface DishAvailabilityResult {
  productName?: string;
  affectedDraftOrdersCount?: number;
}

export function markDishOutOfStock(
  productId: string,
  reasonDetail: string,
  reason: "OUT_OF_STOCK" | "EQUIPMENT" | "OVERLOAD" | "OTHER" = "OUT_OF_STOCK",
  options?: { autoResumeOnNewDay?: boolean; customResumeTime?: string | null },
): Promise<DishAvailabilityResult> {
  return apiClient<DishAvailabilityResult>(`/api/v1/kitchen/dishes/${productId}/out-of-stock`, {
    method: "POST",
    body: {
      reason,
      reasonDetail,
      autoResumeOnNewDay: options?.autoResumeOnNewDay ?? true,
      ...(options?.customResumeTime ? { customResumeTime: options.customResumeTime } : {}),
    },
  });
}

export function resumeDish(productId: string): Promise<DishAvailabilityResult> {
  return apiClient<DishAvailabilityResult>(`/api/v1/kitchen/dishes/${productId}/resume`, { method: "POST" });
}
