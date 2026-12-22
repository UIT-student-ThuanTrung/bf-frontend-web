import { useState, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { ClipboardCheck, Layers, LogOut, Package, Truck, Warehouse } from "lucide-react";
import { canManageInventory, ROLE_LABELS, warehouseLoginPath } from "@/shared/auth/roles";
import { useLogout } from "@/shared/auth/useLogout";
import { useSession } from "@/shared/auth/useSession";
import { UUID_HEX_PATTERN } from "@/shared/lib/uuid-schema";
import { useInventoryScope } from "@/features/inventory/api/use-inventory";
import { InventoryProvider, useInventoryContext } from "@/features/inventory/components/InventoryContext";
import { InventoryCatalogue } from "@/features/inventory/components/InventoryCatalogue";
import { StockBalances } from "@/features/inventory/components/StockBalances";
import { SupplierDebts } from "../receipts/components/SupplierDebts";
import { ReceiptWorkspace } from "@/features/inventory/receipts/ReceiptWorkspace";
import { Stocktakes } from "@/features/inventory/stocktakes/Stocktakes";

function InventoryScreen({ children }: { children: ReactNode }) {
  const scope = useInventoryScope();
  // Epoch đổi sẽ unmount toàn bộ state/requests của view cũ, kể cả dữ liệu đến muộn.
  return <div className="cp4-screen inventory-screen">
    <InventoryProvider key={scope.epoch} branchInHeader>{children}</InventoryProvider>
  </div>;
}

export function AdminIngredientsPage() { return <InventoryScreen><InventoryCatalogue /></InventoryScreen>; }

export function AdminStockPage() {
  const [searchParams] = useSearchParams();
  const ingredientId = searchParams.get("ingredientId") ?? "";
  const stockId = UUID_HEX_PATTERN.test(ingredientId) ? ingredientId : "";
  return <InventoryScreen><StockBalances key={stockId} initialIngredientId={stockId} /></InventoryScreen>;
}

export function AdminReceiptsPage() {
  const navigate = useNavigate();
  const owner = useSession()?.claims.role === "OWNER";
  const [debt, toggle] = useState(false);
  function openStockCard(ingredientId: string) {
    const query = new URLSearchParams({ ingredientId });
    void navigate(`/admin/stock?${query}`);
  }
  return <InventoryScreen>
    {owner && <button onClick={() => toggle(!debt)}>{debt ? "Về phiếu nhập" : "Công nợ"}</button>}
    {owner && debt ? <SupplierDebts /> : <ReceiptWorkspace stock={openStockCard} />}
  </InventoryScreen>;
}

export function AdminStocktakesPage() { return <InventoryScreen><Stocktakes /></InventoryScreen>; }

export function WarehouseEntryPage() {
  const role = useSession()?.claims.role;
  return role && canManageInventory(role) ? <Navigate to="/admin/stock" replace /> : <WarehousePage />;
}

const WAREHOUSE_TABS = [
  { id: "stock", label: "Tồn kho", Icon: Layers },
  { id: "ingredients", label: "Nguyên liệu", Icon: Package },
  { id: "receipts", label: "Phiếu nhập", Icon: Truck },
  { id: "debt", label: "Công nợ", Icon: Truck },
  { id: "counts", label: "Kiểm kê", Icon: ClipboardCheck },
] as const;

type WarehouseView = (typeof WAREHOUSE_TABS)[number]["id"];

export function WarehousePage() {
  const scope = useInventoryScope();
  const [view, setView] = useState<WarehouseView>("stock");
  return <div className="cp4-screen inventory-screen inventory-warehouse"><InventoryProvider key={scope.epoch} compact header={<WarehouseHeader view={view} setView={setView} />}><WarehouseBody view={view} setView={setView} /></InventoryProvider></div>;
}
function WarehouseHeader({ view, setView }: { view: WarehouseView; setView: (next: WarehouseView) => void }) {
  const { session } = useInventoryScope();
  const { busy } = useInventoryContext();
  const role = session?.claims.role;
  const staffName = session?.profile?.fullName?.trim() || session?.profile?.username?.trim();
  const { logout, pending } = useLogout(warehouseLoginPath(role));
  return <header className="inventory-warehouse-header">
    <div className="flex min-w-0 flex-[1_1_13rem] items-center gap-3">
      <Warehouse aria-hidden="true" className="h-10 w-10 shrink-0 rounded-xl bg-teal-700 p-2.5 text-white" />
      <div className="min-w-0">
        <strong className="inventory-brand">Kho</strong>
        <p className="inventory-meta m-0">{[role && ROLE_LABELS[role], staffName].filter(Boolean).join(" · ")}</p>
      </div>
    </div>
    <nav className="inventory-warehouse-tabs" aria-label="Chức năng kho">
      {WAREHOUSE_TABS.filter(tab => tab.id !== "debt" || role === "OWNER" || role === "STOREKEEPER").map(({ id, label, Icon }) => <button key={id} type="button"
        aria-current={view === id ? "page" : undefined} disabled={busy} onClick={() => setView(id)}>
        <Icon aria-hidden="true" className="h-4 w-4" /> {label}
      </button>)}
    </nav>
    {role !== "OWNER" && !busy && <Link to="/device/setup?area=warehouse">Đổi gian hàng</Link>}
    <button type="button" className="inventory-warehouse-logout" disabled={busy || pending} onClick={() => void logout()}>
      <LogOut aria-hidden="true" className="h-4 w-4" /> {pending ? "Đang đăng xuất…" : "Đăng xuất"}
    </button>
  </header>;
}
function WarehouseBody({ view, setView }: { view: WarehouseView; setView: (next: WarehouseView) => void }) {
  const [stockId, setStockId] = useState("");
  return <main>{view === "debt" ? <SupplierDebts /> : view === "counts" ? <Stocktakes /> : view === "stock" ? <StockBalances initialIngredientId={stockId} /> : view === "ingredients" ? <InventoryCatalogue /> : <ReceiptWorkspace stock={id => { setStockId(id); setView("stock"); }} />}</main>;
}
