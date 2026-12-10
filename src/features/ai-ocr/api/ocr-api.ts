import { apiClient } from "@/shared/api/client";

export interface OcrBillLine {
  id: string;
  rawText: string;
  matchedIngredientId: string;
  matchedIngredientName: string;
  confidence: number;
  quantity: number;
  unit: string;
  unitPrice: number;
}

export interface OcrBillResult {
  ocrJobId: string;
  supplierName: string;
  invoiceNumber: string;
  invoiceDate: string;
  processingMs: number;
  lines: OcrBillLine[];
}

export interface OcrUsageStats {
  pilotEnabled: boolean;
  usedThisMonth: number;
  monthlyQuota: number;
}

export function getOcrUsageStats(): Promise<OcrUsageStats> {
  return apiClient<OcrUsageStats>("/api/v1/ai/ocr/usage");
}

export function setOcrPilotStatus(enabled: boolean): Promise<OcrUsageStats> {
  return apiClient<OcrUsageStats>("/api/v1/ai/ocr/pilot", { method: "PATCH", body: { enabled } });
}

export function scanBillImage(file: File): Promise<OcrBillResult> {
  const formData = new FormData();
  formData.append("file", file);
  return apiClient<OcrBillResult>("/api/v1/ai/ocr/bills", {
    method: "POST",
    body: formData,
  });
}

export function approveOcrBillToDraftReceipt(
  ocrJobId: string,
  payload: { supplierName: string; invoiceNumber: string; lines: OcrBillLine[] },
): Promise<{ receiptId: string; receiptCode: string; status: "DRAFT" }> {
  return apiClient<{ receiptId: string; receiptCode: string; status: "DRAFT" }>(
    `/api/v1/ai/ocr/bills/${ocrJobId}/approve`,
    { method: "POST", body: payload },
  );
}
