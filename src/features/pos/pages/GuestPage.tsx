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
  return <main className="mx-auto max-w-lg p-4">
    <h1 className="mb-4 text-xl font-semibold">Gọi món tại bàn · {view?.table}</h1>
    <div className="sale-ticket">
      {expired || !identity ? <p>Vui lòng quét mã mới tại bàn.</p> : query.error ?
        <MessageBox tone="error" action={{ label: "Kiểm tra lại", run: () => void query.refetch() }}>{query.error.message}</MessageBox> :
        !view ? <p>Đang tải thực đơn…</p> : <>
          {error && <MessageBox tone="error">{error}</MessageBox>}
          {view.state === "MENU" ? <>
            {dishes.map(d => {
              const l = cart.find(row => row.variant === d.variant) ?? { variant: d.variant, options: [] as string[], quantity: 0 };
              return <fieldset key={d.variant} disabled={busy} className="mb-3 space-y-2 rounded-xl border p-3">
                <legend className="font-semibold">{d.name} · {formatVnd(amount(d, l.options))}</legend>
                {!!l.quantity && d.groups.map(g => <div key={g.name}>
                  <p>{g.name} · Chọn {g.minimum}–{g.maximum}</p>
                  {g.options.map(o => <label key={o.id}><input type="checkbox" checked={l.options.includes(o.id)}
                    onChange={e => update({ ...l, options: e.target.checked ? [...l.options, o.id] : l.options.filter(id => id !== o.id) })} />
                    {o.name} · {formatVnd(o.delta ?? 0)}</label>)}
                </div>)}
                <div className="flex items-center gap-3">
                  <button disabled={!l.quantity} onClick={() => update({ ...l, quantity: l.quantity - 1 })}>Giảm</button>
                  {l.quantity}
                  <button disabled={l.quantity >= 99 || (!l.quantity && cart.length >= 30)}
                    onClick={() => update({ ...l, quantity: l.quantity + 1 })}>Thêm</button>
                </div>
              </fieldset>;
            })}
            <button disabled={!valid || busy} onClick={() => void submit(false)}>Gửi đơn · {formatVnd(total)}</button>
          </> : <section role="status">
            <h2>{view.state === "WAITING" ? "Đang chờ quầy nhận đơn" : view.state === "SENT" ? "Đã gửi bếp" :
              view.state === "PAID" ? "Đã thanh toán" : "Vui lòng kiểm tra đơn với thu ngân"}</h2>
            {view.state === "SENT" && <>
              <p>Tổng tiền {formatVnd(view.total ?? 0)}</p>
              {view.qr && payment ? <img src={payment} referrerPolicy="no-referrer" alt="VietQR thanh toán" /> :
                <button disabled={busy} onClick={() => void submit(true)}>Thanh toán VietQR</button>}
            </>}
          </section>}
        </>}
    </div>
  </main>;
}
