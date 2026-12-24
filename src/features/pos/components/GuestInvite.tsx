import { MessageBox } from "@/shared/ui/MessageBox";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, ExternalLink, QrCode, Search } from "lucide-react";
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
  const [selectedArea, setSelectedArea] = useState("ALL");
  const [search, setSearch] = useState("");
  const [copied, setCopied] = useState(false);
  const [visit, set] = useState<(Awaited<ReturnType<typeof invite>> & { tableLabel?: string }) | undefined>();
  const client = useQueryClient();
  const status = useQuery({ queryKey: ["guest-counter", visit?.id], enabled: !!visit,
    queryFn: ({ signal }) => apiClient<{ state: string }>(base + "/" + visit?.id + "/accept", {
      signal: AbortSignal.any([signal, getSessionSignal()]), method: "POST",
    }), retry: false, gcTime: 0, refetchInterval: query =>
      ["PAID", "REVIEW"].includes(query.state.data?.state ?? "") ? false : 4000 });
  const state = status.data?.state;
  const availableTables = useMemo(
    () => tables.filter(t => t.status === "AVAILABLE" && !t.locked && !t.orderId),
    [tables],
  );
  const areas = useMemo(
    () => Array.from(new Set(availableTables.map(t => t.area).filter(Boolean))),
    [availableTables],
  );
  const filteredTables = useMemo(() => {
    const term = search.trim().toLowerCase();
    return availableTables.filter(t => {
      if (selectedArea !== "ALL" && t.area !== selectedArea) return false;
      if (!term) return true;
      return `${t.area} ${t.name}`.toLowerCase().includes(term);
    });
  }, [availableTables, selectedArea, search]);

  useEffect(() => {
    if (state && !["MENU", "WAITING"].includes(state)) void client.invalidateQueries({ queryKey: ["tables", "overview"] });
  }, [client, state]);
  useEffect(() => {
    if (!visit) return;
    const timer = setTimeout(() => { set(undefined); warn("Mã hết hạn. Kiểm tra đơn trước khi cấp lại."); }, visit.expires - Date.now());
    return () => clearTimeout(timer);
  }, [visit]);

  async function copyLink() {
    if (!visit) return;
    try {
      await navigator.clipboard.writeText(visit.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      warn("Không thể sao chép tự động. Hãy bấm mở trang gọi món.");
    }
  }

  return <>
    <button className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={() => show(true)}>
      <QrCode className="h-4 w-4 text-blue-600" aria-hidden="true" />
      QR gọi món tại bàn
    </button>
    {open && <Dialog title="Khách gọi món" onClose={() => show(false)} busy={busy}>
      <div className="space-y-4">
        {message && <MessageBox tone="error">{message}</MessageBox>}
        {!visit && (
          <>
            <p className="m-0 text-sm text-slate-500">Chọn bàn trống. Giữ màn hình sơ đồ bàn mở để nhận đơn.</p>
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Khu vực bàn">
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedArea === "ALL"}
                  onClick={() => setSelectedArea("ALL")}
                  className={`!min-h-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    selectedArea === "ALL"
                      ? "!border-blue-600 !bg-blue-600 !text-white"
                      : "!border-slate-200 !bg-slate-100 !text-slate-700 hover:!bg-slate-200"
                  }`}
                >
                  Tất cả ({availableTables.length})
                </button>
                {areas.map(area => (
                  <button
                    key={area}
                    type="button"
                    role="tab"
                    aria-selected={selectedArea === area}
                    onClick={() => setSelectedArea(area)}
                    className={`!min-h-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      selectedArea === area
                        ? "!border-blue-600 !bg-blue-600 !text-white"
                        : "!border-slate-200 !bg-slate-100 !text-slate-700 hover:!bg-slate-200"
                    }`}
                  >
                    {area}
                  </button>
                ))}
              </div>
              <div className="relative min-w-[180px] flex-1 max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Tìm tên bàn..."
                  className="!min-h-[36px] !pl-9 !text-sm"
                />
              </div>
            </div>
            {!filteredTables.length ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 py-8 text-center text-sm text-slate-500">
                Không có bàn trống phù hợp.
              </p>
            ) : (
              <div className="grid max-h-[52vh] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                {filteredTables.map(t => (
                  <button
                    key={t.id}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      load(true);
                      warn("");
                      void invite(t.id)
                        .then(res => set({ ...res, tableLabel: `${t.area} · ${t.name}` }))
                        .catch(error => warn(errorMessage(error)))
                        .finally(() => load(false));
                    }}
                    className="!flex !h-auto !flex-col !items-start !justify-between gap-1.5 rounded-xl border border-slate-200 bg-white !p-3.5 text-left transition hover:!border-blue-500 hover:!bg-blue-50/40"
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-semibold uppercase tracking-wide text-slate-500">{t.area}</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Trống
                      </span>
                    </div>
                    <span className="text-sm font-bold text-slate-900">
                      <span className="sr-only">{t.area} · </span>
                      {t.name}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        {visit && (
          <div className="flex flex-col items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-5 text-center">
            {visit.tableLabel && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                {visit.tableLabel}
              </span>
            )}
            {(!state || state === "MENU") && (
              <>
                <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                  <img src={visit.image} alt="Mã gọi món" className="h-auto w-56 max-w-full" />
                </div>
                {/^(localhost|127\.|\[::1\])/.test(new URL(visit.url).hostname) && (
                  <p className="max-w-md rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    Địa chỉ hiện tại chỉ mở được trên máy này. Để quét bằng điện thoại, dùng địa chỉ HTTPS của web gọi món trỏ về cùng backend.
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button type="button" className="primary !w-auto" onClick={() => void copyLink()}>
                    {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                    {copied ? "Đã sao chép" : "Sao chép link"}
                  </button>
                  <a href={visit.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-slate-50">
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    Mở trang gọi món để thử
                  </a>
                </div>
              </>
            )}
            <p className="m-0 text-xs text-slate-600">
              Hạn quét và đặt món đến <strong>{new Date(visit.expires).toLocaleTimeString("vi-VN")}</strong>. Giữ sơ đồ bàn mở.
            </p>
            <p
              role="status"
              className={`m-0 inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
                status.isError
                  ? "bg-red-100 text-red-700"
                  : state === "PAID"
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-blue-100 text-blue-700"
              }`}
            >
              {status.isError ? "Chưa nhận được trạng thái. Kiểm tra đơn tại quầy." :
                state === "SENT" ? "Đã gửi bếp" : state === "PAID" ? "Đã thanh toán" :
                  state === "REVIEW" ? "Kiểm tra đơn tại quầy" : "Đang chờ khách"}
            </p>
          </div>
        )}
      </div>
    </Dialog>}
  </>;
}
