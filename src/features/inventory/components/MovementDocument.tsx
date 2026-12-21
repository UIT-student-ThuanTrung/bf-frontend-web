import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiClient, ApiError } from "@/shared/api/client";
import { shortCode } from "@/shared/auth/useStaffNames";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { ingredientDetail } from "../api/inventory-api";
import type { Movement } from "../api/schemas";
import { useInventoryScope } from "../api/use-inventory";
import { formatQuantity, formatCost } from "../lib/inventory-format";

const scope = { tenantId: z.uuid(), branchId: z.uuid() };
const process = z.object({ ...scope, documentId: z.uuid(), lines: z.array(z.object({
  lineId: z.uuid(), ingredientId: z.uuid(), quantity: z.number(),
})) });
const receipt = z.object({ ...scope, receiptId: z.uuid(), lines: z.array(z.object({
  lineId: z.uuid(), rawName: z.string(), purchaseUnit: z.string(), quantity: z.number(),
})) });
const count = z.object({ ...scope, stocktakeId: z.uuid(), details: z.array(z.object({
  detailId: z.uuid(), name: z.string(), baseUnit: z.string(), diffQty: z.number().nullish(),
})) });
function mismatch(): never {
  throw new ApiError("Chứng từ không khớp với phát sinh ở chi nhánh này.", 502);
}
async function readLines(row: Movement, id: string, signal: AbortSignal) {
  const get = (path: string) => apiClient("/api/v1/" + path + "/" + id, { signal, cache: "no-store" });
  const check = (doc: { tenantId: string; branchId: string }, key: string) => {
    if (doc.tenantId !== row.tenantId || doc.branchId !== row.branchId || key !== id) mismatch();
  };
  if (row.refType === "PROCESS_LINE") {
    const doc = process.parse(await get("inventory/processing-documents"));
    check(doc, doc.documentId);
    if (!doc.lines.some(l => l.lineId === row.refId && l.ingredientId === row.ingredientId)) mismatch();
    const ingredients = new Map<string, Awaited<ReturnType<typeof ingredientDetail>>["ingredient"]>();
    for (const key of new Set(doc.lines.map(l => l.ingredientId))) {
      ingredients.set(key, (await ingredientDetail(key, signal)).ingredient);
    }
    return doc.lines.map(l => {
      const item = ingredients.get(l.ingredientId) ?? mismatch();
      return { key: l.lineId, name: item.name, quantity: l.quantity, unit: item.baseUnit };
    });
  }
  if (row.refType === "STOCKTAKE_DETAIL") {
    const doc = count.parse(await get("inventory/stocktakes"));
    check(doc, doc.stocktakeId);
    if (!doc.details.some(l => l.detailId === row.refId)) mismatch();
    return doc.details.map(l => ({ key: l.detailId, name: l.name, quantity: l.diffQty, unit: l.baseUnit }));
  }
  const doc = receipt.parse(await get("stock-receipts"));
  check(doc, doc.receiptId);
  if (row.refType === "PURCHASE_RECEIPT_LINE" && !doc.lines.some(l => l.lineId === row.refId)) mismatch();
  return doc.lines.map(l => ({ key: l.lineId, name: l.rawName, quantity: l.quantity, unit: l.purchaseUnit }));
}

const titles: Record<string, string> = {
  PURCHASE_RECEIPT_LINE: "Phiếu nhập", RECEIPT_REVERSAL_LINE: "Phiếu nhập gốc",
  STOCKTAKE_DETAIL: "Chênh lệch kiểm kê", STOCK_RECEIPT: "Tồn đầu kỳ",
};
export function MovementDocument({ row, label, person, unit }: {
  row: Movement; label: string; person: string; unit?: string;
}) {
  const [open, setOpen] = useState(false);
  const scope = useInventoryScope();
  const id = row.sourceDocumentId;
  const opening = row.refType === "STOCK_RECEIPT";
  const lines = useQuery({
    queryKey: [...scope.key, "movement-document", row.movementId, id],
    enabled: open && !!id && !opening, retry: false, gcTime: 0,
    queryFn: ({ signal }) => {
      if (!id || row.branchId !== scope.branchId || row.tenantId !== scope.tenantId) mismatch();
      return readLines(row, id, signal);
    },
  });
  return <details onToggle={e => setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer text-blue-700">{titles[row.refType ?? ""] ?? label} {shortCode(id ?? row.refId ?? "")}</summary>
    <p>Người ghi nhận · {person}</p>
    <p>Biến động · {formatQuantity(row.qtyChange)} {unit}</p>
    <p>Giá tại thời điểm ghi nhận · {formatCost(row.costAtMoment)}</p>
    {!opening && open && (!id ? <p>Chưa có liên kết đến chứng từ gốc.</p> :
      lines.isError ? <ReadError error={lines.error} retry={() => void lines.refetch()} /> :
      lines.isPending ? <p role="status">Đang tải chứng từ…</p> :
      <ul aria-label="Chi tiết chứng từ">{lines.data.map(line => <li key={line.key}>
        {line.name} · {line.quantity == null ? "Chưa xác định" : formatQuantity(line.quantity) + " " + line.unit}
      </li>)}</ul>)}
  </details>;
}
