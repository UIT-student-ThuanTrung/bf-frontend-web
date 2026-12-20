import { MessageBox } from "@/shared/ui/MessageBox";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { ApiError, apiClient } from "@/shared/api/client";
import { getSessionSnapshot } from "@/shared/auth/session";
import type { components } from "@/shared/api/generated/schema";
import type { Ticket } from "../api/tickets";

type Schema = components["schemas"];
const days = z.number().int().min(1).max(7);
const policy = z.object({ retentionDays: days, version: z.number().int() }) satisfies z.ZodType<Schema["Order_ContactWindow"]>;
const contact = z.object({
  name: z.string().max(120).nullish(), phone: z.string().max(15).nullish(), contactRetentionDays: days,
}) satisfies z.ZodType<Schema["Order_Contact"]>;

type Props = { order: Ticket; disabled: boolean; refresh: () => void; lock: (busy: boolean) => void };
export function TakeawayContact({ order, disabled, refresh, lock }: Props) {
  const [view, setView] = useState<"closed" | "loading" | "edit" | "error" | "saving">("closed");
  const [retention, setRetention] = useState(0);
  const [existing, setExisting] = useState<z.infer<typeof contact>>();
  const [message, notify] = useState("");
  const [removing, confirm] = useState(false);
  const session = useRef<AbortController | null>(null);
  useEffect(() => () => session.current?.abort(), []);
  const url = "/api/v1/orders/" + order.orderId + "/contact";
  const busy = view === "loading" || view === "saving";
  const claims = getSessionSnapshot()?.claims;
  if (claims?.role !== "CASHIER" || order.orderType !== "TAKEAWAY" ||
    order.tenantId !== claims.tenantId || order.branchId !== claims.branchId) return null;

  async function run(input?: Schema["Order_Input"] | "remove") {
    if (disabled || session.current || !navigator.onLine) return;
    const request = new AbortController();
    session.current = request;
    lock(true); notify(""); confirm(false);
    setView(input ? "saving" : "loading");
    const options = { signal: request.signal, cache: "no-store" as const };
    try {
      const window = policy.parse(await apiClient(url + "/window", options));
      if (window.version !== order.version || (input && window.retentionDays !== retention)) {
        throw new ApiError("Cần tải lại đơn.", 412);
      }
      if (!input) {
        let data;
        try { data = contact.parse(await apiClient(url, options)); }
        catch (e) { if (!(e instanceof ApiError && e.status === 404)) throw e; }
        setRetention(window.retentionDays); setExisting(data); setView("edit");
      } else {
        await apiClient(url, { ...options, method: input === "remove" ? "DELETE" : "PUT",
          body: input === "remove" ? undefined : input, headers: { "If-Match": '"' + order.version + '"' } });
        setExisting(undefined); setView("closed"); refresh();
      }
    } catch (e) {
      if (request.signal.aborted) return;
      setExisting(undefined); setView("error");
      notify(e instanceof ApiError && e.status === 409 ? "Đơn chưa đủ điều kiện lưu liên hệ." :
        "Chưa xác minh được liên hệ. Cập nhật đơn trước khi thử lại.");
    } finally {
      session.current = null;
      if (!request.signal.aborted) lock(false);
    }
  }

  if (busy) return <p role="status">Đang kiểm tra liên hệ…</p>;
  if (view !== "edit") return <>
    {message && <MessageBox tone="error">{message}</MessageBox>}
    <button disabled={disabled} onClick={() => void run()}>Liên hệ gọi món (tùy chọn)</button>
  </>;
  return <form className="grid min-w-0 gap-3" autoComplete="off" onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim() || null;
    const phone = String(data.get("phone") ?? "").trim() || null;
    if (!name && !phone) return notify("Nhập tên hoặc số điện thoại, hoặc chọn xóa.");
    void run({ name, phone });
  }}>
    <p>Liên hệ chỉ dùng để gọi món. Lưu {retention} ngày từ khi hoàn tất đơn.</p>
    <label>Tên khách<input autoComplete="off" name="name" maxLength={120} defaultValue={existing?.name ?? ""} /></label>
    <label>Số điện thoại<input autoComplete="off" name="phone" type="tel" maxLength={15} defaultValue={existing?.phone ?? ""} /></label>
    {message && <MessageBox tone="error">{message}</MessageBox>}
    <button type="submit" disabled={disabled}>Lưu liên hệ</button>
    {existing && <button type="button" disabled={disabled} onClick={() => removing ? void run("remove") : confirm(true)}>
      {removing ? "Xác nhận xóa liên hệ" : "Xóa liên hệ"}
    </button>}
    <button type="button" onClick={() => { setExisting(undefined); setView("closed"); notify(""); }}>Đóng liên hệ</button>
  </form>;
}
