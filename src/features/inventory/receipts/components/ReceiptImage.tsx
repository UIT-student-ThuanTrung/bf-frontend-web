import { MessageBox } from "@/shared/ui/MessageBox";
import { useEffect, useState } from "react";
import { errorMessage } from "@/shared/api/client";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { useInventoryAction, useInventoryContext } from "@/features/inventory/components/InventoryContext";
import { uploadReceiptImage, validateImage } from "@/features/inventory/receipts/api/receipt-api";
import { useReceiptImage } from "@/features/inventory/receipts/api/use-receipts";

function BlobImage({ blob }: { blob: Blob }) {
  const [url, setUrl] = useState("");
  useEffect(() => { const next = URL.createObjectURL(blob); setUrl(next); return () => URL.revokeObjectURL(next); }, [blob]);
  return url ? <img className="receipt-image" src={url} alt="Ảnh chứng từ phiếu nhập" /> : <p role="status">Đang chuẩn bị ảnh…</p>;
}
export function PrivateReceiptImage({ path }: { path: string }) {
  const query = useReceiptImage(path);
  return <section aria-label="Ảnh chứng từ riêng tư"><h3>Ảnh chứng từ</h3>{query.isPending ? <p role="status">Đang tải ảnh chứng từ…</p> : query.isError ? <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} /> : <BlobImage blob={query.data} />}<p className="inventory-meta">Ảnh được tải bằng phiên hiện tại; không tự coi đây là hóa đơn thuế đã hạch toán.</p></section>;
}
export function ReceiptImageUpload({ path, disabled, change }: { path: string; disabled: boolean; change: (value: string) => void }) {
  const context = useInventoryContext(); const action = useInventoryAction(); const [file, setFile] = useState<File | null>(null); const [error, setError] = useState("");
  return <section aria-label="Đính kèm chứng từ"><h3>Ảnh chứng từ (không bắt buộc)</h3>
    <label>Chọn hoặc chụp ảnh PNG/JPEG<input type="file" accept="image/png,image/jpeg" capture="environment" disabled={disabled || context.busy || !context.online} onChange={event => {
      setError(""); const selected = event.target.files?.[0]; event.target.value = "";
      try { if (selected) validateImage(selected); setFile(selected ?? null); }
      catch (failure) { setFile(null); setError(errorMessage(failure)); }
    }} /></label>
    {file && <><p>{file.name} · {file.size} byte</p><BlobImage blob={file} /><button type="button" disabled={disabled || context.busy || !context.online} onClick={() => void action.run(async signal => { const uploaded = await uploadReceiptImage(file, signal); change(uploaded.invoiceImageUrl); setFile(null); })}>{action.busy ? "Đang tải ảnh lên…" : "Tải ảnh và gắn vào bản nháp"}</button></>}
    {(error || action.message) && <MessageBox tone="error">{error || action.message}</MessageBox>}
    {path && <><PrivateReceiptImage path={path} /><button type="button" disabled={disabled || context.busy} onClick={() => change("")}>Bỏ ảnh khỏi nội dung nháp</button></>}
    <p className="inventory-meta">Tối đa 5 MiB. Ảnh chỉ được gắn chính thức khi lưu nháp. Lỗi upload có thể để lại tệp chưa gắn; không làm phát sinh tồn hoặc tiền.</p>
  </section>;
}
