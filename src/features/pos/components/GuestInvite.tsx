import { MessageBox } from "@/shared/ui/MessageBox";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import QRCode from "qrcode";
import { Dialog } from "@/shared/ui/Dialog";
import { apiClient, errorMessage } from "@/shared/api/client";
import { getSessionSignal } from "@/shared/auth/session";
import { env } from "@/shared/config/env";
import { menu, menuOptions, orderDrawers } from "../api/tickets";
import type { PosTable } from "../types";
import "./ticket.css";

const base = "/api/v1/orders/guest-tables";
function guestUrl() {
  const url = new URL("/guest", env.VITE_GUEST_WEB_ORIGIN || location.origin);
  if (url.protocol !== "https:" && url.origin !== location.origin) {
    throw new Error("Địa chỉ web gọi món trên điện thoại cần dùng HTTPS.");
  }
  return url;
}

async function invite(tableId: string) {
  const url = guestUrl();
  const signal = getSessionSignal();
  const [drawer] = await orderDrawers(signal);
  if (!drawer) throw new Error("Cần ca đang mở.");
  const dishes = [];
  for (const product of await menu(signal)) {
    if (!product.isAvailable || product.status !== "ACTIVE") continue;
    const choices = await menuOptions(product.id, signal);
    if (!choices.available) continue;
    const groups = choices.groups.map(g => ({
      name: g.name, minimum: Math.max(Number(g.required), g.minSelect), maximum: g.maxSelect,
      options: g.items.map(o => ({ id: o.id, name: o.name, delta: o.priceDelta })),
    }));
    if (groups.some(g => g.minimum > g.options.length)) continue;
    for (const v of product.variants) {
      if (v.isActive && v.basePrice > 0)
        dishes.push({ variant: v.id, name: product.productName + " · " + v.sizeName, price: v.basePrice, groups });
    }
  }
  if (!dishes.length) throw new Error("Chưa có món còn bán.");
  const result = await apiClient<{ invite: string; orderId: string; deadline: string }>(base, {
    method: "POST", signal, body: { tableId, shiftId: drawer.shiftId, dishes },
  });
  url.hash = result.invite;
  const image = await QRCode.toDataURL(url.href, { width: 384, margin: 4, errorCorrectionLevel: "M" });
  return { image, url: url.href, id: result.orderId, expires: Date.parse(result.deadline) };
}

export function GuestInvite({ tables }: { tables: PosTable[] }) {
  const [open, show] = useState(false);
  const [busy, load] = useState(false);
  const [message, warn] = useState("");
  const [visit, set] = useState<Awaited<ReturnType<typeof invite>>>();
  const client = useQueryClient();
  const status = useQuery({ queryKey: ["guest-counter", visit?.id], enabled: !!visit,
    queryFn: ({ signal }) => apiClient<{ state: string }>(base + "/" + visit?.id + "/accept", {
      signal: AbortSignal.any([signal, getSessionSignal()]), method: "POST",
    }), retry: false, gcTime: 0, refetchInterval: query =>
      ["PAID", "REVIEW"].includes(query.state.data?.state ?? "") ? false : 4000 });
  const state = status.data?.state;
  useEffect(() => {
    if (state && !["MENU", "WAITING"].includes(state)) void client.invalidateQueries({ queryKey: ["tables", "overview"] });
  }, [client, state]);
  useEffect(() => {
    if (!visit) return;
    const timer = setTimeout(() => { set(undefined); warn("Mã hết hạn. Kiểm tra đơn trước khi cấp lại."); }, visit.expires - Date.now());
    return () => clearTimeout(timer);
  }, [visit]);

  return <>
    <button className="rounded-lg border px-3" onClick={() => show(true)}>QR gọi món tại bàn</button>
    {open && <Dialog title="Khách gọi món" onClose={() => show(false)} busy={busy}>
      <div className="sale-ticket">
        {message && <MessageBox tone="error">{message}</MessageBox>}
        {!visit && <><p>Chọn bàn trống. Giữ màn hình sơ đồ bàn mở để nhận đơn.</p>
          {tables.filter(t => t.status === "AVAILABLE" && !t.locked && !t.orderId).map(t => <button key={t.id} disabled={busy} onClick={() => {
            load(true); warn("");
            void invite(t.id).then(set).catch(error => warn(errorMessage(error))).finally(() => load(false));
          }}>{t.area} · {t.name}</button>)}</>}
        {visit && <>
          {(!state || state === "MENU") && <>
            <img src={visit.image} alt="Mã gọi món" className="h-auto w-full max-w-80" />
            {/^(localhost|127\.|\[::1\])/.test(new URL(visit.url).hostname) &&
              <p>Địa chỉ hiện tại chỉ mở được trên máy này. Để quét bằng điện thoại, dùng địa chỉ HTTPS của web gọi món trỏ về cùng backend.</p>}
            <a href={visit.url} target="_blank" rel="noreferrer" className="font-semibold text-blue-700 underline">Mở trang gọi món để thử</a>
          </>}
          <p>Hạn quét và đặt món đến {new Date(visit.expires).toLocaleTimeString("vi-VN")}. Giữ sơ đồ bàn mở.</p>
          <p role="status">{status.isError ? "Chưa nhận được trạng thái. Kiểm tra đơn tại quầy." :
            state === "SENT" ? "Đã gửi bếp" : state === "PAID" ? "Đã thanh toán" :
              state === "REVIEW" ? "Kiểm tra đơn tại quầy" : "Đang chờ khách"}</p>
        </>}
      </div>
    </Dialog>}
  </>;
}
