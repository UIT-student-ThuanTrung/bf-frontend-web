import { useState } from "react";
import { skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/shared/api/client";
import { getSessionEpoch } from "@/shared/auth/session";
import { useSession } from "@/shared/auth/useSession";
import { shortCode } from "@/shared/auth/useStaffNames";
import { formatVnd } from "@/shared/lib/format";
import { Dialog } from "@/shared/ui/Dialog";
import type { KitchenLine } from "../api/ready";
import { ProductPhoto } from "@/features/catalog/ProductPhoto";
import type { Ticket, menu } from "../api/tickets";

const steps = {
  DRAFT: ["Nháp · Chưa gửi", "bg-slate-100 text-slate-700"],
  QUEUED: ["Đã gửi bếp", "bg-blue-50 text-blue-800"],
  IN_PROGRESS: ["Đang làm", "bg-amber-50 text-amber-900"],
  DONE: ["Đã xong · Chờ phục vụ", "bg-emerald-100 text-emerald-900"],
  SERVED: ["Đã phục vụ", "bg-slate-100 text-slate-600"],
  CANCELLED: ["Đã hủy", "bg-red-50 text-red-800"],
  UNKNOWN: ["Chưa xác minh bếp", "bg-orange-50 text-orange-900"],
};
type Target = "DONE" | "SERVED";
type Choice = { id: string; target: Target; name: string };
type Props = {
  order: Ticket;
  disabled: boolean;
  unavailable: boolean;
  lines?: Map<string, KitchenLine>;
  refresh: () => Promise<void>;
};

export function ServiceProgress({ order, disabled, lines, unavailable, refresh }: Props) {
  const role = useSession()?.claims.role;
  const cache = useQueryClient();
  const [choice, choose] = useState<Choice>();
  const [filter, setFilter] = useState("Tất cả");
  const update = useMutation({
    retry: false,
    mutationFn: ({ id, target }: Choice) => apiClient("/api/v1/kitchen/items/" + id + "/manual-status", {
      method: "POST", params: { target },
    }),
    onSettled: async () => {
      choose(undefined);
      await refresh();
      await cache.invalidateQueries({ queryKey: ["waiter-ready"] });
    },
  });
  const { data: products } = useQuery<Awaited<ReturnType<typeof menu>>>({
    queryKey: ["pos-menu", getSessionEpoch()], queryFn: skipToken,
  });
  const images = new Map(products?.flatMap(product =>
    product.variants.map(variant => [variant.id, product.imageUrl] as const)));
  const rows = order.items.map(item => {
    const line = unavailable ? undefined : lines?.get(item.orderItemId);
    const status: keyof typeof steps = item.status === "DRAFT" || item.status === "CANCELLED" ? item.status
      : line?.status ?? (order.batches?.length ? "UNKNOWN" : item.status);
    const category = status === "DONE" ? "Chờ phục vụ" : status === "SERVED" ? "Đã phục vụ" :
      status === "QUEUED" || status === "IN_PROGRESS" ? "Đang chuẩn bị" : steps[status][0];
    const manual = line?.serviceMode === "MANUAL" || line?.serviceMode === "PRINTER";
    const actionable = manual && (role === "CASHIER" || role === "WAITER") &&
      ["QUEUED", "IN_PROGRESS", "DONE"].includes(status) && line?.id;
    const dish = item.quote.productName ?? item.quote.variantName ?? "Món chưa có tên";
    const name = item.quantity + " × " + dish + (item.quote.productName && item.quote.variantName ? " " + item.quote.variantName : "");
    return { item, line, status, category, actionable, name, manual };
  });
  if (!rows.length) return <p>Đơn chưa có món.</p>;
  const groups = [...new Set(rows.map(r => r.category))];
  const active = groups.includes(filter) ? filter : "Tất cả";
  const valid = choice && rows.some(r => r.actionable === choice.id && r.name === choice.name
    && !(choice.target === "DONE" && r.status === "DONE"));
  return <>
    {groups.length > 1 && <details><summary>Lọc tiến độ · {active}</summary><div className="flex flex-wrap gap-2" role="group" aria-label="Lọc tiến độ món">
      {["Tất cả", ...groups].map(group => <button key={group} type="button" aria-pressed={active === group}
        className={active === group ? "primary" : ""} onClick={() => setFilter(group)}>
        {group} · {rows.reduce((sum, r) => sum + (group === "Tất cả" || r.category === group ? r.item.quantity : 0), 0)}
      </button>)}
    </div></details>}
    {update.isError && <p role="alert">Chưa xác nhận được kết quả. Kiểm tra trạng thái món trước khi thử lại.</p>}
    {(["Mới thêm", "Đã gửi bếp", "Đã hủy"] as const).map(group => {
      const visible = rows.filter(r => (active === "Tất cả" || r.category === active) &&
        (r.status === "DRAFT" ? "Mới thêm" : r.status === "CANCELLED" ? "Đã hủy" : "Đã gửi bếp") === group);
      if (!visible.length) return null;
      return <div key={group} className="desk-group">
        <h3>{group} · {visible.reduce((sum, r) => sum + r.item.quantity, 0)} món</h3>
        {visible.map(({ item, line, status, name, actionable, manual }) =>
          <article key={item.orderItemId}>
            {images.get(item.quote.variantId) && <div className="desk-thumb"><ProductPhoto url={images.get(item.quote.variantId)} /></div>}
            <div className="desk-row">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>{name}</strong>
                <span className={"rounded-full px-3 py-1 text-sm font-semibold " + steps[status][1]}>{steps[status][0]}</span>
              </div>
              <p>{formatVnd(item.quote.unitPriceSnapshot)}{item.quantity > 1 && " / món"}{manual && (line?.serviceMode === "PRINTER" ? " · Phiếu in" : " · Báo bếp trực tiếp")}</p>
              {item.quote.options.map(o => <p key={o.optionItemId}>{o.optionName ?? shortCode(o.optionItemId)} · {formatVnd(o.priceDeltaSnapshot)}</p>)}
              {item.note && <p className="desk-note">{item.note}</p>}
              {actionable && <div className="mt-1 flex flex-wrap gap-2">
                {status !== "DONE" && <button type="button" disabled={disabled || update.isPending}
                  onClick={() => choose({ id: actionable, target: "DONE", name })}>Xác nhận đã xong</button>}
                <button type="button" className="primary" disabled={disabled || update.isPending}
                  onClick={() => choose({ id: actionable, target: "SERVED", name })}>Xác nhận đã phục vụ</button>
              </div>}
            </div>
          </article>)}
      </div>;
    })}
    {choice && <Dialog title={choice.target === "DONE" ? "Món đã làm xong?" : "Đã giao đủ cho khách?"}
      busy={update.isPending} onClose={() => choose(undefined)}>
      <p className="my-3">{choice.name}</p>
      {valid ? <button type="button" className="primary" disabled={disabled || update.isPending}
        onClick={() => update.mutate(choice)}>Xác nhận cả dòng</button> : <p>Trạng thái đã thay đổi. Vui lòng kiểm tra lại.</p>}
    </Dialog>}
  </>;
}
