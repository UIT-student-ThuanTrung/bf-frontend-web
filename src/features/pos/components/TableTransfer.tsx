import { useState } from "react";
import type { Command, Ticket } from "../api/tickets";
import type { PosTable } from "../types";

const actions = {
  "move-table": "Chuyển bàn",
  "move-items": "Chuyển món",
  merge: "Gộp bàn",
  split: "Tách theo món",
};
type Kind = keyof typeof actions;

export function TableTransfer({ order, tables, waiter, disabled, submit }: {
  order: Ticket; tables: PosTable[]; waiter: boolean; disabled: boolean; submit: (command: Command) => void;
}) {
  const [mode, select] = useState<Kind>("move-table");
  const [destination, setDestination] = useState("");
  const [selected, setLines] = useState<string[]>([]);
  const [review, confirm] = useState<Command>();
  const active = order.items.filter(i => i.status !== "CANCELLED");
  const chooseLines = mode !== "move-table";
  const choices = tables.filter(t => t.id !== order.tableId && !t.locked &&
    (mode === "merge" ? t.status === "SERVING" && !!t.orderId : t.status === "AVAILABLE" && !t.orderId));
  const target = choices.find(t => t.id === destination);
  const allowed = !chooseLines || (selected.length > 0 && (mode === "merge" || selected.length < active.length));
  const source = tables.find(t => t.id === order.tableId);
  const busy = disabled || !!review;
  function prepare() {
    if (!target || !allowed || busy) return;
    const common = { tableId: order.tableId, orderId: order.orderId, shiftId: order.shiftId,
      key: crypto.randomUUID(), version: order.version };
    if (mode === "move-table") {
      confirm({ ...common, kind: mode, body: { targetTableId: target.id } });
    } else if (mode === "merge") {
      if (waiter || !target.orderId) return;
      confirm({ ...common, kind: mode, targetTable: target.id,
        body: { targetOrderId: target.orderId, orderItemIds: selected } });
    } else {
      confirm({ ...common, kind: mode,
        body: { newOrderId: crypto.randomUUID(), newTableId: target.id, orderItemIds: selected } });
    }
  }
  const unchanged = target && (review?.kind !== "merge" || target.orderId === review.body.targetOrderId);
  return <details className="cp4-panel">
    <summary>Thao tác bàn</summary>
    <div className="cp4-actions">{(["move-table","move-items","merge","split"] as const).filter(k =>
      !waiter || k === "move-table" || k === "move-items").map(k =>
      <button key={k} aria-pressed={mode === k} disabled={busy || (k !== "move-table" && !active.length)}
        onClick={() => { select(k); setDestination(""); setLines(k === "merge" ? active.map(i => i.orderItemId) : []); }}>
        {actions[k]}</button>)}</div>
    <label>Bàn đích<select value={destination} disabled={busy} onChange={e => setDestination(e.target.value)}>
      <option value="">{choices.length ? "Chọn bàn" : "Không có bàn phù hợp"}</option>
      {choices.map(t => <option key={t.id} value={t.id}>{t.area} · {t.name}</option>)}
    </select></label>
    {chooseLines && <fieldset disabled={busy}><legend>Chọn nguyên dòng món</legend>
      {active.map(i => <label key={i.orderItemId}>
        <input type="checkbox" checked={selected.includes(i.orderItemId)}
          onChange={e => setLines(e.target.checked ? [...selected, i.orderItemId] : selected.filter(id => id !== i.orderItemId))} />
        {i.quantity} × {i.quote.productName || i.quote.variantName || i.orderItemId} {i.note}
      </label>)}
      {mode !== "merge" && <p>Giữ lại ít nhất một dòng tại bàn gốc. Dùng Chuyển bàn nếu chuyển toàn bộ.</p>}
    </fieldset>}
    {!review ? <button disabled={disabled || !allowed || !target} onClick={prepare}>Kiểm tra bàn đích</button>
      : <div>
        {unchanged ? <p>{actions[mode]} · {source?.name} → {target?.area} · {target?.name} · {chooseLines ? selected.length : active.length} dòng món</p>
          : <p role="alert">Bàn đích đã thay đổi. Chọn lại bàn.</p>}
        <button disabled={disabled || !unchanged} onClick={() => { confirm(undefined); submit(review); }}>
          Xác nhận {actions[mode].toLowerCase()}</button>
        <button disabled={disabled} onClick={() => confirm(undefined)}>Chọn lại</button>
      </div>}
  </details>;
}
