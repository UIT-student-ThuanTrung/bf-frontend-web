import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { ApiError, apiClient } from "@/shared/api/client";
import { getSessionEpoch } from "@/shared/auth/session";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { balances, listIngredients } from "../api/inventory-api";
import { useInventoryScope } from "../api/use-inventory";
import { formatQuantity } from "../lib/inventory-format";

const lot = z.object({
  tenantId: z.uuid(), branchId: z.uuid(), ingredientId: z.uuid(), lotId: z.uuid(),
  producedAt: z.iso.datetime({ offset: true }).optional(), remainingQuantity: z.number().nonnegative(), expiresAt: z.iso.datetime({ offset: true }), blocked: z.boolean(),
});
export function expiryLabel(expiresAt: string, now: number) {
  const left = Date.parse(expiresAt) - now;
  return left <= 0 ? "Đã hết hạn" : left <= 72 * 3600000 ? "Sắp hết hạn" : "";
}
export function suggested(min: number, quantity: number) {
  return Math.max(0, Math.round((min - quantity) * 1000) / 1000);
}

export function StockAlerts() {
  const { key, epoch, tenantId, branchId, session } = useInventoryScope();
  const role = session?.claims.role;
  const enabled = !!branchId && (role === "OWNER" || role === "STOREKEEPER");
  const query = useQuery({
    queryKey: [...key, "alerts"], retry: false, enabled, gcTime: 0, refetchInterval: 60000,
    queryFn: async ({ signal }) => {
      const alerts: string[] = [];
      const expiring: { time: number; text: string; id: string }[] = [];
      const missing: string[] = [];
      const current = () => {
        if (epoch !== getSessionEpoch() || signal.aborted) throw new ApiError("Đã đổi phiên kho.", 403);
      };
      for (let page = 0; ; page++) {
        current();
        const data = await balances({ isActive: true }, page, 100, signal);
        for (const b of data.content) {
          if (b.minStock === 0) missing.push(b.name);
          if (b.belowMin && b.minStock > 0) alerts.push(b.name + " · Tồn " + formatQuantity(b.quantity) +
            " / " + formatQuantity(b.minStock) + " " + b.baseUnit + " · Gợi ý nhập " +
            formatQuantity(suggested(b.minStock, b.quantity)) + " " + b.baseUnit);
        }
        if (page + 1 >= data.totalPages) break;
      }
      for (let page = 0; ; page++) {
        current();
        const ingredients = await listIngredients("", true, page, 100, signal);
        for (const i of ingredients.content) {
          if (i.kind !== "SEMI_FINISHED") continue;
          current();
          const lots = lot.array().parse(await apiClient("/api/v1/inventory/production-lots", {
            signal, params: { ingredientId: i.ingredientId }, cache: "no-store",
          }));
          for (const l of lots) {
            if (l.tenantId !== tenantId || l.branchId !== branchId || l.ingredientId !== i.ingredientId)
              throw new ApiError("Sai phạm vi lô.", 403);
            const status = expiryLabel(l.expiresAt, Date.now());
            if (!status || !l.remainingQuantity || l.blocked) continue;
            expiring.push({ id: l.lotId, time: Date.parse(l.expiresAt), text: status + " · " + i.name + " · Lô " +
              l.lotId.slice(0, 8).toUpperCase() + (l.producedAt ? " · Sản xuất " +
              new Date(l.producedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "") + " · " + formatQuantity(l.remainingQuantity) + " " + i.baseUnit + " · HSD " +
              new Date(l.expiresAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) });
          }
        }
        if (page + 1 >= ingredients.totalPages) break;
      }
      current();
      return { entries: [...expiring.sort((a,b) => a.time - b.time), ...alerts], missing };
    },
  });
  if (!enabled) return null;
  if (query.isError) return <ReadError error={query.error} retry={() => void query.refetch()} />;
  const data = query.data;
  return <details open={!!data?.entries.length}>
    <summary>Cảnh báo tồn và hạn dùng {data && "(" + data.entries.length + ")"}</summary>
    <p>Hạn dùng theo lô bán thành phẩm trong 72 giờ tới. Nguyên liệu thô chưa có dữ liệu lô.</p>
    {data ? <>
      {data.entries.length ? <ul>{data.entries.map((entry, index) => typeof entry === "string" ? <li key={index}>{entry}</li> :
        <li key={entry.id}>
          {entry.text}
          <details className="text-sm">
            <summary className="cursor-pointer text-blue-700">Xem mã lô đầy đủ</summary>
            <code className="break-all">{entry.id}</code>
          </details>
        </li>)}</ul> :
        <p>Không có cảnh báo với dữ liệu hiện tại.</p>}
      {!!data.missing.length && <p>Ngưỡng bằng 0. Có thể thiết lập mức tồn tối thiểu cho {data.missing.join(", ")}.</p>}
    </> : <p>Đang kiểm tra tồn và hạn dùng…</p>}
  </details>;
}
