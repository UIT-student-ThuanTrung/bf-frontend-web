import { MessageBox } from "@/shared/ui/MessageBox";
import { useState } from "react";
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
  return <fieldset disabled={disabled} className="receipt-line">
    <legend>Nhập từ ảnh hóa đơn</legend>
    <p>Chụp rõ toàn bộ hóa đơn trên một ảnh. Nếu không đọc được hoặc có nhiều trang, bạn có thể nhập tay bên dưới.</p>
    <label>Chụp ảnh<input type="file" accept="image/jpeg,image/png" capture="environment" onChange={e => choose(e.target.files?.[0])} /></label>
    <label>Tải ảnh lên<input type="file" accept="image/jpeg,image/png" onChange={e => choose(e.target.files?.[0])} /></label>
    {file && <p>Ảnh đã chọn: {file.name}</p>}
    <button type="button" disabled={!file} onClick={() => void action.run(extract)}>Đọc hóa đơn bằng AI</button>
    {action.message && <MessageBox tone="error">{`${action.message} Bạn có thể chụp lại hoặc nhập tay.`}</MessageBox>}
    {draft && <section aria-label="DRAFT_OCR">
      <h3>Kiểm tra thông tin từ hóa đơn</h3>
      {!draft.mathValid && <p className="inventory-warning">Cần đối chiếu đơn giá và tổng tiền với ảnh gốc.</p>}
      {draft.rows.map((row, index) => <div key={index} className="receipt-line">
        <strong>{row.rawName}</strong> · {row.quantity} {row.purchaseUnit} × {row.unitPrice ?? row.inferredUnitPrice ?? "chưa rõ"} đ
        <p>Độ tin cậy do AI ước tính {row.confidence == null ? "chưa rõ" : Math.round(100 * row.confidence) + "%"}</p>
        {(!row.choice || (row.confidence ?? 0) < 0.8 || !row.purchaseUnit || row.unitPrice == null) &&
          <p className="inventory-warning">Cần kiểm tra lại dòng này.</p>}
        <button type="button" onClick={() => setEditing(index)}>{row.choice ? "Đổi nguyên liệu · " + row.choice.rawName : "Chọn nguyên liệu"}</button>
        {editing === index && <ReceiptIngredientLookup disabled={disabled} add={item => {
          setDraft({ ...draft, rows: draft.rows.map((r, i) => i === index ? { ...r, choice: selectedLine(item) } : r) });
          setEditing(undefined);
        }} />}
      </div>)}
      <button type="button" className="primary" disabled={draft.rows.some(row => !row.choice)}
        onClick={() => void action.run(accept)}>Đã rà soát, chuyển vào phiếu và đính kèm ảnh</button>
      <button type="button" onClick={() => choose()}>Bỏ nháp và nhập tay</button>
    </section>}
  </fieldset>;
}
