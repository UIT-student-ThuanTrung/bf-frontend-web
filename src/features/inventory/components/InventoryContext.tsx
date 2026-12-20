import { MessageBox } from "@/shared/ui/MessageBox";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ApiError } from "@/shared/api/client";
import { canManageInventory, canSelectInventoryBranch } from "@/shared/auth/roles";
import { getDeviceConfig } from "@/shared/device/device-config";
import { useAction } from "@/shared/lib/use-action";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { useBranches, useInventoryScope } from "@/features/inventory/api/use-inventory";
import { selectBranch } from "@/features/inventory/api/branch-api";
import type { Branch } from "@/features/inventory/api/schemas";

interface Context {
  branch: Branch | null; ready: boolean; canWrite: boolean; busy: boolean; online: boolean;
  branchCheckPendingOrFailed: boolean;
  run: <T>(action: () => Promise<T>) => Promise<T>;
}
const InventoryContext = createContext<Context | null>(null);
export function useInventoryContext() {
  const context = useContext(InventoryContext);
  if (!context) throw new Error("Thiếu phạm vi làm việc kho.");
  return context;
}
export function useInventoryAction() {
  const gate = useInventoryContext(); const action = useAction();
  return { ...action, run: (task: (signal: AbortSignal) => Promise<void>) => action.run(signal => gate.run(() => task(signal))) };
}
export function InventoryProvider({ children, compact = false, header, branchInHeader = false }: {
  children: ReactNode; compact?: boolean; header?: ReactNode; branchInHeader?: boolean;
}) {
  const scope = useInventoryScope(); const query = useBranches();
  const [busy, setBusy] = useState(false); const [online, setOnline] = useState(navigator.onLine);
  const lock = useRef(false); const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update); window.addEventListener("offline", update);
    return () => { mounted.current = false; window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  const run = useCallback(async <T,>(task: () => Promise<T>): Promise<T> => {
    if (lock.current) throw new ApiError("Một thao tác khác đang gửi. Vui lòng chờ.", 409);
    if (!navigator.onLine) throw new ApiError("Đang mất kết nối. Chưa gửi thao tác mới.", 503);
    lock.current = true; setBusy(true);
    try { return await task(); }
    finally { lock.current = false; if (mounted.current) setBusy(false); }
  }, []);
  const branch = !query.isError ? query.data?.branches.find(item => item.branchId === query.data.currentBranchId) ?? null : null;
  const canWrite = !!scope.session && canManageInventory(scope.session.claims.role);
  return <InventoryContext.Provider value={{
    branch, ready: !!branch, canWrite, busy, online, run,
    branchCheckPendingOrFailed: query.isPending || query.isError,
  }}>
    {!online && <p role="alert" className="inventory-warning">Mất kết nối. Không có hàng đợi ghi ngoại tuyến; kiểm tra kết quả thao tác đã gửi trước khi thử lại.</p>}
    {header}
    {(!branchInHeader || !branch) && <BranchHeader compact={compact} branchInHeader={branchInHeader} />}
    {children}
  </InventoryContext.Provider>;
}
function BranchHeader({ compact, branchInHeader }: { compact: boolean; branchInHeader: boolean }) {
  const scope = useInventoryScope(); const query = useBranches(); const context = useInventoryContext();
  const action = useInventoryAction(); const [selected, setSelected] = useState("");
  const device = getDeviceConfig();
  const name = scope.session?.tenantName ?? (device?.tenantId === scope.tenantId ? device.tenantName : "Gian hàng hiện tại");
  const owner = !!scope.session && canSelectInventoryBranch(scope.session.claims.role);
  const choice = selected || context.branch?.branchId || "";
  const choices = query.data?.branches ?? [];
  const selector = <form className="inventory-branch-form" onSubmit={event => {
    event.preventDefault(); void action.run(async signal => {
      if (!choices.some(branch => branch.branchId === choice)) throw new ApiError("Chọn chi nhánh từ danh sách đã xác thực.", 400);
      await selectBranch(choice, signal);
    });
  }}><label>Chi nhánh làm việc<select value={choice} disabled={context.busy || !context.online} onChange={event => setSelected(event.target.value)}><option value="">Chọn chi nhánh</option>{choices.map(branch => <option key={branch.branchId} value={branch.branchId}>{branch.name} ({branch.branchCode})</option>)}</select></label><button className="primary" disabled={context.busy || !context.online || !choice || choice === context.branch?.branchId}>{action.busy ? "Đang chuyển chi nhánh…" : "Sử dụng chi nhánh"}</button></form>;
  const help = <p className="inventory-meta">Danh mục dùng chung toàn gian hàng. Tồn kho, thẻ kho và tồn đầu kỳ thuộc chi nhánh được xác thực ở trên.</p>;
  const branchError = query.error;
  const accessServiceUnavailable = compact && branchError instanceof ApiError
    && branchError.message === "Access authority unavailable";
  return <section className={compact ? "inventory-context inventory-context-compact" : "inventory-context"} aria-label="Phạm vi gian hàng và chi nhánh">
    <div className="inventory-context-bar">
      <div className="inventory-context-info">
        <span className="inventory-context-store">{name}</span>
        <span className="inventory-context-branch">
          Chi nhánh: <strong>{context.branch ? `${context.branch.name} (${context.branch.branchCode})` : "Chưa xác định"}</strong>
          {context.branch && !compact && <span> · {context.branch.timezone}</span>}
        </span>
      </div>
      {!query.isPending && !query.isError && !compact && !branchInHeader && owner && query.data.canSwitch ? selector : null}
    </div>
    {query.isPending ? <p role="status">Đang xác thực chi nhánh…</p> : query.isError ? (
      accessServiceUnavailable ? <div className="inventory-warning space-y-2">
        <p role="alert">Chưa thể kiểm tra quyền truy cập chi nhánh. Hãy thử tải lại.
          {branchError.requestId && <span className="block text-sm">Mã hỗ trợ {branchError.requestId}</span>}
        </p>
        <button type="button" disabled={query.isFetching || context.busy} onClick={() => void query.refetch()}>Thử tải lại</button>
      </div> : <ReadError error={branchError} busy={query.isFetching || context.busy} retry={() => void query.refetch()} />
    ) : <>
      {!query.data.branches.length && <p role="status">{owner ? "Chưa có chi nhánh hoạt động đủ điều kiện." : "Chưa có chi nhánh được phân công đang hoạt động."} Danh mục dùng chung toàn gian hàng vẫn có thể sử dụng theo quyền.</p>}
      {branchInHeader && owner && query.data.canSwitch && !context.branch && <p className="inventory-meta">Chọn chi nhánh trên thanh điều hướng.</p>}
      {compact && !branchInHeader && owner && query.data.canSwitch && <details>
        <summary>Đổi chi nhánh</summary>
        {help}
        {selector}
      </details>}
      {!owner && !compact && <p className="inventory-meta">Nhân viên chỉ làm việc tại chi nhánh được phân công.</p>}
    </>}
    {action.message && <MessageBox tone="error">{action.message}</MessageBox>}
  </section>;
}
export function MissingBranch() {
  const { branchCheckPendingOrFailed } = useInventoryContext();
  if (branchCheckPendingOrFailed) return null;
  return <p role="status" className="inventory-warning">Chưa có chi nhánh hợp lệ để sử dụng chức năng này.</p>;
}
