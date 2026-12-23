import { MessageBox } from "@/shared/ui/MessageBox";
import { useShiftLabel } from "./useShiftLabel";
import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { ApiError, errorMessage } from "@/shared/api/client";
import { getSessionSignal } from "@/shared/auth/session";
import { CurrencyInput } from "@/shared/ui/CurrencyInput";
import { Dialog } from "@/shared/ui/Dialog";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { useInventoryContext } from "@/features/inventory/components/InventoryContext";
import { useInventoryScope } from "@/features/inventory/api/use-inventory";
import { receiptDrawers } from "@/features/inventory/receipts/api/receipt-api";
import { pendingManual, readFile, submitManual, type Entry, type Manual } from "@/features/inventory/api/cashbook";

export function ManualDialog({ close, saved }: { close: () => void; saved: (item: Entry) => void }) {
  const scope = useInventoryScope();
  const { busy, run, online, branch } = useInventoryContext();
  const [retry, setRetry] = useState(pendingManual);
  const [fund, choose] = useState(retry?.fund ?? "CASH");
  const [amountRaw, setAmountRaw] = useState(retry?.amount ? String(retry.amount) : "");
  const [problem, report] = useState("");
  const cash = fund === "CASH";
  const shiftLabel = useShiftLabel(cash && !retry);
  const drawers = useQuery({ queryKey: [...scope.key, "cashbook", "drawers"], enabled: cash && !retry,
    queryFn: ({ signal }) => receiptDrawers(signal), retry: false, staleTime: 0 });
  const blocked = cash && !retry && (!drawers.data || drawers.isError || drawers.isFetching);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked || busy || !online) return;
    const data = new FormData(event.currentTarget);
    const file = event.currentTarget.querySelector<HTMLInputElement>('input[type="file"]')?.files?.[0];
    const signal = getSessionSignal();
    report("");
    try {
      const item = await run(async () => {
        if (retry) return submitManual(retry, signal);
        const category = String(data.get("category") ?? "").trim();
        if (!category) throw new ApiError("Nhập danh mục để ghi sổ.", 400);
        const value = String(data.get("amount") ?? "").replace(/[^0-9]/g, "");
        if (!/^[1-9]\d{0,13}$/.test(value)) throw new ApiError("Nhập số nguyên dương tối đa 14 chữ số.", 400);
        const shiftId = cash ? String(data.get("shift") || "") : "";
        if (cash && drawers.data?.length && !drawers.data.some(row => row.shiftId === shiftId)) throw new ApiError("Chọn két đang mở.", 400);
        const body: Manual = { operationId: crypto.randomUUID(), direction: String(data.get("direction")), category, fund,
          amount: Number(value), note: String(data.get("note") ?? "").trim() || null, shiftId: shiftId || null };
        if (file instanceof File && file.name) {
          if (!["image/jpeg", "image/png"].includes(file.type) || !file.size || file.size > 4194304) throw new ApiError("Chọn ảnh PNG hoặc JPEG tối đa 4 MiB.", 400);
          body.attachment = await readFile(file);
        }
        signal.throwIfAborted();
        return submitManual(body, signal);
      });
      if (!signal.aborted) saved(item);
    } catch (error) {
      if (signal.aborted) return;
      setRetry(pendingManual());
      report(errorMessage(error));
      if (cash && error instanceof ApiError && error.status === 409) void drawers.refetch();
    }
  }
  return <Dialog title="Tạo phiếu thu / chi" onClose={close} busy={busy}>
    <p>Chi nhánh {branch?.name}</p>
    <form onSubmit={submit}>
      <fieldset disabled={busy || !!retry}>
        <label>Loại phiếu<select name="direction" defaultValue={retry?.direction ?? "OUT"}><option value="OUT">Chi</option><option value="IN">Thu</option></select></label>
        <label>Quỹ ghi sổ<select value={fund} onChange={e => choose(e.target.value)}><option value="CASH">Tiền mặt</option><option value="BANK">Ngân hàng</option></select></label>
        {cash && !retry && (drawers.isError ? <ReadError error={drawers.error} retry={() => void drawers.refetch()} /> :
          !drawers.data ? <p role="status">Đang kiểm tra két…</p> : drawers.data.length ?
          <label>Két đang mở<select name="shift" required defaultValue=""><option value="">Chọn két</option>{drawers.data.map(d => <option key={d.shiftId} value={d.shiftId}>{shiftLabel(d.shiftId, d.label)}</option>)}</select></label>
          : <p>Không có két đang mở.</p>)}
        <div className="grid gap-1 text-xs font-semibold text-slate-700">
          <label htmlFor="cashbook-manual-amount">Số tiền (₫)</label>
          <CurrencyInput
            id="cashbook-manual-amount"
            name="amount"
            required
            allowEmpty
            value={amountRaw}
            onTextChange={(digits) => setAmountRaw(digits)}
            onValueChange={() => undefined}
          />
        </div>
        <label>Danh mục phiếu<input name="category" required maxLength={40} list="cash-categories" defaultValue={retry?.category} /></label>
        <label>Ghi chú<textarea name="note" maxLength={1000} defaultValue={retry?.note ?? ""} /></label>
        <label>Ảnh chứng từ<input name="file" type="file" accept="image/jpeg,image/png" /></label>
      </fieldset>
      {retry && <p role="alert">Chưa rõ kết quả ghi sổ. Thử lại để gửi đúng phiếu đang chờ. {retry.attachment && "Đã giữ ảnh."}</p>}
      {problem && <MessageBox tone="error">{problem}</MessageBox>}
      <button className="primary" disabled={!online || busy || blocked}>{busy ? "Đang ghi…" : retry ? "Gửi lại phiếu" : "Ghi sổ"}</button>
    </form>
  </Dialog>;
}
