import { MessageBox } from "@/shared/ui/MessageBox";
import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiClient, ApiError } from "@/shared/api/client";
import type { components } from "@/shared/api/generated/schema";
import { getSessionEpoch, getSessionSnapshot } from "@/shared/auth/session";
import { useAction } from "@/shared/lib/use-action";
import { Button } from "@/shared/ui/Button";
import { Dialog } from "@/shared/ui/Dialog";
import { Input } from "@/shared/ui/Input";
import { ReadError } from "@/shared/ui/ReadFeedback";

const path = "/api/v1/auth/branches/current/takeaway-policy";
const uuid = z.string().uuid();
const instant = z.string().datetime({ offset: true });
const policy = z.object({
  tenantId: uuid, branchId: uuid, revision: uuid, takeawayEnabled: z.boolean(),
  timezone: z.string().min(1), businessDayStart: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9](:00)?$/),
  queueStart: z.number().int().positive(), queueLimit: z.number().int().max(9999999999),
  validFrom: instant, validUntil: instant, contactPolicyPublished: z.boolean(),
  contactRetentionDays: z.number().int().min(1).max(7).nullish().transform(v => v ?? undefined),
}).refine(v => v.queueStart <= v.queueLimit && v.contactPolicyPublished === (v.contactRetentionDays !== undefined)
    && Date.parse(v.validUntil) > Date.parse(v.validFrom)) satisfies z.ZodType<components["schemas"]["Auth_TakeawayPolicy"]>;
type Change = components["schemas"]["Auth_TakeawayChange"];
type Props = { branch: { branchId: string; name: string }; onClose: () => void; saved: () => void };

async function request(branchId: string, signal: AbortSignal, body?: Change) {
  const actor = getSessionSnapshot()?.claims;
  if (!actor || actor.role !== "OWNER" || actor.branchId !== branchId) throw new ApiError("Chi nhánh đã thay đổi.", 403);
  const data = policy.parse(await apiClient(path, body ? { method: "PUT", body, signal } : { signal }));
  if (data.branchId !== branchId || data.tenantId !== actor.tenantId || (body && body.previousRevision === data.revision))
    throw new ApiError("Cấu hình không khớp chi nhánh hoặc phiên bản.", 502);
  return data;
}

export function TakeawayDialog({ branch, onClose, saved }: Props) {
  const action = useAction();
  const [conflict, setConflict] = useState(false);
  const [published, setPublished] = useState<boolean>();
  const query = useQuery({
    queryKey: ["takeaway-policy", getSessionEpoch(), branch.branchId],
    gcTime: 0, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false,
    queryFn: async ({ signal }) => {
      try { return await request(branch.branchId, signal); }
      catch (error) { if (error instanceof ApiError && error.status === 404) return null; throw error; }
    },
  });
  const value = query.data;
  const contact = published ?? value?.contactPolicyPublished;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (conflict || action.busy || !query.isSuccess || contact === undefined) return;
    if (!navigator.onLine) return action.setMessage("Mất kết nối. Kiểm tra lại cấu hình trước khi lưu.");
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? "").trim();
    const start = Number(read("first")), end = Number(read("last"));
    const from = read("from"), until = read("until");
    if (end < start) return action.setMessage("Số cuối phải lớn hơn hoặc bằng số đầu.");
    if (!instant.safeParse(from).success || !instant.safeParse(until).success ||
        Date.parse(from) >= Date.parse(until) || !Number.isFinite(Date.parse(until)))
      return action.setMessage("Nhập thời hạn tăng dần theo ISO 8601, có múi giờ.");
    const body: Change = { branchId: branch.branchId, previousRevision: value?.revision,
      takeawayEnabled: read("enabled") === "yes", timezone: read("zone"),
      businessDayStart: read("time") + ":00", queueStart: start, queueLimit: end,
      validFrom: from, validUntil: until, contactPolicyPublished: contact,
      contactRetentionDays: contact ? Number(read("days")) : undefined };
    void action.run(async signal => {
      try { await request(branch.branchId, signal, body); if (!signal.aborted) saved(); }
      catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          setConflict(true); action.setMessage("Cấu hình đã thay đổi. Đóng và mở lại để tải phiên bản mới."); return;
        }
        throw error;
      }
    });
  }
  return <Dialog title={"Bán mang đi · " + branch.name} onClose={onClose} busy={action.busy}>
    {query.isPending ? <p role="status">{query.isPaused ? "Mất kết nối" : "Đang tải cấu hình…"}</p> :
      query.isError ? <ReadError error={query.error} retry={() => void query.refetch()} /> :
      <form onSubmit={submit}>
        {!value && <p>Chi nhánh chưa cấu hình bán mang đi.</p>}
        <fieldset disabled={action.busy || conflict} className="space-y-3">
          <label className="block">Bán mang đi<select className="block w-full border rounded-lg p-2" required name="enabled" defaultValue={value ? value.takeawayEnabled ? "yes" : "no" : ""}>
            <option value="">Chọn trạng thái</option><option value="yes">Bật</option><option value="no">Tắt</option>
          </select></label>
          <Input label="Múi giờ" id="zone" name="zone" required maxLength={128} placeholder="Asia/Ho_Chi_Minh" defaultValue={value?.timezone} />
          <Input label="Giờ bắt đầu ngày" id="time" name="time" type="time" required defaultValue={value?.businessDayStart.slice(0,5)} />
          <div className="grid grid-cols-2 gap-2">
            <Input label="Số đầu" id="first" name="first" required type="number" min={1} max={9999999999} defaultValue={value?.queueStart} />
            <Input label="Số cuối" id="last" name="last" required type="number" min={1} max={9999999999} defaultValue={value?.queueLimit} />
          </div>
          <Input label="Hiệu lực từ" id="from" name="from" required placeholder="2026-12-13T05:00:00+07:00" defaultValue={value?.validFrom} />
          <Input label="Hiệu lực đến" id="until" name="until" required placeholder="2027-12-13T05:00:00+07:00" defaultValue={value?.validUntil} />
          <label className="block">Công bố lưu liên hệ<select required className="block w-full border rounded-lg p-2"
            value={contact === undefined ? "" : contact ? "yes" : "no"} onChange={e => setPublished(e.target.value === "" ? undefined : e.target.value === "yes")}>
            <option value="" disabled>Chọn chính sách</option><option value="no">Không</option><option value="yes">Có</option>
          </select></label>
          {contact && <Input label="Số ngày lưu liên hệ" id="days" name="days" type="number" required min={1} max={7} defaultValue={value?.contactRetentionDays} />}
          <Button type="submit" disabled={action.busy || conflict}>{action.busy ? "Đang lưu…" : "Lưu cấu hình"}</Button>
        </fieldset>
        {action.message && <MessageBox tone="error">{action.message}</MessageBox>}
      </form>}
  </Dialog>;
}
