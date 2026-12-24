import { MessageBox } from "@/shared/ui/MessageBox";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { env } from "@/shared/config/env";
import { formatVnd } from "@/shared/lib/format";
import { paymentQrImage } from "@/shared/lib/payment-qr";
import type { components } from "@/shared/api/generated/schema";
import "../components/ticket.css";

type Dish = components["schemas"]["Order_GuestDish"];
type View = components["schemas"]["Order_GuestView"];
type Line = { variant: string; quantity: number; options: string[] };

function session() {
  const invite = location.hash.slice(1) || sessionStorage.getItem("guest.invite");
  if (!invite || !/^[a-f0-9-]{36}$/i.test(invite)) return null;
  const device = sessionStorage.getItem("guest.device") || crypto.randomUUID();
  sessionStorage.setItem("guest.device", device);
  sessionStorage.setItem("guest.invite", invite);
  return { invite, device };
}

async function request(identity: ReturnType<typeof session>, signal?: AbortSignal, lines?: Line[], requestQr = false) {
  if (!identity) throw new Error("Vui lòng quét mã tại bàn.");
  const response = await fetch(env.VITE_API_GATEWAY_URL + "/api/v1/orders/guest-entry", {
    signal, credentials: "omit", method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...identity, lines, requestQr }),
  });
  if (!response.ok) throw new Error(response.status === 429 ? "Quá nhiều thao tác. Hãy chờ một phút." :
    response.status === 404 || response.status === 403 ? "Mã hết hạn hoặc đã được dùng. Vui lòng hỏi thu ngân." :
      "Chưa xác nhận được đơn. Vui lòng kiểm tra với thu ngân.");
  return (await response.json()).data as View;
}

function amount(d: Dish, ids: string[]) {
  return (d.price ?? 0) + d.groups.flatMap(g => g.options).reduce((v, o) => v + (ids.includes(o.id) ? o.delta ?? 0 : 0), 0);
}

export default function GuestPage() {
  const [identity] = useState(session);
  const [cart, set] = useState<Line[]>([]);
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  const [payment, image] = useState("");
  const [expired, expire] = useState(false);
  const query = useQuery({ queryKey: ["guest", identity?.device], enabled: !!identity && !expired && !busy,
    queryFn: ({ signal }) => request(identity, signal), gcTime: 0, retry: false, refetchOnWindowFocus: false,
    refetchInterval: q => !q.state.error && ["WAITING", "SENT"].includes(q.state.data?.state ?? "") ? 5000 : false });
  const view = query.data;
  useEffect(() => { history.replaceState(history.state, "", location.pathname); }, []);
  useEffect(() => {
    if (!view?.deadline) return;
    const timer = setTimeout(() => expire(true), Date.parse(view.deadline) - Date.now());
    return () => clearTimeout(timer);
  }, [view?.deadline]);
  useEffect(() => {
    let live = true;
    image("");
    if (view?.qr) void paymentQrImage(view.qr, 288).then(url => {
      if (live) image(url);
    }).catch(() => { if (live) warn("Vui lòng thanh toán tại quầy."); });
    return () => { live = false; };
  }, [view?.qr]);
  async function submit(qr: boolean) {
    wait(true); warn("");
    try {
      await request(identity, undefined, qr ? undefined : cart, qr);
      await query.refetch();
    } catch (e) { warn(e instanceof Error ? e.message : "Kiểm tra kết nối."); }
    finally { wait(false); }
  }
  const dishes = view?.dishes ?? [];
  const total = cart.reduce((sum, l) => {
    const dish = dishes.find(d => d.variant === l.variant);
    return sum + (dish ? amount(dish, l.options) * l.quantity : 0);
  }, 0);
  const valid = cart.length && cart.every(l => dishes.find(d => d.variant === l.variant)?.groups.every(g => {
    const n = g.options.filter(o => l.options.includes(o.id)).length;
    return n >= (g.minimum ?? 0) && n <= (g.maximum ?? 0);
  }));
  function update(line: Line) {
    set([...cart.filter(l => l.variant !== line.variant), ...(line.quantity ? [line] : [])]);
  }
  const itemCount = cart.reduce((sum, l) => sum + l.quantity, 0);
  return <main className="min-h-screen bg-slate-50 pb-24">
    <header className="sticky top-0 z-20 border-b border-blue-600/20 bg-[#0070f4] px-4 py-3.5 text-white shadow-sm">
      <div className="mx-auto flex max-w-lg items-center justify-between gap-2">
        <h1 className="m-0 text-base font-bold">Gọi món tại bàn · {view?.table}</h1>
        {view?.deadline && view.state === "MENU" && (
          <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">
            Hạn {new Date(view.deadline).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
          </span>
        )}
      </div>
    </header>
    <div className="mx-auto max-w-lg p-4">
      <div className="sale-ticket space-y-3">
        {expired || !identity ? <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">Vui lòng quét mã mới tại bàn.</p> : query.error ?
          <MessageBox tone="error" action={{ label: "Kiểm tra lại", run: () => void query.refetch() }}>{query.error.message}</MessageBox> :
          !view ? <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Đang tải thực đơn…</p> : <>
            {error && <MessageBox tone="error">{error}</MessageBox>}
            {view.state === "MENU" ? <>
              <div className="space-y-3">
                {dishes.map(d => {
                  const l = cart.find(row => row.variant === d.variant) ?? { variant: d.variant, options: [] as string[], quantity: 0 };
                  return <fieldset key={d.variant} disabled={busy} className={`space-y-3 rounded-2xl border bg-white p-4 shadow-sm transition ${l.quantity > 0 ? "border-blue-400 ring-1 ring-blue-100" : "border-slate-200"}`}>
                    <legend className="px-1 text-sm font-bold text-slate-900">{d.name} · {formatVnd(amount(d, l.options))}</legend>
                    {!!l.quantity && d.groups.map(g => <div key={g.name} className="space-y-2 rounded-xl bg-slate-50 p-3">
                      <p className="m-0 text-xs font-semibold text-slate-700">{g.name} · Chọn {g.minimum}–{g.maximum}</p>
                      <div className="flex flex-wrap gap-2">
                        {g.options.map(o => {
                          const checked = l.options.includes(o.id);
                          return <label key={o.id} className={`!inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${checked ? "border-blue-600 bg-blue-50 text-blue-800" : "border-slate-200 bg-white text-slate-700"}`}>
                            <input type="checkbox" className="h-3.5 w-3.5 accent-blue-600" checked={checked}
                              onChange={e => update({ ...l, options: e.target.checked ? [...l.options, o.id] : l.options.filter(id => id !== o.id) })} />
                            {o.name} · {formatVnd(o.delta ?? 0)}
                          </label>;
                        })}
                      </div>
                    </div>)}
                    <div className="flex items-center justify-between gap-3 pt-1">
                      <span className="text-xs font-medium text-slate-500">{l.quantity > 0 ? `Tạm tính ${formatVnd(amount(d, l.options) * l.quantity)}` : "Chạm Thêm để chọn món"}</span>
                      <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1">
                        <button type="button" className="rounded-lg bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm disabled:opacity-40" disabled={!l.quantity} onClick={() => update({ ...l, quantity: l.quantity - 1 })}>Giảm</button>
                        <span className="min-w-[24px] text-center text-sm font-bold tabular-nums text-slate-900">{l.quantity}</span>
                        <button type="button" className="rounded-lg bg-[#0070f4] px-3 py-1 text-xs font-semibold text-white shadow-sm disabled:opacity-40" disabled={l.quantity >= 99 || (!l.quantity && cart.length >= 30)}
                          onClick={() => update({ ...l, quantity: l.quantity + 1 })}>Thêm</button>
                      </div>
                    </div>
                  </fieldset>;
                })}
              </div>
              <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur">
                <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
                  <div className="text-xs text-slate-600">
                    <span className="block font-semibold text-slate-900">{itemCount} món đã chọn</span>
                    <span>{formatVnd(total)}</span>
                  </div>
                  <button type="button" className="rounded-xl bg-[#0070f4] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50" disabled={!valid || busy} onClick={() => void submit(false)}>
                    Gửi đơn · {formatVnd(total)}
                  </button>
                </div>
              </div>
            </> : <section role="status" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
              <h2 className="m-0 text-lg font-bold text-slate-900">{view.state === "WAITING" ? "Đang chờ quầy nhận đơn" : view.state === "SENT" ? "Đã gửi bếp" :
                view.state === "PAID" ? "Đã thanh toán" : "Vui lòng kiểm tra đơn với thu ngân"}</h2>
              {view.state === "SENT" && <div className="space-y-3">
                <p className="m-0 text-base font-bold text-blue-700">Tổng tiền {formatVnd(view.total ?? 0)}</p>
                {view.qr && payment ? <div className="mx-auto inline-block rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"><img src={payment} referrerPolicy="no-referrer" alt="VietQR thanh toán" className="h-auto w-56 max-w-full" /></div> :
                  <button type="button" className="rounded-xl bg-[#0070f4] px-5 py-2.5 text-sm font-bold text-white shadow-sm" disabled={busy} onClick={() => void submit(true)}>Thanh toán VietQR</button>}
              </div>}
            </section>}
          </>}
      </div>
    </div>
  </main>;
}
