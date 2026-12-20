import { MessageBox } from "@/shared/ui/MessageBox";
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { getSessionEpoch } from "@/shared/auth/session";
import { formatVnd } from "@/shared/lib/format";
import { errorMessage } from "@/shared/api/client";
import { activeQr, readBills, share, type Command, type Ticket } from "../api/tickets";

type Props = { order: Ticket; disabled: boolean; substitute: boolean; submit: (c: Command) => void;
  refresh: () => void; children: (number?: number, due?: number, last?: boolean) => ReactNode };

export function EqualBills({ order, disabled, substitute, submit, children, refresh }: Props) {
  const [draft, edit] = useState<string>();
  const [page, move] = useState(0);
  const [selected, choose] = useState<number>();
  const query = useQuery({
    queryKey: ["order-bills", getSessionEpoch(), order.orderId, order.version],
    queryFn: ({ signal }) => readBills(order, signal),
    staleTime: Infinity, gcTime: 0, retry: false,
  });
  if (query.isError) return <MessageBox tone="error" action={{ label: "Đọc lại bill", busy: disabled, run: () => { refresh(); void query.refetch(); } }}>
    {errorMessage(query.error)}
  </MessageBox>;
  if (!query.data) return <p role="status">Đang đọc thông tin bill…</p>;
  const { people, total, paid } = query.data;
  const preview = draft !== undefined;
  const count = preview ? Number(draft) : people;
  const valid = Number.isInteger(count) && count >= 2 && count <= Math.min(total, 2147483647);
  const closed = Object.entries(paid).filter(([n, amount]) => amount === share(total, people, Number(n))).length;
  const canSplit = !substitute && !activeQr(order.orderId) && !order.paidTotal && total >= 2 &&
    ["DRAFT", "PENDING"].includes(order.status);
  const start = page * 8;
  const due = selected && people ? share(total, people, selected) - (paid[selected] ?? 0) : 0;
  return <>
    {canSplit && !preview && <button disabled={disabled} onClick={() => {
      edit(String(people || 2)); move(0); choose(undefined);
    }}>{people ? "Chia lại" : "Chia đều"}</button>}
    {(people > 0 || preview) && <section className="cp4-panel">
      <h3>{preview ? "Xem trước" : "Từng bill"} · {formatVnd(total)}</h3>
      {preview && <label>Số người<input inputMode="numeric" value={draft} maxLength={10} disabled={disabled}
        onChange={e => { edit(e.target.value.replace(/\D/g, "")); move(0); }} /></label>}
      {!valid ? <p>Nhập ít nhất 2 người, mỗi bill tối thiểu 1 đồng.</p> : <>
        {Array.from({ length: Math.min(8, count - start) }, (_, offset) => {
          const n = start + offset + 1;
          const amount = share(total, count, n);
          const collected = paid[n] ?? 0;
          return <div key={n}>
            <p>Bill {n} · {formatVnd(amount)}</p>
            {!preview && <p>Đã thu {formatVnd(collected)} · {amount === collected ? "Đã đủ" : "Còn " + formatVnd(amount - collected)}</p>}
            {!preview && amount > collected && <button disabled={disabled} aria-pressed={selected === n}
              onClick={() => choose(n)}>Chọn bill {n}</button>}
          </div>;
        })}
        {count > 8 && <div className="cp4-actions">
          <button disabled={!page} onClick={() => move(page - 1)}>Trang trước</button>
          <span>{page + 1} / {Math.ceil(count / 8)}</span>
          <button disabled={start + 8 >= count} onClick={() => move(page + 1)}>Trang sau</button>
        </div>}
      </>}
      {preview && <div className="cp4-actions">
        <button disabled={disabled || !valid} onClick={() => submit({
          kind: "equal-bills", orderId: order.orderId, tableId: order.tableId, shiftId: order.shiftId,
          key: crypto.randomUUID(), version: order.version, body: { people: count, total },
        })}>Xác nhận chia đều</button>
        <button disabled={disabled} onClick={() => { edit(undefined); move(0); }}>Quay lại</button>
      </div>}
    </section>}
    {!preview && (!people || order.status === "PAID" || activeQr(order.orderId)
      ? children() : selected && due > 0 ? children(selected, due, closed === people - 1)
        : <p>Chọn bill còn dư để thu tiền.</p>)}
  </>;
}
