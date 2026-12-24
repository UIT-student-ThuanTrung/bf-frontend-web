import { MessageBox } from "@/shared/ui/MessageBox";
import { useState } from "react";
import { Camera, FileImage, Sparkles, Upload } from "lucide-react";
import { z } from "zod";
import { apiClient } from "@/shared/api/client";
import type { components } from "@/shared/api/generated/schema";
import { lookupIngredients } from "@/features/inventory/api/inventory-api";
import { useInventoryAction } from "@/features/inventory/components/InventoryContext";
import { uploadReceiptImage, validateImage } from "../api/receipt-api";
import { type DraftLine, selectedLine } from "../lib/receipt-input";
import { ReceiptIngredientLookup } from "./ReceiptLineEditor";

const bill = z.object({
  mathValid: z.boolean(),
  lines: z.array(z.object({
    rawName: z.string().trim().min(1).max(200),
    quantity: z.number().positive(),
    purchaseUnit: z.string().trim().nullish(),
    unitPrice: z.number().nonnegative().nullish(),
    inferredUnitPrice: z.number().nonnegative().nullish(),
    confidence: z.number().min(0).max(1).nullish(),
  })).min(1),
});
type Row = z.infer<typeof bill>["lines"][number] & { choice?: DraftLine };
type Review = { rows: Row[]; mathValid: boolean };
type Props = { disabled: boolean; apply: (image: string, lines: DraftLine[]) => void };

export function ReceiptOcr({ disabled, apply }: Props) {
  const [file, setFile] = useState<File>();
  const [draft, setDraft] = useState<Review>();
  const [editing, setEditing] = useState<number>();
  const action = useInventoryAction();
  function choose(next?: File) {
    setDraft(undefined);
    setEditing(undefined);
    setFile(next);
    action.setMessage("");
  }
  async function extract(signal: AbortSignal) {
    if (!file) return;
    validateImage(file);
    const body = new FormData();
    body.append("file", file);
    const result = bill.safeParse(await apiClient<components["schemas"]["Ai_BillOcrResponse"]>(
      "/api/v1/ai/bill-ocr", { method: "POST", signal, body },
    ));
    if (!result.success || result.data.lines.every(row => row.unitPrice == null && row.inferredUnitPrice == null)) {
      action.setMessage("Ảnh thiếu thông tin. Chụp lại toàn bộ hóa đơn hoặc nhập tay.");
      return;
    }
    const rows: Row[] = [];
    for (const line of result.data.lines) {
      const matches = line.rawName.length > 120 ? [] :
        (await lookupIngredients(line.rawName, signal)).filter(item => item.kind === "RAW" && item.isActive);
      rows.push({ ...line, choice: matches.length === 1 ? selectedLine(matches[0]) : undefined });
    }
    if (!signal.aborted) setDraft({ rows, mathValid: result.data.mathValid });
  }
  async function accept(signal: AbortSignal) {
    if (!file || !draft) return;
    const lines = draft.rows.map(row => {
      if (!row.choice) throw new Error("Cần chọn nguyên liệu cho từng dòng.");
      return { ...row.choice, rawName: row.rawName, quantity: String(row.quantity),
        unit: row.purchaseUnit || "", price: String(row.unitPrice ?? row.inferredUnitPrice ?? "") };
    });
    const image = await uploadReceiptImage(file, signal);
    if (!signal.aborted) apply(image.invoiceImageUrl, lines);
  }
  return (
    <fieldset disabled={disabled} className="receipt-line !border-dashed !border-blue-300 !bg-blue-50/40">
      <legend className="inline-flex items-center gap-1.5 text-blue-900">
        <Sparkles className="h-4 w-4 text-blue-600" aria-hidden="true" />
        Nhập từ ảnh hóa đơn
      </legend>
      <p className="m-0 text-sm text-slate-600">
        Chụp rõ toàn bộ hóa đơn trên một ảnh. Nếu không đọc được hoặc có nhiều trang, bạn có thể nhập tay bên dưới.
      </p>
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="!inline-flex cursor-pointer items-center gap-2 rounded-lg border border-blue-600 bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-700">
          <Camera className="h-4 w-4" aria-hidden="true" />
          Chụp ảnh
          <input type="file" accept="image/jpeg,image/png" capture="environment" className="sr-only" onChange={e => choose(e.target.files?.[0])} />
        </label>
        <label className="!inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50">
          <Upload className="h-4 w-4 text-slate-500" aria-hidden="true" />
          Tải ảnh lên
          <input type="file" accept="image/jpeg,image/png" className="sr-only" onChange={e => choose(e.target.files?.[0])} />
        </label>
        <button type="button" className="primary !w-auto" disabled={!file} onClick={() => void action.run(extract)}>
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          Đọc hóa đơn bằng AI
        </button>
      </div>
      {file && (
        <p className="m-0 inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700">
          <FileImage className="h-4 w-4 text-blue-600" aria-hidden="true" />
          Ảnh đã chọn: <strong>{file.name}</strong>
        </p>
      )}
      {action.message && <MessageBox tone="error">{`${action.message} Bạn có thể chụp lại hoặc nhập tay.`}</MessageBox>}
      {draft && (
        <section aria-label="DRAFT_OCR" className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="!m-0 text-sm font-bold text-slate-900">Kiểm tra thông tin từ hóa đơn</h3>
          {!draft.mathValid && <p className="inventory-warning">Cần đối chiếu đơn giá và tổng tiền với ảnh gốc.</p>}
          <div className="space-y-2.5">
            {draft.rows.map((row, index) => (
              <div key={index} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm text-slate-800">
                    <strong>{row.rawName}</strong> · {row.quantity} {row.purchaseUnit} × {row.unitPrice ?? row.inferredUnitPrice ?? "chưa rõ"} đ
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    Độ tin cậy do AI ước tính {row.confidence == null ? "chưa rõ" : Math.round(100 * row.confidence) + "%"}
                  </span>
                </div>
                {(!row.choice || (row.confidence ?? 0) < 0.8 || !row.purchaseUnit || row.unitPrice == null) && (
                  <p className="inventory-warning !my-1">Cần kiểm tra lại dòng này.</p>
                )}
                <button type="button" className="!w-auto" onClick={() => setEditing(index)}>
                  {row.choice ? "Đổi nguyên liệu · " + row.choice.rawName : "Chọn nguyên liệu"}
                </button>
                {editing === index && (
                  <ReceiptIngredientLookup disabled={disabled} add={item => {
                    setDraft({ ...draft, rows: draft.rows.map((r, i) => i === index ? { ...r, choice: selectedLine(item) } : r) });
                    setEditing(undefined);
                  }} />
                )}
              </div>
            ))}
          </div>
          <div className="cp4-actions !mb-0">
            <button type="button" className="primary" disabled={draft.rows.some(row => !row.choice)}
              onClick={() => void action.run(accept)}>Đã rà soát, chuyển vào phiếu và đính kèm ảnh</button>
            <button type="button" onClick={() => choose()}>Bỏ nháp và nhập tay</button>
          </div>
        </section>
      )}
    </fieldset>
  );
}
