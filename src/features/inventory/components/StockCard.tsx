import { useStaffNames, shortCode } from "@/shared/auth/useStaffNames";
import { useState } from "react";
import { ApiError, errorMessage } from "@/shared/api/client";
import { formatVnd } from "@/shared/lib/format";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { exportMovements, saveWorkbook, type MovementFilters } from "@/features/inventory/api/inventory-api";
import { useBalance, useMovements } from "@/features/inventory/api/use-inventory";
import { InventoryPagination, PageSize } from "@/features/inventory/components/InventoryControls";
import { useInventoryAction, useInventoryContext } from "@/features/inventory/components/InventoryContext";
import { branchDate, formatCost, formatQuantity, movementRange } from "@/features/inventory/lib/inventory-format";

const REASONS = {
  SALE: "Bán hàng", RECEIPT: "Nhập kho (gồm đầu kỳ)", RECEIPT_VOID: "Hủy phiếu nhập", WASTE: "Xuất hủy",
  STOCKTAKE_ADJUST: "Điều chỉnh kiểm kê", TRANSFER_OUT: "Chuyển kho đi", TRANSFER_IN: "Chuyển kho đến",
  REFUND_RESTOCK: "Hoàn hàng vào kho", PRODUCTION: "Sản xuất", PRODUCTION_VOID: "Hủy sản xuất",
};
export function StockCard({ id, close }: { id: string; close: () => void }) {
  const { person } = useStaffNames();
  const context = useInventoryContext(); const action = useInventoryAction(); const current = useBalance(id, context.ready);
  const [reason, setReason] = useState(""); const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [filters, setFilters] = useState<MovementFilters>({ ingredientId: id });
  const [page, setPage] = useState(0); const [size, setSize] = useState(20); const [validation, setValidation] = useState("");
  const [notice, setNotice] = useState(""); const [limit, setLimit] = useState(false);
  const history = useMovements(filters, page, size, context.ready);
  const timezone = context.branch?.timezone;
  return <section aria-label="Thẻ kho" className="inventory-stock-card">
    <div className="inventory-title">
      <div><h2>Thẻ kho</h2><p className="inventory-meta">Chi nhánh: <strong>{context.branch?.name}</strong> · {timezone}</p></div>
      <div className="cp4-actions" style={{ margin: 0 }}>
        <button disabled={context.busy || !context.ready || !context.online || !!validation} onClick={() => void action.run(async signal => {
          setNotice(""); setLimit(false);
          try { const file = await exportMovements(filters, signal); saveWorkbook(file); setNotice(`Đã chuẩn bị tệp ${file.filename} theo toàn bộ bộ lọc đã áp dụng.`); }
          catch (error) { setLimit(error instanceof ApiError && error.status === 400); throw error; }
        })}>{action.busy ? "Đang xuất thẻ kho…" : "Thẻ kho Excel"}</button>
        <button disabled={context.busy} onClick={close}>Đóng thẻ kho</button>
      </div>
    </div>
    {current.isPending ? <p role="status">Đang tải tồn hiện tại…</p> : current.isError ? <ReadError error={current.error} busy={current.isFetching} retry={() => void current.refetch()} /> : <div className="inventory-stock-summary-strip">
      <div><span className="label">Nguyên liệu</span><strong>{current.data.name} ({current.data.ingredientCode})</strong></div>
      <div><span className="label">Tồn hiện tại</span><span className="inventory-number">{formatQuantity(current.data.quantity)} {current.data.baseUnit}</span></div>
      <div><span className="label">Giá trị tồn</span><span className="inventory-number">{current.data.stockValue === null ? "Đang đối soát giá vốn" : formatVnd(current.data.stockValue)}</span></div>
    </div>}
    <form className="inventory-filters" aria-label="Lọc thẻ kho" onSubmit={event => {
      event.preventDefault();
      try { if (!timezone) throw new ApiError("Chưa xác thực múi giờ chi nhánh.", 400); const range = movementRange(from, to, timezone); setFilters({ ingredientId: id, reason: reason || undefined, ...range }); setPage(0); setValidation(""); }
      catch (error) { setValidation(errorMessage(error)); }
    }}>
      <label>Loại phát sinh<select value={reason} onChange={event => setReason(event.target.value)}><option value="">Tất cả</option>{Object.entries(REASONS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label>Bắt đầu từ (giờ chi nhánh)<input type="datetime-local" value={from} onChange={event => setFrom(event.target.value)} /></label>
      <label>Trước thời điểm (giờ chi nhánh)<input type="datetime-local" value={to} onChange={event => setTo(event.target.value)} /></label>
      <PageSize value={size} change={value => { setSize(value); setPage(0); }} />
      <button className="primary">Áp dụng thẻ kho</button><button type="button" onClick={() => { setFrom(""); setTo(""); setReason(""); setFilters({ ingredientId: id }); setPage(0); setValidation(""); }}>Xóa bộ lọc thẻ kho</button>
    </form>
    {validation && <p role="alert" className="cp4-error">{validation}</p>}
    <p className="inventory-meta">Bộ lọc đã áp dụng: {REASONS[filters.reason as keyof typeof REASONS] ?? "mọi loại"} · {filters.from && timezone ? branchDate(filters.from, timezone) : "không giới hạn từ"} → {filters.to && timezone ? branchDate(filters.to, timezone) : "không giới hạn đến"}. Ví dụ, chọn đến 10 giờ sẽ chỉ lấy các dòng trước 10 giờ. “Tồn sau” là số lượng thực tế ngay sau mỗi lần thay đổi, kể cả khi bạn lọc bớt các dòng.</p>
    {notice && <p role="status" className="cp4-success">{notice}</p>}{action.message && <p role="alert" className="cp4-error">{action.message}</p>}{limit && <p>Hãy thu hẹp bộ lọc nếu vượt giới hạn. Không tải bản xuất bị cắt ngầm.</p>}
    {history.isPending ? <p role="status">Đang tải phát sinh kho…</p> : history.isError ? <ReadError error={history.error} busy={history.isFetching} retry={() => void history.refetch()} /> : <>
      {!history.data.content.length ? <p role="status">Chưa có phát sinh kho phù hợp bộ lọc.</p> : <div className="inventory-history-scroll" role="region" tabIndex={0} aria-label="Lịch sử thẻ kho có thể cuộn ngang"><table><thead><tr><th>Mã phát sinh</th><th>Thời gian</th><th>Thay đổi</th><th>Tồn sau</th><th>Loại</th><th>Chứng từ</th><th>Người tạo</th><th>Giá gốc</th><th>Giá hiệu lực</th><th>Điều chỉnh giá trị</th></tr></thead><tbody>{history.data.content.map(row => {
        const delta = Number(row.qtyChange);
        const deltaClass = delta > 0 ? "inventory-pill is-active" : delta < 0 ? "inventory-pill is-danger" : "inventory-pill is-inactive";
        return <tr key={row.movementId}>
          <td><code className="inventory-code-chip">{row.movementId}</code></td><td>{timezone ? branchDate(row.createdAt, timezone) : "Chưa xác thực múi giờ"}</td><td className="inventory-number"><span className={deltaClass}>{delta > 0 ? "+" : ""}{formatQuantity(row.qtyChange)}</span></td><td className="inventory-number">{formatQuantity(row.balanceAfter)}</td><td><span className="inventory-pill is-info">{REASONS[row.reason as keyof typeof REASONS] ?? row.reason}</span></td><td>{row.refId ? <details><summary className="cursor-pointer text-blue-700">{REASONS[row.reason as keyof typeof REASONS] ?? "Chứng từ"} {shortCode(row.refId)}</summary>
            <p>Mã tham chiếu · {row.refId}</p><p>Người ghi nhận · {person(row.createdBy)}</p>
            <p>Biến động · {formatQuantity(row.qtyChange)} {current.data?.baseUnit}</p>
            <p>Giá tại thời điểm ghi nhận · {formatCost(row.costAtMoment)}</p>
          </details> : "Không có chứng từ"}</td><td>{person(row.createdBy)}</td><td>{formatCost(row.costAtMoment)}</td><td>{formatCost(row.effectiveCostAtMoment)}</td><td>{formatCost(row.valuationAdjustment)}</td>
        </tr>;
      })}</tbody></table></div>}
      <InventoryPagination data={history.data} busy={history.isFetching || context.busy} change={setPage} />
    </>}
  </section>;
}
