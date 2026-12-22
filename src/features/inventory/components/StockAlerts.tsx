import { useQuery } from "@tanstack/react-query";
import { ApiError } from "@/shared/api/client";
import { getSessionEpoch } from "@/shared/auth/session";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { balances } from "../api/inventory-api";
import { useInventoryScope } from "../api/use-inventory";
import { formatQuantity } from "../lib/inventory-format";

export function expiryLabel(expiresAt: string, now: number) {
  const left = Date.parse(expiresAt) - now;
  return left <= 0 ? "Đã hết hạn" : left <= 72 * 3600000 ? "Sắp hết hạn" : "";
}
export function suggested(min: number, quantity: number) {
  return Math.max(0, Math.round((min - quantity) * 1000) / 1000);
}

export function StockAlerts() {
  const { key, epoch, branchId, session } = useInventoryScope();
  const role = session?.claims.role;
  const enabled = !!branchId && (role === "OWNER" || role === "STOREKEEPER");
  const query = useQuery({
    queryKey: [...key, "alerts"], retry: false, enabled, gcTime: 0, refetchInterval: 60000,
    queryFn: async ({ signal }) => {
      const alerts: string[] = [];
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
      current();
      return { alerts, missing };
    },
  });
  if (!enabled) return null;
  if (query.isError) return <ReadError error={query.error} retry={() => void query.refetch()} />;
  const data = query.data;
  if (!data) return <p>Đang kiểm tra tồn kho…</p>;
  return <section className="my-4 grid gap-2" aria-label="Cảnh báo tồn kho">
    <h2 className="font-semibold">Cảnh báo tồn kho toàn chi nhánh</h2>
    <details>
      <summary className="text-blue-800">Cần nhập thêm ({data.alerts.length})</summary>
      {!data.alerts.length ? <p>Không có nguyên liệu cần nhập thêm.</p> :
        <ul className="divide-y">{data.alerts.map((text, index) => <li className="py-2" key={index}>{text}</li>)}</ul>}
    </details>
    {!!data.missing.length && <details><summary>Chưa đặt mức tồn tối thiểu ({data.missing.length})</summary>
      <p>{data.missing.join(", ")}</p></details>}
  </section>;
}
