import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Camera, FileImage, Sparkles, Upload, X } from "lucide-react";
import { MessageBox } from "@/shared/ui/MessageBox";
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
import { CurrencyInput } from "@/shared/ui/CurrencyInput";

/**
 * Figma INV-01 — AI Bill OCR (Gemini), hỗ trợ tải ảnh & quét trực tiếp bằng Camera,
 * nối trực tiếp ai-service (/api/v1/ai/bill-ocr & /api/v1/ai/bill-ocr/review).
 */
export function AiBillOcrPage() {
  const [bill, setBill] = useState<BillOcrResponse | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [correctedCount, setCorrectedCount] = useState(0);
  const [scanning, setScanning] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSuccess, setReviewSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Camera modal state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const lines = bill?.lines ?? [];
  const totalAmount =
    bill?.totalAmount ??
    lines.reduce((sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unitPrice ?? l.inferredUnitPrice) || 0), 0);

  function stopCameraStream() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }

  useEffect(() => {
    return () => {
      stopCameraStream();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!cameraOpen) {
      stopCameraStream();
      return;
    }

    let cancelled = false;
    setCameraError(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Trình duyệt hiện tại không hỗ trợ mở camera trực tiếp. Hãy dùng nút Tải ảnh hóa đơn.");
      return;
    }

    void navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError("Không thể truy cập Camera. Vui lòng cấp quyền Camera cho trình duyệt hoặc kiểm tra thiết bị.");
        }
      });

    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [cameraOpen]);

  async function processBillFile(file: File) {
    setError(null);
    setReviewSuccess(false);
    setCorrectedCount(0);
    if (file.type.startsWith("image/")) {
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(file);
      });
    } else {
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    }

    setScanning(true);
    try {
      const res = await extractBillOcr(file);
      setBill(res);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Không thể quét hóa đơn. Kiểm tra ảnh và kết nối mạng hoặc nhập phiếu thủ công.",
      );
    } finally {
      setScanning(false);
    }
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await processBillFile(file);
  }

  function handleCaptureAndScan() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const capturedFile = new File([blob], `bill-scan-${Date.now()}.jpg`, { type: "image/jpeg" });
        setCameraOpen(false);
        void processBillFile(capturedFile);
      },
      "image/jpeg",
      0.9,
    );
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
      setError(err instanceof ApiError ? err.message : "Chưa lưu được nội dung đã kiểm tra. Hãy thử lại.");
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
            Quét hóa đơn nhập hàng từ ảnh
          </h1>
          <p className="text-sm text-slate-600">
            Chụp trực tiếp hóa đơn bằng Camera hoặc tải ảnh lên để AI tự động trích xuất dòng hàng nhập kho
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button onClick={() => setCameraOpen(true)} disabled={scanning}>
            <Camera className="w-4 h-4" />
            Quét bằng Camera
          </Button>

          <label className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-[var(--radius-md,8px)] bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 cursor-pointer">
            <Upload className="w-4 h-4" />
            {scanning ? "Đang đọc ảnh..." : "Tải ảnh hóa đơn"}
            <input
              type="file"
              accept="image/*,.pdf"
              capture="environment"
              className="hidden"
              onChange={(e) => void handleFileChange(e)}
            />
          </label>
        </div>
      </div>

      {error && <MessageBox tone="error">{error}</MessageBox>}

      {reviewSuccess && (
        <MessageBox tone="success">{`Đã lưu nội dung kiểm tra (${correctedCount} trường đã chỉnh sửa). Tồn kho chưa thay đổi. Hãy tạo và xác nhận phiếu nhập để ghi tăng kho.`}</MessageBox>
      )}

      {!bill ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center space-y-3">
          {previewUrl && (
            <img
              src={previewUrl}
              alt="Ảnh hóa đơn đang quét"
              className="mx-auto max-h-60 rounded-xl border border-slate-200 object-contain"
            />
          )}
          <p className="text-sm font-semibold text-slate-700">
            {scanning
              ? "Đang đọc hóa đơn..."
              : error
                ? "Quét hóa đơn chưa thành công"
                : "Chưa có hóa đơn nào được quét"}
          </p>
          {error ? (
            <p role="alert" className="mx-auto max-w-md rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          ) : (
            <p className="text-xs text-slate-500">
              Bấm &ldquo;Quét bằng Camera&rdquo; để chụp trực tiếp hoặc &ldquo;Tải ảnh hóa đơn&rdquo; từ máy.
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Captured Image & Extracted Summary */}
          <div className="lg:col-span-4 lg:sticky lg:top-20 bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <FileImage className="w-4 h-4 text-slate-500" /> Ảnh &amp; Thông tin hóa đơn
              </h2>
              <Badge status={bill.mathValid ? "success" : "warning"}>
                {bill.mathValid ? "Khớp tổng tiền" : "Cần kiểm tra lại"}
              </Badge>
            </div>

            {previewUrl && (
              <img
                src={previewUrl}
                alt="Ảnh hóa đơn gốc"
                className="w-full max-h-64 rounded-xl border border-slate-200 object-contain bg-slate-50"
              />
            )}

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs space-y-2 text-slate-700">
              <p className="font-bold text-sm text-slate-900">{bill.supplierName ?? "Không rõ nhà cung cấp"}</p>
              <p>
                Số hóa đơn: <strong>{bill.invoiceNumber ?? "—"}</strong>
              </p>
              <p>
                Ngày: <strong>{bill.invoiceDate ?? "—"}</strong>
              </p>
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

            <div className="max-h-[58vh] overflow-auto rounded-xl border border-slate-100">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-slate-100 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-3 rounded-l-lg">Tên hàng đọc từ ảnh</th>
                    <th className="py-2.5 px-3">ĐVT</th>
                    <th className="py-2.5 px-3 w-24">SL</th>
                    <th className="py-2.5 px-3 w-36">Đơn giá</th>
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
                          <CurrencyInput
                            aria-label={`Đơn giá ${line.rawName}`}
                            value={unitPrice}
                            onValueChange={(val) => updateLine(idx, { unitPrice: val })}
                            className="!py-1.5 !text-sm"
                            wrapperClassName="w-32"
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
                {submittingReview ? "Đang gửi..." : "Xác nhận nội dung đã kiểm tra"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Live Camera Scan Modal */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-2xl overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Camera className="w-4 h-4 text-[var(--color-bg-primary,#0070f4)]" />
                Quét hóa đơn bằng Camera
              </h3>
              <button
                type="button"
                onClick={() => setCameraOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
                aria-label="Đóng camera"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {cameraError ? (
                <div className="p-6 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 text-center">
                  {cameraError}
                </div>
              ) : (
                <div className="relative rounded-xl overflow-hidden bg-slate-900 aspect-video flex items-center justify-center">
                  <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                  <div className="pointer-events-none absolute inset-6 border-2 border-dashed border-white/75 rounded-lg" />
                  <span className="pointer-events-none absolute bottom-3 px-3 py-1 rounded-full bg-slate-950/60 text-white text-xs">
                    Đặt hóa đơn ngay ngắn bên trong khung nét đứt
                  </span>
                </div>
              )}

              <div className="flex justify-end gap-2.5">
                <Button variant="secondary" onClick={() => setCameraOpen(false)}>
                  Hủy
                </Button>
                {!cameraError && (
                  <Button onClick={handleCaptureAndScan}>
                    <Camera className="w-4 h-4" /> Chụp và đọc ảnh
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
