import { useState, type ChangeEvent } from "react";
import { CheckCircle2, FileImage, Sparkles, Upload } from "lucide-react";
import {
  extractBillOcr,
  recordBillOcrReview,
  type BillOcrLineResponse,
  type BillOcrResponse,
} from "@/features/ai-ocr/api/ocr-api";
import { ApiError } from "@/shared/api/client";
import { formatVnd } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";

/**
 * Figma INV-01 — AI Bill OCR (Gemini), nối trực tiếp ai-service (/api/v1/ai/bill-ocr & /api/v1/ai/bill-ocr/review).
 */
export function AiBillOcrPage() {
  const [bill, setBill] = useState<BillOcrResponse | null>(null);
  const [correctedCount, setCorrectedCount] = useState(0);
  const [scanning, setScanning] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSuccess, setReviewSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lines = bill?.lines ?? [];
  const totalAmount =
    bill?.totalAmount ??
    lines.reduce((sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unitPrice ?? l.inferredUnitPrice) || 0), 0);

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setReviewSuccess(false);
    setCorrectedCount(0);
    setScanning(true);
    try {
      const res = await extractBillOcr(file);
      setBill(res);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Không thể gọi AI Bill OCR (POST /api/v1/ai/bill-ocr). Kiểm tra ai-service hoặc quyền Pilot.",
      );
    } finally {
      setScanning(false);
      e.target.value = "";
    }
  }

  function updateLine(idx: number, patch: Partial<BillOcrLineResponse>) {
    setCorrectedCount((c) => c + 1);
    setBill((prev) =>
      prev
        ? {
            ...prev,
            lines: prev.lines.map((l, i) => (i === idx ? { ...l, ...patch } : l)),
          }
        : prev,
    );
  }

  async function handleRecordReview() {
    if (!bill) return;
    setError(null);
    setSubmittingReview(true);
    try {
      await recordBillOcrReview({
        reviewedFields: Math.max(1, bill.lines.length * 3),
        correctedFields: correctedCount,
      });
      setReviewSuccess(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không thể gửi kết quả duyệt OCR (/api/v1/ai/bill-ocr/review).");
    } finally {
      setSubmittingReview(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-[var(--color-bg-primary,#0070f4)]" />
            AI Quét Hóa đơn Nhập hàng (Gemini Bill OCR)
          </h1>
          <p className="text-sm text-slate-600">
            API: <code>POST /api/v1/ai/bill-ocr</code> &amp; <code>POST /api/v1/ai/bill-ocr/review</code>
          </p>
        </div>

        <label className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-[var(--radius-md,8px)] bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 cursor-pointer">
          <Upload className="w-4 h-4" />
          {scanning ? "Đang quét Gemini..." : "Tải ảnh hóa đơn mới"}
          <input type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => void handleFileChange(e)} />
        </label>
      </div>

      {error && <p className="text-xs text-red-600 bg-red-50 px-4 py-2.5 rounded-lg border border-red-200">{error}</p>}

      {reviewSuccess && (
        <div className="bg-emerald-50 border border-emerald-300 rounded-xl px-4 py-3 flex items-center gap-2 text-sm text-emerald-900">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          Đã ghi nhận kết quả duyệt hóa đơn OCR (<code>{correctedCount}</code> trường đã chỉnh sửa) lên <code>ai-service</code>!
        </div>
      )}

      {!bill ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-700">Chưa có hóa đơn nào được tải lên</p>
          <p className="text-xs text-slate-500">
            Bấm &ldquo;Tải ảnh hóa đơn mới&rdquo; ở góc trên để gửi ảnh lên <code>POST /api/v1/ai/bill-ocr</code>.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Extracted Summary */}
          <div className="lg:col-span-4 bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <FileImage className="w-4 h-4 text-slate-500" /> Thông tin hóa đơn
              </h2>
              <Badge status={bill.mathValid ? "success" : "warning"}>
                {bill.mathValid ? "Khớp tổng tiền" : "Cần kiểm tra lại"}
              </Badge>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs space-y-2 text-slate-700">
              <p className="font-bold text-sm text-slate-900">{bill.supplierName ?? "Không rõ nhà cung cấp"}</p>
              <p>Số hóa đơn: <strong>{bill.invoiceNumber ?? "—"}</strong></p>
              <p>Ngày: <strong>{bill.invoiceDate ?? "—"}</strong></p>
              {bill.model && <p>Model: <code className="font-mono">{bill.model}</code></p>}
              <div className="pt-2 border-t border-slate-200 flex justify-between font-bold text-slate-900 text-sm">
                <span>TỔNG CỘNG</span>
                <span>{formatVnd(Number(totalAmount) || 0)}</span>
              </div>
            </div>
          </div>

          {/* Right: Extracted Lines */}
          <div className="lg:col-span-8 bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-slate-900">Chi tiết Dòng Nguyên liệu Trích xuất</h2>
              <Badge status="info">{lines.length} dòng hàng</Badge>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-3 rounded-l-lg">Tên hàng OCR</th>
                    <th className="py-2.5 px-3">ĐVT</th>
                    <th className="py-2.5 px-3 w-24">SL</th>
                    <th className="py-2.5 px-3 w-32">Đơn giá</th>
                    <th className="py-2.5 px-3 rounded-r-lg text-right">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {lines.map((line, idx) => {
                    const qty = Number(line.quantity) || 0;
                    const unitPrice = Number(line.unitPrice ?? line.inferredUnitPrice) || 0;
                    return (
                      <tr key={`${line.rawName}-${idx}`}>
                        <td className="py-3 px-3">
                          <p className="font-medium text-slate-900">{line.rawName}</p>
                          {line.confidence != null && (
                            <p className="text-[11px] text-emerald-700">
                              Độ tin cậy: {Math.round(Number(line.confidence) * 100)}%
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600">
                          {line.normalizedUnit ?? line.purchaseUnit ?? "—"}
                        </td>
                        <td className="py-3 px-3">
                          <input
                            type="number"
                            min={0}
                            step={0.1}
                            value={qty}
                            onChange={(e) => updateLine(idx, { quantity: Number(e.target.value) || 0 })}
                            className="w-20 px-2 py-1 text-sm border border-slate-300 rounded-md"
                          />
                        </td>
                        <td className="py-3 px-3">
                          <input
                            type="number"
                            min={0}
                            step={1000}
                            value={unitPrice}
                            onChange={(e) => updateLine(idx, { unitPrice: Number(e.target.value) || 0 })}
                            className="w-28 px-2 py-1 text-sm border border-slate-300 rounded-md"
                          />
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-slate-900">
                          {formatVnd(qty * unitPrice)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
              <Button onClick={() => void handleRecordReview()} disabled={submittingReview}>
                {submittingReview ? "Đang gửi..." : "Xác nhận duyệt hóa đơn OCR"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
