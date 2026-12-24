import { MessageBox } from "@/shared/ui/MessageBox";
import { Upload } from "lucide-react";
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
    <p className="m-0 mb-3 text-xs font-medium text-slate-500">Chi nhánh <strong className="text-slate-700">{branch?.name}</strong></p>
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={busy || !!retry} className="!border-0 !p-0 !shadow-none space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Loại phiếu<select name="direction" defaultValue={retry?.direction ?? "OUT"}><option value="OUT">Chi</option><option value="IN">Thu</option></select></label>
          <label>Quỹ ghi sổ<select value={fund} onChange={e => choose(e.target.value)}><option value="CASH">Tiền mặt</option><option value="BANK">Ngân hàng</option></select></label>
        </div>
        {cash && !retry && (drawers.isError ? <ReadError error={drawers.error} retry={() => void drawers.refetch()} /> :
          !drawers.data ? <p role="status" className="m-0 text-xs text-slate-500">Đang kiểm tra két…</p> : drawers.data.length ?
          <label>Két đang mở<select name="shift" required defaultValue=""><option value="">Chọn két</option>{drawers.data.map(d => <option key={d.shiftId} value={d.shiftId}>{shiftLabel(d.shiftId, d.label)}</option>)}</select></label>
          : <p className="m-0 text-xs text-slate-500">Không có két đang mở.</p>)}
        <div className="grid gap-3 sm:grid-cols-2 items-start">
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
        </div>
        <label>Ghi chú<textarea name="note" rows={2} maxLength={1000} defaultValue={retry?.note ?? ""} /></label>
        <div className="flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-4 text-center transition hover:border-blue-400 hover:bg-blue-50/40">
          <Upload className="h-4 w-4 text-slate-400" aria-hidden="true" />
          <label className="!inline-flex cursor-pointer items-center justify-center text-sm font-semibold text-blue-700 hover:underline">
            Ảnh chứng từ
            <input name="file" type="file" accept="image/jpeg,image/png" className="sr-only" />
          </label>
          <span className="text-xs text-slate-500">PNG hoặc JPEG · tối đa 4 MiB (không bắt buộc)</span>
        </div>
      </fieldset>
      {retry && <p role="alert" className="inventory-warning !m-0">Chưa rõ kết quả ghi sổ. Thử lại để gửi đúng phiếu đang chờ. {retry.attachment && "Đã giữ ảnh."}</p>}
      {problem && <MessageBox tone="error">{problem}</MessageBox>}
      <div className="flex justify-end border-t border-slate-100 pt-3">
        <button className="primary" disabled={!online || busy || blocked}>{busy ? "Đang ghi…" : retry ? "Gửi lại phiếu" : "Ghi sổ"}</button>
      </div>
    </form>
  </Dialog>;
}
