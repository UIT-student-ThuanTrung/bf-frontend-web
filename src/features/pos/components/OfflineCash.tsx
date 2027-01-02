import { MessageBox } from "@/shared/ui/MessageBox";
import { useEffect, useRef, useState } from "react";
import { WifiOff } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, errorMessage } from "@/shared/api/client";
import { getSessionSignal } from "@/shared/auth/session";
import { formatVnd } from "@/shared/lib/format";
import { Dialog } from "@/shared/ui/Dialog";
import { cashScope, pendingCash, prepareCash, replayCash, storeCash, total, type CashSale } from "../api/offlineCash";
import type { PosTable } from "../types";
import "./ticket.css";

function print(row: CashSale) {
  const tab = window.open("", "_blank", "width=420,height=580");
  if (!tab) return false;
  tab.opener = null;
  const receipt = tab.document.createElement("pre");
  receipt.style.whiteSpace = "pre-wrap";
  receipt.textContent = [
    "PHIẾU TẠM · " + row.label, row.orderId, new Date(row.at).toLocaleString("vi-VN"),
    ...row.lines.map(l => l.name + " × " + l.quantity + "   " + formatVnd(l.price * l.quantity)),
    "Đã nhận tiền mặt " + formatVnd(row.paid), "Chờ đồng bộ · Không thu lại tiền",
  ].join("\n");
  tab.document.body.append(receipt);
  tab.print();
  return true;
}

export function OfflineCash({ tables }: { tables: PosTable[] }) {
  const [scope] = useState(cashScope);
  const cache = useQueryClient();
  const [online, connect] = useState(navigator.onLine);
  const [open, show] = useState(false);
  const [catalog, setCatalog] = useState<Awaited<ReturnType<typeof prepareCash>>>();
  const [lines, setLines] = useState<CashSale["lines"]>([]);
  const [table, choose] = useState("");
  const [pending, list] = useState<CashSale[]>([]);
  const [busy, working] = useState(false);
  const [loading, preparing] = useState(false);
  const [message, notify] = useState("");
  const [attempt, retry] = useState(0);
  const saving = useRef(false);
  useEffect(() => {
    const change = () => { connect(navigator.onLine); if (!navigator.onLine) show(true); };
    window.addEventListener("offline", change);
    window.addEventListener("online", change);
    return () => { window.removeEventListener("offline", change); window.removeEventListener("online", change); };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, getSessionSignal()]);
    async function sync() {
      try {
        const rows = pendingCash(scope);
        list(rows);
        if (!online || !navigator.onLine || !rows.length) return;
        working(true);
        for (const row of rows) {
          if (row.conflict || signal.aborted || !navigator.onLine) continue;
          try {
            await replayCash(scope, row, signal);
            signal.throwIfAborted();
            localStorage.removeItem(scope + row.orderId);
            notify("Đã đồng bộ " + row.label + " · " + formatVnd(row.paid));
            void cache.invalidateQueries({ queryKey: ["tables", "overview"] });
            void cache.invalidateQueries({ queryKey: ["takeaway-queue"] });
          } catch (error) {
            if (signal.aborted) return;
            if (error instanceof ApiError && [400, 403, 404, 409, 412, 422, 428].includes(error.status)) {
              localStorage.setItem(scope + row.orderId, JSON.stringify({ ...row, conflict: true }));
              show(true);
            } else {
              notify("Chưa xác nhận đồng bộ. Kiểm tra mạng rồi thử lại cùng mã đơn.");
              break;
            }
          }
        }
      } catch {
        if (!signal.aborted) notify("Không đọc được đơn lưu trên thiết bị. Cần đối soát tại quầy.");
      } finally {
        if (!signal.aborted) {
          working(false);
          try { list(pendingCash(scope)); } catch { show(true); }
        }
      }
    }
    void sync();
    return () => controller.abort();
  }, [scope, online, attempt, cache]);

  async function prepare() {
    preparing(true);
    const signal = getSessionSignal();
    try {
      const result = await prepareCash(signal);
      if (!signal.aborted) {
        setCatalog(result);
        notify(result.items.length ? "Đã tải thực đơn cho ca này." : "Không có món đủ điều kiện.");
      }
    } catch (e) { notify(errorMessage(e)); }
    finally { preparing(false); }
  }

  const available = tables.filter(t => t.status === "AVAILABLE" && !t.locked && !t.orderId &&
    !pending.some(r => r.tableId === t.id));
  const amount = total(lines);
  function receive() {
    const seat = available.find(t => t.id === table);
    if (saving.current || !catalog || !lines.length || (table && !seat) || navigator.onLine) return;
    saving.current = true;
    try {
      storeCash(scope, { orderId: crypto.randomUUID(), tableId: seat?.id ?? null,
        label: seat?.name ?? "Mang đi", shiftId: catalog.shiftId, paid: amount, lines,
        at: Date.now(), createKey: crypto.randomUUID(), payKey: crypto.randomUUID() });
      setLines([]); choose(""); list(pendingCash(scope));
      notify("Đã lưu trên thiết bị. Không thu lại tiền khi đồng bộ.");
    } catch (error) {
      notify(error instanceof ApiError ? error.message : "Không lưu được. Kiểm tra dung lượng, đồng bộ ngay. Không nhận thêm tiền.");
    } finally { saving.current = false; }
  }

  const status = !online ? "Offline · Chỉ tiền mặt" : busy ? "Đang đồng bộ" :
    pending.some(r => r.conflict) ? "Cần đối soát" : "Bán ngoại tuyến";
  const needsAttention = !online || pending.length > 0;
  return <>
    <div className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
          needsAttention
            ? "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
        }`}
        onClick={() => show(true)}
      >
        <WifiOff className={`h-4 w-4 ${needsAttention ? "text-amber-600" : "text-slate-400"}`} aria-hidden="true" />
        {status} · {pending.length} đơn chờ
      </button>
      {!open && message && <MessageBox>{message}</MessageBox>}
    </div>
    {open && <Dialog title={status} onClose={() => show(false)} busy={loading}>
      <div className="sale-ticket">
        {online && <button disabled={loading || busy || !!lines.length} onClick={() => void prepare()}>
          {loading ? "Đang tải…" : "Tải thực đơn cho ca này"}</button>}
        <p>Đơn mới, món không bắt buộc tùy chọn. In phiếu tạm qua máy in nội bộ. Không gửi lại bếp khi có mạng.</p>
        {message && <MessageBox>{message}</MessageBox>}
        {catalog && <p>{catalog.label} · {catalog.items.length} lựa chọn</p>}
        {!online && !catalog && <p role="alert">Chưa tải thực đơn. Cần kết nối để chuẩn bị ca.</p>}
        {!online && catalog && <section>
          <label>Nhận tại<select value={table} onChange={e => choose(e.target.value)}>
            <option value="">Mang đi</option>
            {available.map(t => <option key={t.id} value={t.id}>{t.area} · {t.name}</option>)}
          </select></label>
          <div className="cp4-actions">{catalog.items.map(item =>
            <button key={item.variantId} disabled={pending.length >= 100 || lines.length >= 50}
              onClick={() => setLines(prev => prev.some(l => l.variantId === item.variantId)
                ? prev.map(l => l.variantId === item.variantId ? { ...l, quantity: Math.min(l.quantity + 1, 99) } : l)
                : [...prev, { ...item, quantity: 1, key: crypto.randomUUID() }])}>{item.name} · {formatVnd(item.price)}</button>)}</div>
          {pending.length >= 100 && <p role="alert">Đã đủ 100 đơn. Cần kết nối và đồng bộ ngay.</p>}
          {lines.map(l => <div key={l.key}>{l.name} × {l.quantity}
            <button onClick={() => setLines(lines.filter(i => i.key !== l.key))}>Bỏ dòng</button></div>)}
          <button disabled={!amount || pending.length >= 100 || (!!table && !available.some(t => t.id === table))}
            onClick={receive}>Đã nhận đủ tiền mặt · {formatVnd(amount)}</button>
        </section>}
        {online && !!lines.length && <p role="alert">Mạng đã trở lại. Đơn chưa thu tiền cần nhập tại POS trực tuyến.
          <button onClick={() => { setLines([]); choose(""); }}>Bỏ lựa chọn</button></p>}
        {pending.map(row => <article key={row.orderId}>
          <strong>{row.label} · {formatVnd(row.paid)}</strong>
          {row.conflict && <p role="alert">Bàn đã có đơn khác, ca hoặc giá đã đổi. Giữ nguyên đơn trên máy chủ, không gộp.
            Đối soát tại quầy trước khi xử lý. Không thu thêm tiền.</p>}
          <button onClick={() => { if (!print(row)) notify("Cần cho phép mở cửa sổ in."); }}>In phiếu tạm</button>
        </article>)}
        {online && pending.some(r => !r.conflict) && <button disabled={busy} onClick={() => retry(n => n + 1)}>Thử đồng bộ lại</button>}
      </div>
    </Dialog>}
  </>;
}
