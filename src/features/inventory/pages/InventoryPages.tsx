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
  const [view, setView] = useState<"stock" | "ingredients" | "receipts" | "counts">("stock");
  return <div className="cp4-screen inventory-screen inventory-warehouse"><InventoryProvider key={scope.epoch} compact header={<WarehouseHeader view={view} setView={setView} />}><WarehouseBody view={view} setView={setView} /></InventoryProvider></div>;
}
function WarehouseHeader({ view, setView }: { view: "stock" | "ingredients" | "receipts" | "counts"; setView: (next: "stock" | "ingredients" | "receipts" | "counts") => void }) {
  const scope = useInventoryScope(); const context = useInventoryContext();
  const { logout, pending } = useLogout(warehouseLoginPath(scope.session?.claims.role));
  return <header className="inventory-warehouse-header">
    <div>
      <strong className="inventory-brand">Kho · App Thủ kho</strong>
      <p className="inventory-meta" style={{ color: "rgba(255,255,255,0.85)", margin: "2px 0 0" }}>{scope.session && ROLE_LABELS[scope.session.claims.role]} · {scope.session?.claims.subject}</p>
    </div>
    <nav className="inventory-warehouse-tabs" aria-label="Chức năng kho">
      <button aria-current={view === "stock" ? "page" : undefined} className={view === "stock" ? "primary" : undefined} disabled={context.busy} onClick={() => setView("stock")}>Tồn kho</button>
      <button aria-current={view === "ingredients" ? "page" : undefined} className={view === "ingredients" ? "primary" : undefined} disabled={context.busy} onClick={() => setView("ingredients")}>Nguyên liệu</button>
      <button aria-current={view === "receipts" ? "page" : undefined} className={view === "receipts" ? "primary" : undefined} disabled={context.busy} onClick={() => setView("receipts")}>Phiếu nhập</button>
      <button aria-current={view === "counts" ? "page" : undefined} className={view === "counts" ? "primary" : undefined} disabled={context.busy} onClick={() => setView("counts")}>Kiểm kê</button>
    </nav>
    <div className="cp4-actions">
      {context.canWrite && <Link to="/admin/ingredients" style={{ color: "#ffffff", fontWeight: 600 }}>Web Admin</Link>}
      <button className="inventory-warehouse-logout" disabled={context.busy || pending} onClick={() => void logout()}>{pending ? "Đang đăng xuất…" : "Đăng xuất"}</button>
    </div>
  </header>;
}
function WarehouseBody({ view, setView }: { view: "stock" | "ingredients" | "receipts" | "counts"; setView: (next: "stock" | "ingredients" | "receipts" | "counts") => void }) {
  const [stockId, setStockId] = useState("");
  return <main>{view === "counts" ? <Stocktakes /> : view === "stock" ? <StockBalances initialIngredientId={stockId} /> : view === "ingredients" ? <InventoryCatalogue /> : <ReceiptWorkspace stock={id => { setStockId(id); setView("stock"); }} />}</main>;
}
