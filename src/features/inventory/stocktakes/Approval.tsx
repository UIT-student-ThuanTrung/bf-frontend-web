import { MessageBox } from "@/shared/ui/MessageBox";
import { useState } from "react";
import { useInventoryAction } from "../components/InventoryContext";
import { reconcile, type Change, type Period, type Quote, type Valuation } from "./api";

export function Approval({ period, manager, write }: {
  period: Period; manager: boolean; write: (change: Change) => void;
}) {
  const [result, show] = useState<{ quote: Quote; valuation: Valuation }>();
  const action = useInventoryAction();
  const lines = new Map(period.details.map(d => [d.detailId, d]));
  const quote = result?.quote;
  const conflict = manager && quote?.managerParticipated && quote.lines.some(l => l.diffQty !== 0);
  const pending = quote?.lines.some(l => l.diffQty !== 0 && (l.valuationStatus !== "KNOWN" || l.postingCost == null));
  return <section className="space-y-3">
    <h3 className="font-semibold">Đối soát trước khi duyệt</h3>
    <form onChange={() => show(undefined)} onSubmit={e => {
      e.preventDefault();
      show(undefined);
      const data = new FormData(e.currentTarget);
      const valuation: Valuation = { unitCostOverrides: {} };
      for (const d of period.details) {
        const value = data.get(d.detailId);
        if (value) valuation.unitCostOverrides[d.detailId] = Number(value);
      }
      const note = String(data.get("note") ?? "").trim();
      if (Object.keys(valuation.unitCostOverrides).length) {
        if (!note) { action.setMessage("Cần lý do thay giá."); return; }
        valuation.overrideReason = note;
      }
      void action.run(async signal => {
        const reviewed = await reconcile(period, valuation, signal);
        if (!signal.aborted) show({ quote: reviewed, valuation });
      });
    }}>
      {period.details.some(d => (d.diffQty ?? 0) > 0) && <details>
        <summary>Thay giá nhập thừa khi cần</summary>
        {period.details.filter(d => (d.diffQty ?? 0) > 0).map(d =>
          <label key={d.detailId}>Giá thay thế · {d.name}<input name={d.detailId} type="number" min="0" step="0.01" max="999999999999.99" /></label>)}
        <label>Lý do thay giá<input name="note" maxLength={500} /></label>
      </details>}
      <button>Xem đối soát</button>
    </form>
    {action.message && <MessageBox tone="error">{action.message}</MessageBox>}
    {result && <>
      {result.quote.lines.map(l => <article className="rounded-lg border p-3" key={l.detailId}>
        <strong>{lines.get(l.detailId)?.name} · {lines.get(l.detailId)?.baseUnit}</strong>
        <p>Đầu kỳ {l.systemQty} · Đếm quy đổi {l.countedQty} · Lệch {l.diffQty}</p>
        <p>Phát sinh {l.changesSinceSnapshot} · Hiện tại {l.currentQty} · Dự kiến {l.projectedQty}</p>
        <p>Giá ghi sổ {l.postingCost ?? "Chưa có giá"}</p>
      </article>)}
      {pending && <p role="alert">Chưa có giá ghi sổ cho dòng chênh lệch.</p>}
      {conflict && <p role="alert">Quản lý đã tham gia đếm. Cần người duyệt khác.</p>}
      {!pending && !conflict && <form onSubmit={e => {
        e.preventDefault();
        const ref = String(new FormData(e.currentTarget).get("ref")).trim();
        if (ref) write({ kind: "approve", period, body: {
          reviewFingerprint: result.quote.fingerprint, valuation: result.valuation, physicalReconciliationReference: ref,
        } });
      }}>
        <label>Mã xác nhận đã đối soát vật lý và chứng từ muộn<input name="ref" required maxLength={500} /></label>
        <button className="primary">Duyệt và cân bằng kho</button>
      </form>}
    </>}
  </section>;
}
