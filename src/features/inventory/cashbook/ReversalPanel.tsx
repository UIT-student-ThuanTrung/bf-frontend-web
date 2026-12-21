import { MessageBox } from "@/shared/ui/MessageBox";
import { useShiftLabel } from "./useShiftLabel";
import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, errorMessage } from "@/shared/api/client";
import { getSessionSignal } from "@/shared/auth/session";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { useInventoryContext } from "@/features/inventory/components/InventoryContext";
import { useInventoryScope } from "@/features/inventory/api/use-inventory";
import { receiptDrawers } from "@/features/inventory/receipts/api/receipt-api";
import { money, reversalStatus, reverse, type Entry, type Reversal } from "@/features/inventory/api/cashbook";

export function ReversalPanel({ entry, select }: { entry: Entry; select: (id: string) => void }) {
  const scope = useInventoryScope();
  const key = [...scope.key, "cashbook"];
  const client = useQueryClient();
  const { busy, online, run } = useInventoryContext();
  const [active, start] = useState(false);
  const [retry, hold] = useState<Reversal>();
  const [problem, report] = useState("");
  const [saved, setSaved] = useState("");
  const cash = entry.fund === "CASH";
  const status = useQuery({ queryKey: [...key, entry.entryId, "reversal"], queryFn: ({ signal }) => reversalStatus(entry.entryId, signal), retry: false, staleTime: 0 });
  const shiftLabel = useShiftLabel(active && cash && !retry);
  const drawers = useQuery({ queryKey: [...key, "drawers"], enabled: active && cash && !retry && !saved,
    queryFn: ({ signal }) => receiptDrawers(signal), retry: false, staleTime: 0 });
  const blocked = !online || busy || (!retry && (status.isFetching || (cash && (!drawers.data?.length || drawers.isError || drawers.isFetching))));
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked) return;
    const data = new FormData(event.currentTarget);
    const body = retry ?? { operationId: crypto.randomUUID(), reason: String(data.get("reason") ?? "").trim(),
      shiftId: cash ? String(data.get("shift") ?? "") : undefined };
    if (!body.reason) return report("Cần ghi lý do đối ứng.");
    if (cash && !retry && !drawers.data?.some(d => d.shiftId === body.shiftId)) return report("Chọn két đang mở.");
    const signal = getSessionSignal();
    report("");
    try {
      const result = await run(() => reverse(entry, body, signal));
      if (signal.aborted || !result) return;
      setSaved(result.entryId); hold(undefined);
      void client.invalidateQueries({ queryKey: key });
    } catch (error) {
      if (signal.aborted) return;
      report(errorMessage(error));
      if (error instanceof ApiError && [400,403,409,422].includes(error.status)) {
        hold(undefined); void status.refetch(); if (cash) void drawers.refetch();
      } else hold(body);
    }
  }
  const linked = saved || status.data?.originalId || status.data?.reversalId;
  if (linked) return <button disabled={busy} onClick={() => select(linked)}>{status.data?.originalId ? "Phiếu gốc" : "Đã đối ứng"} #{linked}</button>;
  if (status.isError && !retry) return <ReadError error={status.error} retry={() => void status.refetch()} />;
  if (!status.data && !retry) return <p role="status">Đang kiểm tra đối ứng…</p>;
  if (entry.sourceType !== "MANUAL" || (!status.data?.eligible && !retry)) return <p role="status">{problem || "Phiếu không đủ điều kiện đối ứng."}</p>;
  if (!active) return <button disabled={busy || !online || status.isFetching} onClick={() => start(true)}>Lập phiếu đối ứng</button>;
  return <form onSubmit={submit}>
    <p>Đảo toàn bộ một lần vào kỳ hiện tại. {entry.direction === "IN" ? "Chi" : "Thu"} {money(entry.amount)}. Giữ nguyên biên bản ca cũ.</p>
    <fieldset disabled={busy || !!retry}>
      {cash && (drawers.isError ? <ReadError error={drawers.error} retry={() => void drawers.refetch()} /> :
        !drawers.data ? <p>Đang tải két…</p> : !drawers.data.length ? <p>Cần mở két trước khi đối ứng.</p> :
        <label>Két đang mở<select name="shift" required defaultValue=""><option value="">Chọn két</option>
          {drawers.data.map(d => <option key={d.shiftId} value={d.shiftId}>{shiftLabel(d.shiftId, d.label)}</option>)}</select></label>)}
      <label>Lý do đối ứng<input required maxLength={1000} name="reason" /></label>
    </fieldset>
    {problem && <MessageBox tone="error">{problem}</MessageBox>}
    <button disabled={blocked}>{retry ? "Gửi lại đúng phiếu đối ứng" : "Xác nhận đảo toàn bộ"}</button>
  </form>;
}
