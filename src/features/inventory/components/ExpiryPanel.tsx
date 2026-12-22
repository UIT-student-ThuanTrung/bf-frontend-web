import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiClient } from "@/shared/api/client";
import type { components } from "@/shared/api/generated/schema";
import { getSessionEpoch } from "@/shared/auth/session";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { useInventoryScope } from "../api/use-inventory";
import { formatQuantity } from "../lib/inventory-format";
import { useInventoryAction, useInventoryContext } from "./InventoryContext";
import { expiryLabel } from "./StockAlerts";

type Overview = components["schemas"]["ExpiryOverview"];
type Lot = components["schemas"]["ExpiryEntry"];
type Proposal = components["schemas"]["ExpiryProposal"];
const time = (value: string) => new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
const root = "/api/v1/inventory/expiry-requests";

export function ExpiryPanel() {
  const scope = useInventoryScope();
  const role = scope.session?.claims.role;
  if (!scope.branchId || !role || !["OWNER", "MANAGER", "STOREKEEPER"].includes(role)) return null;
  return <LotList key={JSON.stringify(scope.key)} keeper={role === "STOREKEEPER"} />;
}

function LotList({ keeper }: { keeper: boolean }) {
  const { key, tenantId, branchId, epoch } = useInventoryScope();
  const context = useInventoryContext();
  const cache = useQueryClient();
  const action = useInventoryAction();
  const [draft, setDraft] = useState<Proposal>();
  const [notice, setNotice] = useState("");
  const query = useQuery({
    queryKey: [...key, "expiry-lots"], retry: false, gcTime: 0, refetchInterval: 60000,
    queryFn: async ({ signal }) => {
      const data = await apiClient<Overview>("/api/v1/inventory/expiry-lots", { signal, cache: "no-store" });
      if (data.tenantId !== tenantId || data.branchId !== branchId || epoch !== getSessionEpoch())
        throw new ApiError("Chi nhánh đã thay đổi. Hãy tải lại danh sách lô.", 403);
      return data;
    },
  });
  if (query.isError) return <ReadError error={query.error} retry={() => void query.refetch()} />;
  if (!query.data) return <p>Đang kiểm tra hạn sử dụng…</p>;
  const { lots, requests } = query.data;
  const pending = requests.filter(r => r.status === "PENDING");
  const disabled = context.busy || !context.online || action.busy;
  function send(path: string, body: Proposal | { approve: boolean }, message: string) {
    setNotice("");
    void action.run(async signal => {
      if (epoch !== getSessionEpoch()) throw new ApiError("Phiên kho đã thay đổi.", 403);
      await apiClient(root + path, { method: "POST", body, signal });
      setDraft(undefined);
      setNotice(message);
      await cache.invalidateQueries({ queryKey: key });
    });
  }
  function row(l: Lot) {
    const raw = l.kind === "RAW";
    const waiting = pending.some(r => r.lotId === l.lotId);
    return <li className="py-3 grid gap-2" key={l.lotId}>
      <div><strong>{l.name} · Lô {l.lotCode}</strong> · Còn {formatQuantity(l.remaining)} {l.unit}</div>
      <p className="inventory-meta">{raw ? "Nhập" : "Sản xuất"} {time(l.receivedAt)} · Hạn dùng {raw
        ? new Date(Date.parse(l.expiresAt) - 1).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
        : time(l.expiresAt)}</p>
      {!raw && <details><summary>Xem mã lô đầy đủ</summary><code className="break-all">{l.lotId}</code></details>}
      {waiting ? <strong>Đang chờ duyệt hủy</strong> : keeper && l.expired && (draft?.lotId === l.lotId ?
        <form className="flex flex-wrap items-end gap-3" onSubmit={e => {
          e.preventDefault();
          send("", draft, "Đã gửi đề nghị. Tồn kho chỉ giảm khi được duyệt.");
        }}>
          <label>Số lượng hủy ({l.unit})<input required type="number" min="0.001" max={l.remaining} step="0.001"
            value={draft.quantity || ""} onChange={e => setDraft({ ...draft, quantity: Number(e.target.value) })} /></label>
          <label>Lý do hủy<input required maxLength={250} value={draft.reason}
            onChange={e => setDraft({ ...draft, reason: e.target.value })} /></label>
          <button disabled={disabled || !draft.reason.trim()}>Gửi đề nghị</button>
          <button disabled={disabled} type="button" onClick={() => setDraft(undefined)}>Bỏ qua</button>
        </form> :
        <button type="button" className="justify-self-start" disabled={disabled}
          onClick={() => setDraft({ requestId: crypto.randomUUID(), lotId: l.lotId, quantity: l.remaining, reason: "Hết hạn sử dụng" })}>Đề nghị hủy</button>)}
    </li>;
  }
  const groups = [
    { label: "Đã hết hạn", color: "text-red-800", items: lots.filter(l => l.expired) },
    { label: "Sắp hết hạn", color: "text-amber-800", items: lots.filter(l => !l.expired && expiryLabel(l.expiresAt, Date.now())) },
    { label: "Các lô còn hạn khác", color: "", items: lots.filter(l => !l.expired && !expiryLabel(l.expiresAt, Date.now())) },
  ];
  return <section className="my-4 grid gap-2" aria-label="Hạn sử dụng theo lô">
    <h2 className="font-semibold">Hạn sử dụng theo lô</h2>
    <p className="inventory-meta">Toàn chi nhánh · Cảnh báo trước 72 giờ. Chỉ gồm lô nhập mua có hạn dùng và lô bán thành phẩm. Hết hạn không tự trừ kho.</p>
    {action.message ? <p role="alert">{action.message}</p> : notice && <p role="status">{notice}</p>}
    {groups.map(g => <details key={g.label}>
      <summary className={g.items.length ? g.color : ""}>{g.label} ({g.items.length})</summary>
      {g.items.length ? <ul className="divide-y">{g.items.map(row)}</ul> : <p>Không có lô trong nhóm này.</p>}
    </details>)}
    <details>
      <summary>Đề nghị hủy · {pending.length} chờ duyệt</summary>
      {!requests.length && <p>Chưa có đề nghị hủy.</p>}
      {requests.map(r => <div key={r.requestId} className="border-b py-3">
        <strong>{r.name} · Lô {r.lotCode} · {formatQuantity(r.quantity)} {r.unit}</strong>
        <p>{time(r.requestedAt)} · {r.reason}</p>
        <p>{r.status === "PENDING" ? "Chờ duyệt" : r.status === "APPROVED" ? "Đã duyệt hủy" : "Đã từ chối"} {r.decidedAt && time(r.decidedAt)}</p>
        {!keeper && r.status === "PENDING" && <div className="flex gap-2">
          {[true, false].map(approve => <button key={String(approve)} type="button" disabled={disabled} onClick={() => {
            if (window.confirm((approve ? "Duyệt hủy và trừ kho " : "Từ chối hủy ") + formatQuantity(r.quantity) + " " + r.unit + " " + r.name + " · Lô " + r.lotCode + "?"))
              send("/" + r.requestId + "/decision", { approve }, approve ? "Đã duyệt và ghi giảm tồn kho." : "Đã từ chối. Tồn kho giữ nguyên.");
          }}>{approve ? "Duyệt hủy" : "Từ chối"}</button>)}
        </div>}
      </div>)}
    </details>
  </section>;
}
