import { apiClient } from "@/shared/api/client";

export interface BillOcrLineResponse {
  rawName: string;
  purchaseUnit?: string | null;
  normalizedUnit?: string | null;
  quantity?: number | null;
  unitPrice?: number | null;
  lineTotal?: number | null;
  inferredUnitPrice?: number | null;
  inferredLineTotal?: number | null;
  confidence?: number | null;
  note?: string | null;
}

export interface BillOcrIssueResponse {
  field?: string;
  severity?: string;
  message?: string;
}

export interface BillOcrResponse {
  model?: string | null;
  supplierName?: string | null;
  supplierPhone?: string | null;
  supplierTaxCode?: string | null;
  invoiceNumber?: string | null;
  invoiceDate?: string | null;
  currency?: string | null;
  subtotal?: number | null;
  discount?: number | null;
  vatAmount?: number | null;
  totalAmount?: number | null;
  paymentHint?: string | null;
  notes?: string | null;
  lines: BillOcrLineResponse[];
  computedLinesTotal?: number | null;
  expectedInvoiceTotal?: number | null;
  mathValid: boolean;
  issues?: BillOcrIssueResponse[];
}

export interface BillOcrReviewRequest {
  reviewedFields: number;
  correctedFields: number;
}

export function extractBillOcr(file: File): Promise<BillOcrResponse> {
  const formData = new FormData();
  formData.append("file", file);
  return apiClient<BillOcrResponse>("/api/v1/ai/bill-ocr", {
    method: "POST",
    body: formData,
  });
}

export function recordBillOcrReview(body: BillOcrReviewRequest): Promise<void> {
  return apiClient<void>("/api/v1/ai/bill-ocr/review", {
    method: "POST",
    body,
  });
}
