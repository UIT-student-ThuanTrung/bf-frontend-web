import { Landmark, Plus, RotateCcw, Search, Wallet } from "lucide-react";
import { MessageBox } from "@/shared/ui/MessageBox";
import { useShiftLabel } from "./useShiftLabel";
import { shortCode } from "@/shared/auth/useStaffNames";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useInventoryScope } from "@/features/inventory/api/use-inventory";
import { InventoryProvider, useInventoryContext } from "@/features/inventory/components/InventoryContext";
import { Dialog } from "@/shared/ui/Dialog";
import { Pagination, ReadError } from "@/shared/ui/ReadFeedback";
import { boundary, categories, detail, formatTime, image, list, money, type Entry, type Filters } from "@/features/inventory/api/cashbook";
import { ManualDialog } from "@/features/inventory/cashbook/ManualDialog";

import { ReversalPanel } from "./ReversalPanel";

const source = { MANUAL_REVERSAL: "Đối ứng", MANUAL: "Thủ công", ORDER_PAYMENT: "Bán hàng", ORDER_REFUND: "Hoàn tiền", RECEIPT_PAYMENT: "Nhập kho" };
const funds = { CASH: "Tiền mặt", BANK: "Ngân hàng" };
function amount(e: Entry) { return (e.direction === "IN" ? "+ " : "− ") + money(e.amount); }

export function CashbookPage() {
  const scope = useInventoryScope();
  return <div className="cp4-screen inventory-screen space-y-5">
    <div>
      <h1 className="!mb-1">Sổ quỹ</h1>
      <p className="m-0 text-sm text-slate-500">Theo dõi dòng tiền thu chi tiền mặt và ngân hàng theo chi nhánh.</p>
    </div>
    <InventoryProvider key={scope.epoch} compact branchInHeader><Workspace /></InventoryProvider>
  </div>;
}

function Workspace() {
  const { branch, canWrite } = useInventoryContext();
  if (!canWrite) return <p role="alert">Cần quyền quản lý sổ quỹ.</p>;
  return branch ? <Ledger key={branch.branchId} zone={branch.timezone} /> : <p>Chọn chi nhánh đã xác thực để xem sổ quỹ.</p>;
}

function Ledger({ zone }: { zone: string }) {
  const scope = useInventoryScope();
  const { online, busy } = useInventoryContext();
  const client = useQueryClient();
  const key = [...scope.key, "cashbook"];
  const [filters, filter] = useState<Filters>({ page: 0, size: 20 });
  const [selected, select] = useState("");
  const [creating, create] = useState(false);
  const [message, notify] = useState("");
  const [invalid, warn] = useState(false);
  const query = useQuery({ queryKey: [...key, filters], queryFn: ({ signal }) => list(filters, signal), retry: false });
  const options = useQuery({ queryKey: [...key, "categories"], queryFn: ({ signal }) => categories(signal), retry: false });
  const page = query.data;
  return <>
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <form
        className="!flex flex-wrap items-end gap-3"
        onSubmit={event => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const value = (field: string) => String(data.get(field) ?? "").trim();
          const from = value("from"), to = value("to");
          warn(!!to && from > to);
          if (to && from > to) return;
          filter({
            from: boundary(from, zone),
            until: boundary(to, zone, true),
            fund: value("fund") || undefined,
            category: value("category") || undefined,
            page: 0,
            size: 20,
          });
        }}
      >
        <label className="min-w-[140px] flex-1">Quỹ<select name="fund"><option value="">Tất cả</option><option value="CASH">Tiền mặt</option><option value="BANK">Ngân hàng</option></select></label>
        <label className="min-w-[150px] flex-1">Từ ngày<input name="from" type="date" /></label>
        <label className="min-w-[150px] flex-1">Đến ngày<input name="to" type="date" /></label>
        <label className="min-w-[160px] flex-[1.2]">Danh mục<input name="category" maxLength={40} list="cash-categories" placeholder="Tất cả danh mục" /></label>
        <datalist id="cash-categories">{options.data?.map(c => <option key={c} value={c} />)}</datalist>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button type="submit" className="!w-auto">
            <Search className="h-4 w-4 text-slate-500" aria-hidden="true" />
            Lọc
          </button>
          <button type="reset" className="!w-auto" onClick={() => { filter({ page: 0, size: 20 }); warn(false); }}>
            <RotateCcw className="h-4 w-4 text-slate-500" aria-hidden="true" />
            Bỏ lọc
          </button>
          <button
            type="button"
            className="primary !w-auto"
            disabled={!online || busy || !page || query.isError}
            onClick={() => { notify(""); create(true); }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tạo phiếu thu / chi
          </button>
        </div>
      </form>
    </div>
    {invalid && <p role="alert">Ngày kết thúc phải từ ngày bắt đầu trở đi.</p>}
    {options.isError && <ReadError error={options.error} retry={() => void options.refetch()} />}
    {message && <MessageBox>{message}</MessageBox>}
    {query.isError ? <ReadError error={query.error} retry={() => void query.refetch()} /> : !page ? <p role="status">Đang tải sổ quỹ…</p> : <>
      <div className="grid gap-4 sm:grid-cols-2">
        {(["cash", "bank"] as const).map((f) => {
          const isCash = f === "cash";
          return (
            <section
              className={`rounded-2xl border p-5 shadow-sm ${
                isCash
                  ? "border-emerald-200/80 bg-gradient-to-br from-white to-emerald-50/50"
                  : "border-blue-200/80 bg-gradient-to-br from-white to-blue-50/50"
              }`}
              key={f}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="m-0 text-sm font-bold uppercase tracking-wide text-slate-700">
                  {isCash ? "Tiền mặt" : "Ngân hàng"}
                </h2>
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                    isCash ? "bg-emerald-100 text-emerald-700" : "bg-blue-100 text-blue-700"
                  }`}
                >
                  {isCash ? <Wallet className="h-4 w-4" aria-hidden="true" /> : <Landmark className="h-4 w-4" aria-hidden="true" />}
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <strong className="text-2xl font-extrabold tabular-nums text-slate-900">{money(page.balances[f])}</strong>
                <span className="text-xs font-medium text-slate-500">hiện tại</span>
              </div>
              <p className="mt-2 mb-0 text-xs text-slate-600">
                Đầu kỳ <span className="font-semibold text-slate-800">{money(page.opening[f])}</span> · Cuối kỳ{" "}
                <span className="font-semibold text-slate-800">{money(page.closing[f])}</span>
              </p>
            </section>
          );
        })}
      </div>
      <p className="inventory-meta">Số dư toàn quỹ theo chi nhánh. Bộ lọc danh mục chỉ áp dụng cho danh sách phiếu. Giờ {zone}.</p>
      {!page.items.length ? (
        <p role="status" className="rounded-xl border border-dashed border-slate-200 bg-white py-8 text-center text-sm text-slate-500">
          Không có phiếu phù hợp.
        </p>
      ) : (
        <div className="cp4-table-scroll max-h-[55vh] overflow-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table>
            <thead className="sticky top-0 z-10 bg-slate-50">
              <tr>
                <th>Phiếu</th>
                <th>Thời điểm</th>
                <th>Nguồn</th>
                <th>Danh mục</th>
                <th>Quỹ</th>
                <th className="text-right">Thu / Chi</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((item) => (
                <tr key={item.entryId} className="hover:bg-slate-50/80">
                  <td>
                    <button onClick={() => select(item.entryId)}>#{item.entryId}</button>
                  </td>
                  <td>{formatTime(item.createdAt, zone)}</td>
                  <td>{source[item.sourceType]}</td>
                  <td>{item.category || "—"}</td>
                  <td>{funds[item.fund]}</td>
                  <td
                    className={`text-right font-semibold tabular-nums ${
                      item.direction === "IN" ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {amount(item)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination
        page={page.page}
        last={(page.page + 1) * page.size >= page.total}
        total={page.total}
        totalPages={Math.max(1, Math.ceil(page.total / page.size))}
        busy={query.isFetching}
        change={next => filter({ ...filters, page: next })}
      />
    </>}
    {selected && <EntryDetail key={selected} select={select} id={selected} zone={zone} close={() => select("")} />}
    {creating && <ManualDialog close={() => create(false)} saved={item => {
      create(false); notify("Đã ghi phiếu #" + item.entryId + " · " + amount(item)); void client.invalidateQueries({ queryKey: key });
    }} />}
  </>;
}

function EntryDetail({ id, zone, close, select }: { select: (id: string) => void; id: string; zone: string; close: () => void }) {
  const scope = useInventoryScope();
  const query = useQuery({ queryKey: [...scope.key, "cashbook", id], queryFn: ({ signal }) => detail(id, signal), retry: false });
  const { busy } = useInventoryContext();
  const entry = query.data;
  const shiftLabel = useShiftLabel(!!entry?.shiftId);
  return <Dialog busy={busy} title={"Phiếu #" + id} onClose={close}>
    {query.isError ? <ReadError error={query.error} retry={() => void query.refetch()} /> : !entry ? <p role="status">Đang tải phiếu…</p> : <>
      <h3>{amount(entry)} · {funds[entry.fund]}</h3>
      <p>{source[entry.sourceType]} · {formatTime(entry.createdAt, zone)}</p>
      <p>Danh mục: {entry.category || "—"}</p><p>Ghi chú: {entry.note || "—"}</p>
      <p>Tham chiếu: {shortCode(entry.operationId)}</p>{entry.shiftId && <p>{shiftLabel(entry.shiftId)}</p>}
      <p>Phiếu đã ghi sổ, chỉ được xem.</p>
      {(entry.sourceType === "MANUAL" || entry.sourceType === "MANUAL_REVERSAL") && <ReversalPanel entry={entry} select={select} />}
      {entry.hasAttachment && <Evidence id={id} />}
    </>}
  </Dialog>;
}
function Evidence({ id }: { id: string }) {
  const scope = useInventoryScope();
  const [url, setUrl] = useState("");
  const query = useQuery({ queryKey: [...scope.key, "cashbook", id, "image"], queryFn: ({ signal }) => image(id, signal), retry: false, gcTime: 0 });
  useEffect(() => {
    if (!query.data) return;
    const path = URL.createObjectURL(query.data); setUrl(path);
    return () => URL.revokeObjectURL(path);
  }, [query.data]);
  return query.isError ? <ReadError error={query.error} retry={() => void query.refetch()} /> : url ? <img className="max-w-full" src={url} alt="Chứng từ thu chi" /> : <p role="status">Đang tải ảnh…</p>;
}
