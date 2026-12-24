import { MessageBox } from "@/shared/ui/MessageBox";
import { useEffect, useState } from "react";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { errorMessage } from "@/shared/api/client";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { useInventoryAction, useInventoryContext } from "@/features/inventory/components/InventoryContext";
import { uploadReceiptImage, validateImage } from "@/features/inventory/receipts/api/receipt-api";
import { useReceiptImage } from "@/features/inventory/receipts/api/use-receipts";

function BlobImage({ blob }: { blob: Blob }) {
  const [url, setUrl] = useState("");
  useEffect(() => { const next = URL.createObjectURL(blob); setUrl(next); return () => URL.revokeObjectURL(next); }, [blob]);
  return url ? <img className="receipt-image rounded-xl" src={url} alt="Ảnh chứng từ phiếu nhập" /> : <p role="status">Đang chuẩn bị ảnh…</p>;
}
export function PrivateReceiptImage({ path }: { path: string }) {
  const query = useReceiptImage(path);
  return <section aria-label="Ảnh chứng từ riêng tư" className="space-y-2"><h3 className="!mt-0 text-sm font-semibold">Ảnh chứng từ</h3>{query.isPending ? <p role="status">Đang tải ảnh chứng từ…</p> : query.isError ? <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} /> : <BlobImage blob={query.data} />}<p className="inventory-meta">Ảnh được tải bằng phiên hiện tại; không tự coi đây là hóa đơn thuế đã hạch toán.</p></section>;
}
export function ReceiptImageUpload({ path, disabled, change }: { path: string; disabled: boolean; change: (value: string) => void }) {
  const context = useInventoryContext(); const action = useInventoryAction(); const [file, setFile] = useState<File | null>(null); const [error, setError] = useState("");
  return (
    <section aria-label="Đính kèm chứng từ" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
      <div className="flex items-center gap-2">
        <ImagePlus className="h-4 w-4 text-blue-600" aria-hidden="true" />
        <h3 className="!m-0 text-sm font-semibold text-slate-900">Ảnh chứng từ (không bắt buộc)</h3>
      </div>
      <div className="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 text-center transition hover:border-blue-400 hover:bg-blue-50/40">
        <Upload className="h-5 w-5 text-slate-400" aria-hidden="true" />
        <label className="!inline-flex cursor-pointer items-center justify-center text-sm font-semibold text-blue-700 hover:underline">
          Chọn hoặc chụp ảnh PNG/JPEG
          <input
            type="file"
            accept="image/png,image/jpeg"
            capture="environment"
            className="sr-only"
            disabled={disabled || context.busy || !context.online}
            onChange={event => {
              setError(""); const selected = event.target.files?.[0]; event.target.value = "";
              try { if (selected) validateImage(selected); setFile(selected ?? null); }
              catch (failure) { setFile(null); setError(errorMessage(failure)); }
            }}
          />
        </label>
        <span className="text-xs text-slate-500">Hỗ trợ PNG, JPEG · Tối đa 5 MiB</span>
      </div>
      {file && (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="m-0 text-xs font-medium text-slate-700">{file.name} · {file.size} byte</p>
          <BlobImage blob={file} />
          <button
            type="button"
            className="primary !w-auto"
            disabled={disabled || context.busy || !context.online}
            onClick={() => void action.run(async signal => { const uploaded = await uploadReceiptImage(file, signal); change(uploaded.invoiceImageUrl); setFile(null); })}
          >
            {action.busy ? "Đang tải ảnh lên…" : "Tải ảnh và gắn vào bản nháp"}
          </button>
        </div>
      )}
      {(error || action.message) && <MessageBox tone="error">{error || action.message}</MessageBox>}
      {path && (
        <div className="space-y-2">
          <PrivateReceiptImage path={path} />
          <button type="button" className="!w-auto text-rose-700" disabled={disabled || context.busy} onClick={() => change("")}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Bỏ ảnh khỏi nội dung nháp
          </button>
        </div>
      )}
      <p className="inventory-meta !m-0">Tối đa 5 MiB. Ảnh chỉ được gắn chính thức khi lưu nháp. Lỗi upload có thể để lại tệp chưa gắn; không làm phát sinh tồn hoặc tiền.</p>
    </section>
  );
}
