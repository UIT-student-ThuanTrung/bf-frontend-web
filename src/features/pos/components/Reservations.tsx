import { MessageBox } from "@/shared/ui/MessageBox";
import { useState, useRef } from "react";
import { CalendarClock } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { ApiError, apiClient } from "@/shared/api/client";
import type { components } from "@/shared/api/generated/schema";
import { getSessionEpoch } from "@/shared/auth/session";
import { useAction } from "@/shared/lib/use-action";
import { Dialog } from "@/shared/ui/Dialog";
import { ReadError } from "@/shared/ui/ReadFeedback";

const path = "/api/v1/orders/reservations";
const id = z.string().uuid();
const time = z.string().datetime({ offset: true });
const count = z.number().int().positive();
type Schema = components["schemas"];
const held = z.object({ reservationId: id, tableId: id, appointment: time, startsAt: time, endsAt: time,
  guests: count, holding: z.boolean(), occupied: z.boolean() }) satisfies z.ZodType<Schema["Order_HeldTable"]>;
const contact = z.object({ hold: held, phone: z.string(), guestName: z.string() }) satisfies z.ZodType<Schema["Order_ReservationDetail"]>;
const config = z.object({ beforeMinutes: count, afterMinutes: count }) satisfies z.ZodType<Schema["Order_ReservationWindow"]>;
type Hold = z.infer<typeof held>;
type Table = { id: string; tableName: string; status: string; isLocked?: boolean | null };
export function useReservations(enabled: boolean) {
  return useQuery({ queryKey: ["reservations", getSessionEpoch()], enabled, retry: false, gcTime: 0,
    refetchInterval: 15000, queryFn: async ({ signal }) => held.array().parse(await apiClient(path, { signal })) });
}

export function ReservationSettings() {
  const [open, toggle] = useState(false);
  const action = useAction();
  const query = useQuery({ queryKey: ["reservation-window", getSessionEpoch()], enabled: open, gcTime: 0, retry: false,
    queryFn: async ({ signal }) => {
      try { return config.parse(await apiClient(path + "/window", { signal })); }
      catch (e) {
        if (e instanceof ApiError && e.status === 409 && (e.code === "RESERVATION_WINDOW_REQUIRED" ||
          e.message.includes("RESERVATION_WINDOW_REQUIRED") || e.fieldErrors?.errorCode?.includes("RESERVATION_WINDOW_REQUIRED"))) return null;
        throw e;
      }
    } });
  return <>
    <button type="button" onClick={() => { action.setMessage(""); toggle(true); }}>Cấu hình giữ bàn</button>
    {open && <Dialog title="Giữ bàn tại chi nhánh hiện tại" busy={action.busy} onClose={() => toggle(false)}>
      {query.isError ? <ReadError error={query.error} retry={() => void query.refetch()} /> :
        query.isPending ? <p>Đang tải cấu hình…</p> : <form onSubmit={e => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const body = config.parse({ beforeMinutes: Number(data.get("before")), afterMinutes: Number(data.get("after")) });
          void action.run(async signal => {
            config.parse(await apiClient(path + "/window", { method: "PUT", body, signal }));
            await query.refetch();
            action.setMessage("Đã lưu thời gian giữ cho lượt đặt mới.");
          });
        }}>
          {!query.data && <p>Chưa cấu hình thời gian giữ bàn.</p>}
          <label>Số phút trước giờ hẹn<input name="before" type="number" required min="1" max="2147483647" defaultValue={query.data?.beforeMinutes} /></label>
          <label>Số phút sau giờ hẹn<input name="after" type="number" required min="1" max="2147483647" defaultValue={query.data?.afterMinutes} /></label>
          <button disabled={action.busy || query.isFetching}>Lưu thời gian giữ</button>
        </form>}
      {action.message && <MessageBox>{action.message}</MessageBox>}
    </Dialog>}
  </>;
}

export function Reservations({ tables, rows, update, arrive }: {
  tables: Table[]; rows: Hold[]; update: () => Promise<void>; arrive: (hold: Hold) => void;
}) {
  const [open, toggle] = useState(false);
  const [selected, choose] = useState("");
  const attempt = useRef("");
  const action = useAction();
  const current = rows.find(row => row.reservationId === selected);
  const detail = useQuery({ queryKey: ["reservation-detail", getSessionEpoch(), selected], gcTime: 0, retry: false,
    enabled: open && !!current, refetchInterval: 15000, queryFn: async ({ signal }) => {
      const data = contact.parse(await apiClient(path + "/" + id.parse(selected), { signal }));
      if (data.hold.reservationId !== selected || data.hold.tableId !== current?.tableId) throw new ApiError("Sai lượt đặt bàn.", 409);
      return data;
    } });
  const table = tables.find(t => t.id === current?.tableId);
  function close() { toggle(false); choose(""); action.setMessage(""); attempt.current = ""; }
  return <div className="inline-flex shrink-0 flex-wrap items-center gap-2">
    <button
      type="button"
      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
      onClick={() => toggle(true)}
    >
      <CalendarClock className="h-4 w-4 text-blue-600" aria-hidden="true" />
      Đặt bàn
    </button>
    {rows.map(r => {
      const t = tables.find(t => t.id === r.tableId);
      return t && <button type="button" className="inline-flex shrink-0 items-center rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-blue-900 hover:bg-blue-100" key={r.reservationId}
        onClick={() => { choose(r.reservationId); toggle(true); }}>
        {t.tableName} · {new Date(r.appointment).toLocaleString("vi-VN")} · {r.holding ? r.occupied || t.status !== "AVAILABLE" ? "Đang có khách" : "Đang giữ" : "Sắp tới"}
      </button>;
    })}
    {open && <Dialog title="Đặt bàn" busy={action.busy} onClose={close}>
      {selected ? !current || !table ? <p>Lượt đặt không còn khả dụng.</p> :
        detail.isError ? <ReadError error={detail.error} retry={() => void detail.refetch()} /> :
        !detail.data ? <p>Đang tải…</p> : <>
          <strong>{table.tableName} · {current.guests} khách</strong>
          <p>{detail.data.guestName} · {detail.data.phone}</p>
          <p>Giữ từ {new Date(current.startsAt).toLocaleString("vi-VN")} đến {new Date(current.endsAt).toLocaleString("vi-VN")}</p>
          {current.holding && (current.occupied || table.status !== "AVAILABLE") && <p role="alert">Đến giờ hẹn, bàn vẫn đang có khách.</p>}
          <button disabled={action.busy || !current.holding || current.occupied || table.status !== "AVAILABLE" || !!table.isLocked}
            onClick={() => { close(); arrive(current); }}>Nhận khách và chọn ca</button>
          <button disabled={action.busy} onClick={() => void action.run(async signal => {
            z.literal(true).parse(await apiClient(path + "/" + current.reservationId, { method: "DELETE", signal }));
            await update(); close();
          })}>Hủy đặt bàn</button>
        </> :
        <form autoComplete="off" onChange={() => { attempt.current = ""; }} onSubmit={e => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const field = (key: string) => String(form.get(key) ?? "").trim();
          attempt.current ||= crypto.randomUUID();
          const body = { reservationId: attempt.current, tableId: field("table"), guests: Number(field("guests")),
            guestName: field("name"), phone: field("phone"), appointment: new Date(field("time")).toISOString() } satisfies Schema["Order_ReserveTable"];
          void action.run(async signal => {
            try {
              const saved = held.parse(await apiClient(path, { method: "POST", body, signal }));
              if (saved.reservationId !== body.reservationId || saved.tableId !== body.tableId) throw new ApiError("Sai lượt đặt.", 502);
              await update(); close();
            } catch (e) {
              if (e instanceof ApiError && e.status === 409) {
                action.setMessage("Kiểm tra lịch trùng hoặc cấu hình thời gian giữ bàn. " + e.message);
                await update(); return;
              }
              throw e;
            }
          });
        }}>
          <fieldset disabled={action.busy}>
            <label>Bàn đặt<select name="table" required defaultValue=""><option value="">Chọn bàn</option>
              {tables.map(t => <option key={t.id} value={t.id}>{t.tableName}</option>)}</select></label>
            <label>Giờ hẹn<input name="time" type="datetime-local" required /></label>
            <label>Số khách<input name="guests" type="number" required min="1" max="2147483647" /></label>
            <label>Tên khách<input name="name" required maxLength={120} /></label>
            <label>Điện thoại<input name="phone" type="tel" required maxLength={32} /></label>
            <button className="primary">Xác nhận đặt bàn</button>
          </fieldset>
        </form>}
      {action.message && <MessageBox tone="error">{action.message}</MessageBox>}
    </Dialog>}
  </div>;
}
