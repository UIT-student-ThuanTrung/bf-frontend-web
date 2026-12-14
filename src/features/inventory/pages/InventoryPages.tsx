import { Stocktakes } from "../stocktakes/Stocktakes";
import { useState } from "react";
import { Link } from "react-router";
import { ROLE_LABELS, warehouseLoginPath } from "@/shared/auth/roles";
import { useLogout } from "@/shared/auth/useLogout";
import { useInventoryScope } from "@/features/inventory/api/use-inventory";
import { InventoryProvider, useInventoryContext } from "@/features/inventory/components/InventoryContext";
import { InventoryCatalogue } from "@/features/inventory/components/InventoryCatalogue";
import { StockBalances } from "@/features/inventory/components/StockBalances";
import { ReceiptWorkspace } from "@/features/inventory/receipts/ReceiptWorkspace";

function InventoryScreen({ view, warehouse = false }: { view: "ingredients" | "stock"; warehouse?: boolean }) {
  const scope = useInventoryScope();
  // Epoch đổi sẽ unmount toàn bộ state/requests của view cũ, kể cả dữ liệu đến muộn.
  return <div className={warehouse ? "cp4-screen inventory-screen inventory-warehouse" : "cp4-screen inventory-screen"}>
    <InventoryProvider key={scope.epoch}>{view === "ingredients" ? <InventoryCatalogue /> : <StockBalances />}</InventoryProvider>
  </div>;
}
export function AdminIngredientsPage() { return <InventoryScreen view="ingredients" />; }
export function AdminStockPage() { return <InventoryScreen view="stock" />; }
export function WarehousePage() {
  const scope = useInventoryScope();
  return <div className="cp4-screen inventory-screen inventory-warehouse"><InventoryProvider key={scope.epoch} compact header={<WarehouseHeader />}><WarehouseBody /></InventoryProvider></div>;
}
function WarehouseHeader() {
  const scope = useInventoryScope(); const context = useInventoryContext();
  const { logout, pending } = useLogout(warehouseLoginPath(scope.session?.claims.role));
  return <header className="inventory-warehouse-header"><div><strong className="inventory-brand">Kho</strong><p className="inventory-meta">{scope.session && ROLE_LABELS[scope.session.claims.role]} · {scope.session?.claims.subject}</p></div><div className="cp4-actions">{context.canWrite && <Link to="/admin/ingredients">Web Admin</Link>}<button disabled={context.busy || pending} onClick={() => void logout()}>{pending ? "Đang đăng xuất…" : "Đăng xuất"}</button></div></header>;
}
function WarehouseBody() {
  const context = useInventoryContext(); const [view, setView] = useState<"stock" | "ingredients" | "receipts" | "counts">("stock");
  const [stockId, setStockId] = useState("");
  return <>
    <nav className="cp4-actions" aria-label="Chức năng kho"><button aria-current={view === "stock" ? "page" : undefined} className={view === "stock" ? "primary" : undefined} disabled={context.busy} onClick={() => setView("stock")}>Tồn kho</button><button aria-current={view === "ingredients" ? "page" : undefined} className={view === "ingredients" ? "primary" : undefined} disabled={context.busy} onClick={() => setView("ingredients")}>Nguyên liệu</button><button aria-current={view === "receipts" ? "page" : undefined} className={view === "receipts" ? "primary" : undefined} disabled={context.busy} onClick={() => setView("receipts")}>Phiếu nhập</button><button aria-current={view === "counts" ? "page" : undefined} className={view === "counts" ? "primary" : undefined} disabled={context.busy} onClick={() => setView("counts")}>Kiểm kê</button></nav>
    <main>{view === "counts" ? <Stocktakes /> : view === "stock" ? <StockBalances initialIngredientId={stockId} /> : view === "ingredients" ? <InventoryCatalogue /> : <ReceiptWorkspace stock={id => { setStockId(id); setView("stock"); }} />}</main>
  </>;
}
