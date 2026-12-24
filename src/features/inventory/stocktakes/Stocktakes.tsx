import { IngredientSearch, useIngredientMatches, useIngredientSearch } from "@/features/inventory/components/IngredientSearch";
import { MessageBox } from "@/shared/ui/MessageBox";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/shared/api/client";
import { Pagination, ReadError } from "@/shared/ui/ReadFeedback";
import { useInventoryScope } from "../api/use-inventory";
import { useInventoryAction, useInventoryContext } from "../components/InventoryContext";
import { change, loadPeriod, periods, type Change, type Period, type Transition } from "./api";
import { Approval } from "./Approval";
import { CountForm } from "./CountForm";

const states = { OPEN: "Đang đếm", SUBMITTED: "Chờ duyệt", APPROVED: "Đã điều chỉnh tồn kho", CANCELLED: "Đã hủy" };
const transitions = { submit: "Gửi duyệt", reject: "Từ chối", recount: "Bắt đầu lượt đếm mới", cancel: "Hủy đợt kiểm kê" };

function Details({ period, write }: { period: Period; write: (input: Change) => void }) {
  const role = useInventoryScope().session?.claims.role;
  const manage = role === "MANAGER" || role === "OWNER";
  const [editing, edit] = useState("");
  const search = useIngredientSearch();
  const matches = useIngredientMatches(search.q, false);
  const ranks = new Map(matches.data?.map((row, index) => [row.ingredientId, index]));
  const visible = search.q ? period.details.filter(line => line.detailId === editing || ranks.has(line.ingredientId))
    .sort((a, b) => (ranks.get(a.ingredientId) ?? 0) - (ranks.get(b.ingredientId) ?? 0)) : period.details;
  const [command, select] = useState<Transition>();
  const open = period.status === "OPEN";
  const actions: Transition[] = open ? ["submit"] : [];
  if (manage && (open || period.status === "SUBMITTED")) {
    if (!open) actions.push("reject");
    actions.push("recount", "cancel");
  }
  return <section className="space-y-3">
    <h3>{period.groupName ?? "Toàn bộ nguyên liệu"} · {states[period.status]}</h3>
    <p>Chốt lúc {new Date(period.snapshotAt).toLocaleString("vi-VN")} · {period.details.filter(d => d.countedQty != null).length}/{period.details.length} dòng đã đếm</p>
    <IngredientSearch search={search} disabled={!!editing} />
    {search.waiting || (search.q && matches.isPending) ? <p role="status">Đang tìm nguyên liệu…</p> :
      search.q && matches.isError ? <ReadError error={matches.error} retry={() => void matches.refetch()} /> :
      !visible.length && <p role="status">Không có nguyên liệu phù hợp trong đợt kiểm kê.</p>}
    {(search.waiting ? [] : visible).map(line => <article key={line.detailId} className="space-y-2 rounded-lg border p-3">
      <strong>{line.name} · {line.baseUnit}</strong>
      {line.reasonCode && <p>Lý do · {({ PREP_LOSS: "Hao hụt chế biến", SPOILAGE: "Hư hỏng", COUNT_ERROR: "Đếm sai", UNKNOWN: "Chưa rõ" })[line.reasonCode]}</p>}
      <p>Đầu kỳ {line.systemQty} · Đếm quy đổi {line.countedQty ?? "Chưa đếm"} · Lệch {line.diffQty ?? "—"} · Giá trị lệch {line.diffValue ?? "—"} đ</p>
      {line.parts.map(p => <p key={p.locationKey}>{p.locationKey} · {new Date(p.observedAt).toLocaleString("vi-VN")} · {p.quantity} {p.unitName} · Thay đổi {p.netPhysicalChange} {line.baseUnit} · {p.reconciliationReference}</p>)}
      {open && <button disabled={!!editing && editing !== line.detailId} onClick={() => edit(editing ? "" : line.detailId)}>
        {editing === line.detailId ? "Đóng và bỏ thay đổi" : "Nhập số đếm"}</button>}
      {editing === line.detailId && <CountForm line={line} save={body => write({ kind: "count", period, detailId: line.detailId, body })} />}
    </article>)}
    {!editing && <>
      <div className="cp4-actions">{actions.map(kind => <button key={kind}
        disabled={kind === "submit" && period.details.some(d => d.countedQty == null)}
        onClick={() => select(kind)}>{transitions[kind]}</button>)}</div>
      {command && <form key={command} onSubmit={e => {
        e.preventDefault();
        const reason = String(new FormData(e.currentTarget).get("reason")).trim();
        if (reason) write({ kind: command, period, body: { reason } });
      }}>
        <label>Lý do<input required maxLength={500} name="reason" /></label>
        <button className="primary">Xác nhận · {transitions[command]}</button>
        <button type="button" onClick={() => select(undefined)}>Quay lại</button>
      </form>}
      {!command && manage && period.status === "SUBMITTED" && <Approval period={period} manager={role === "MANAGER"} write={write} />}
    </>}
  </section>;
}

export function Stocktakes() {
  const scope = useInventoryScope();
  const context = useInventoryContext();
  const action = useInventoryAction();
  const client = useQueryClient();
  const [revision, setRevision] = useState(0);
  const [page, turn] = useState(0);
  const [current, open] = useState("");
  const [notice, inform] = useState("");
  const [stale, block] = useState(false);
  const pending = useRef<{ signature: string; key: string } | null>(null);
  const enabled = context.ready && !!scope.branchId && scope.branchId === context.branch?.branchId;
  const key = [...scope.key, "stocktakes"];
  const list = useQuery({ queryKey: [...key, "list", page], enabled: enabled && !current,
    retry: false, queryFn: ({ signal }) => periods(page, signal) });
  const query = useQuery({ queryKey: [...key, current], enabled: enabled && !!current,
    retry: false, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false,
    queryFn: ({ signal }) => loadPeriod(current, signal) });
  const active = current ? query : list;
  if (!enabled) return <p>Chọn chi nhánh để kiểm kê.</p>;
  function navigate(id: string) {
    action.setMessage(""); inform(""); block(false); open(id);
  }
  function write(input: Change) {
    void action.run(async signal => {
      inform("");
      const signature = JSON.stringify(input.kind === "create" ? input : [input.kind, input.period.stocktakeId,
        input.period.version, input.kind === "count" ? input.detailId : null, input.body]);
      if (pending.current?.signature !== signature) pending.current = { signature, key: crypto.randomUUID() };
      try {
        const saved = await change(input, pending.current.key, signal);
        if (signal.aborted) return;
        pending.current = null;
        client.setQueryData([...key, saved.stocktakeId], saved);
        open(saved.stocktakeId);
        inform("Đã lưu · " + states[saved.status]);
        await client.invalidateQueries({ queryKey: scope.key, refetchType: "none" });
      } catch (error) {
        if (signal.aborted) return;
        if (error instanceof ApiError && [409, 412, 428].includes(error.status)) {
          block(true);
          const code = error.code ?? error.fieldErrors?.errorCode?.[0];
          const message = code === "LEGACY_SOURCE_UNCERTIFIED" ? "Chưa thể kiểm kê vì kho chưa được xác nhận chỉ ghi nhận tồn qua hệ thống này. Hãy liên hệ quản trị viên để kiểm tra nguồn dữ liệu kho." :
            code === "VALUATION_PENDING" ? "Chưa xác định được giá ghi sổ." :
            code === "STOCKTAKE_OVERLAP" ? "Nguyên liệu đã thuộc kỳ đang mở." :
            "Hãy tải lại đợt kiểm kê. Nếu vẫn không thể tiếp tục, liên hệ quản lý.";
          action.setMessage(message + " Tải lại trước khi tiếp tục. " + error.message);
          return;
        }
        throw error;
      }
    });
  }
  return <section className="stocktake-workspace space-y-3">
    <header className="inventory-title">
      <div>
        <h1>Kiểm kê nguyên liệu</h1>
        <p className="inventory-meta">Chỉ kiểm kê khi mọi thay đổi tồn kho đều được ghi nhận qua hệ thống này. Nếu chưa đặt mức chênh lệch cho phép, mọi đợt kiểm kê đều cần duyệt.</p>
      </div>
      <div className="cp4-actions">
        {current && <button disabled={context.busy} onClick={() => navigate("")}>Danh sách đợt kiểm kê</button>}
        <button disabled={context.busy || active.isFetching || !context.online}
          onClick={async () => { const result = await active.refetch(); if (result.isSuccess) { navigate(current); setRevision(n => n + 1); } }}>Tải lại</button>
      </div>
    </header>
    {action.message && <MessageBox tone="error">{action.message}</MessageBox>}
    {notice && <MessageBox tone="success">{notice}</MessageBox>}
    {active.isError ? <ReadError error={active.error} retry={() => void active.refetch()} /> :
      active.isLoading ? <p role="status">Đang tải kỳ…</p> :
      <fieldset disabled={context.busy || !context.online || stale || active.isFetching} className="min-w-0 space-y-3">
        {current ? query.data && <Details key={[current, query.data.version, revision].join(":")} period={query.data} write={write} /> : <>
          <form className="!flex flex-wrap items-end gap-3 stocktake-create" onSubmit={e => {
            e.preventDefault();
            const groupName = String(new FormData(e.currentTarget).get("group")).trim();
            write({ kind: "create", body: groupName ? { scope: "GROUP", groupName } : { scope: "ALL" } });
          }}>
            <label className="min-w-[240px] flex-1 max-w-md">Nhóm nguyên liệu (để trống để đếm tất cả)<input name="group" maxLength={60} placeholder="Ví dụ: Rau củ" /></label>
            <button className="primary !w-auto shrink-0">Bắt đầu kiểm kê</button>
          </form>
          <div className="stocktake-list">
            {!list.data?.rows.length && <p role="status">Chưa có kỳ kiểm kê.</p>}
            {list.data?.rows.map(row => <button className="stocktake-row !rounded-xl !border-slate-200 !bg-white !px-4 !py-3 hover:!border-blue-300 hover:!bg-blue-50/30" key={row.stocktakeId} onClick={() => navigate(row.stocktakeId)}>
              <div className="flex items-center gap-2">
                <strong className="text-slate-900">{row.groupName ?? "Tất cả"}</strong>
                <span className={`inventory-pill ${row.status === "APPROVED" ? "is-active" : row.status === "CANCELLED" ? "is-inactive" : "is-warning"}`}>
                  {states[row.status]}
                </span>
              </div>
              <span className="text-xs text-slate-500">{new Date(row.snapshotAt).toLocaleString("vi-VN")}</span>
            </button>)}
          </div>
          {list.data && (page > 0 || list.data.pages > 1) && (
            <Pagination
              page={page}
              last={page + 1 >= list.data.pages}
              total={list.data.rows.length}
              totalPages={list.data.pages}
              busy={active.isFetching}
              change={turn}
            />
          )}
        </>}
      </fieldset>}
  </section>;
}
