import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { RequireRole } from "@/shared/auth/RequireRole";
import { NotFoundPage } from "@/shared/ui/NotFoundPage";

// Mỗi khu vực được tải riêng để bundle POS không chứa code của Web Admin và ngược lại.
const LandingPage = lazy(() => import("@/features/landing/pages/LandingPage").then((m) => ({ default: m.LandingPage })));
const OwnerLoginPage = lazy(() => import("@/features/auth/pages/OwnerLoginPage").then((m) => ({ default: m.OwnerLoginPage })));
const RegisterPage = lazy(() => import("@/features/auth/pages/RegisterPage").then((m) => ({ default: m.RegisterPage })));
const DeviceSetupPage = lazy(() => import("@/features/auth/pages/DeviceSetupPage").then((m) => ({ default: m.DeviceSetupPage })));
const DeviceLoginPage = lazy(() => import("@/features/auth/pages/DeviceLoginPage").then((m) => ({ default: m.DeviceLoginPage })));

const AdminLayout = lazy(() => import("@/features/admin/AdminLayout").then((m) => ({ default: m.AdminLayout })));
const MenuCatalogPage = lazy(() =>
  import("@/features/admin/pages/MenuCatalogPage").then((m) => ({ default: m.MenuCatalogPage })),
);
const TableLayoutPage = lazy(() =>
  import("@/features/admin/pages/TableLayoutPage").then((m) => ({ default: m.TableLayoutPage })),
);
const PrintersPage = lazy(() =>
  import("@/features/admin/pages/PrintersPage").then((m) => ({ default: m.PrintersPage })),
);
const KitchenStationsPage = lazy(() =>
  import("@/features/admin/pages/KitchenStationsPage").then((m) => ({ default: m.KitchenStationsPage })),
);
const PaymentAndStaffPage = lazy(() =>
  import("@/features/admin/pages/PaymentAndStaffPage").then((m) => ({ default: m.PaymentAndStaffPage })),
);
const PosRefundPage = lazy(() =>
  import("@/features/pos/pages/PosRefundPage").then((m) => ({ default: m.PosRefundPage })),
);
const OrdersRefundPage = lazy(() =>
  import("@/features/admin/pages/OrdersRefundPage").then((m) => ({ default: m.OrdersRefundPage })),
);
const VietQrReconciliationPage = lazy(() =>
  import("@/features/admin/pages/VietQrReconciliationPage").then((m) => ({ default: m.VietQrReconciliationPage })),
);
const AiBillOcrPage = lazy(() =>
  import("@/features/admin/pages/AiBillOcrPage").then((m) => ({ default: m.AiBillOcrPage })),
);
const AccountProfilePage = lazy(() =>
  import("@/features/admin/pages/AccountProfilePage").then((m) => ({ default: m.AccountProfilePage })),
);
const AiReportsPage = lazy(() =>
  import("@/features/admin/pages/AiReportsPage").then((m) => ({ default: m.AiReportsPage })),
);

const PosLayout = lazy(() => import("@/features/pos/PosLayout").then((m) => ({ default: m.PosLayout })));
const PosTablesPage = lazy(() => import("@/features/pos/pages/TablesPage").then((m) => ({ default: m.TablesPage })));
const KdsLayout = lazy(() => import("@/features/kds/KdsLayout").then((m) => ({ default: m.KdsLayout })));
const KitchenPage = lazy(() => import("@/features/kds/pages/KitchenPage").then((m) => ({ default: m.KitchenPage })));
const RecoveryPage = lazy(() => import("@/features/auth/pages/RecoveryPage").then(m => ({ default: m.RecoveryPage })));
const PlatformLoginPage = lazy(() => import("@/features/platform/pages/PlatformLoginPage").then(m => ({ default: m.PlatformLoginPage })));
const PlatformLayout = lazy(() => import("@/features/platform/PlatformLayout").then(m => ({ default: m.PlatformLayout })));
const TenantDirectoryPage = lazy(() => import("@/features/platform/pages/TenantDirectoryPage").then(m => ({ default: m.TenantDirectoryPage })));
const TenantDetailPage = lazy(() => import("@/features/platform/pages/TenantDetailPage").then(m => ({ default: m.TenantDetailPage })));

const AdminIngredientsPage = lazy(() => import("@/features/inventory/pages/InventoryPages").then(m => ({ default: m.AdminIngredientsPage })));
const ShiftPage = lazy(() => import("@/features/pos/pages/ShiftPage").then(m => ({ default: m.ShiftPage })));
const CashbookPage = lazy(() => import("@/features/inventory/cashbook/CashbookPage").then(m => ({ default: m.CashbookPage })));
const RecipePage = lazy(() => import("@/features/recipes/pages/RecipePage").then(m => ({ default: m.RecipePage })));
const AdminStockPage = lazy(() => import("@/features/inventory/pages/InventoryPages").then(m => ({ default: m.AdminStockPage })));
const AdminReceiptsPage = lazy(() => import("@/features/inventory/pages/InventoryPages").then(m => ({ default: m.AdminReceiptsPage })));
const AdminStocktakesPage = lazy(() => import("@/features/inventory/pages/InventoryPages").then(m => ({ default: m.AdminStocktakesPage })));
const WarehouseEntryPage = lazy(() => import("@/features/inventory/pages/InventoryPages").then(m => ({ default: m.WarehouseEntryPage })));

const PlatformPortalPage = lazy(() =>
  import("@/features/platform/pages/PlatformPortalPage").then((m) => ({ default: m.PlatformPortalPage })),
);
const SalesPage = lazy(() => import("@/features/admin/pages/SalesPage"));
const ActivityPage = lazy(() =>
  import("@/features/admin/pages/ActivityPage").then(m => ({ default: m.ActivityPage })),
);
const BranchManagementPage = lazy(() =>
  import("@/features/admin/pages/BranchManagementPage").then((m) => ({ default: m.BranchManagementPage })),
);
const AdminDashboardPage = lazy(() =>
  import("@/features/admin/pages/DashboardPage").then((m) => ({ default: m.DashboardPage })),
);

function Loading() {
  return <div className="p-8 text-sm text-slate-500">Đang tải…</div>;
}

const GuestPage = lazy(() => import("@/features/pos/pages/GuestPage"));
const router = createBrowserRouter([
  { path: "/guest", element: <GuestPage /> },
  { path: "/", element: <LandingPage /> },
  { path: "/login", element: <OwnerLoginPage /> },
  { path: "/register", element: <RegisterPage /> },
  { path: "/forgot-password", element: <RecoveryPage /> },
  { path: "/reset-password", element: <RecoveryPage /> },
  { path: "/warehouse", element: <RequireRole area="warehouse"><WarehouseEntryPage /></RequireRole> },
  { path: "/device/setup", element: <DeviceSetupPage /> },
  { path: "/device/login", element: <DeviceLoginPage /> },
  { path: "/platform/login", element: <PlatformLoginPage /> },
  {
    path: "/platform",
    element: <RequireRole area="platform"><PlatformLayout /></RequireRole>,
    children: [
      { index: true, element: <Navigate to="tenants" replace /> },
      { path: "tenants", element: <TenantDirectoryPage /> },
      { path: "tenants/:tenantId", element: <TenantDetailPage /> },
      { path: "audit", element: <PlatformPortalPage /> },
    ],
  },
  {
    path: "/admin",
    element: (
      <RequireRole area="admin">
        <AdminLayout />
      </RequireRole>
    ),
    children: [
      { index: true, element: <Navigate to="menu" replace /> },
      { path: "dashboard", element: <AdminDashboardPage /> },
      { path: "sales", element: <SalesPage /> },
      { path: "activity", element: <ActivityPage /> },
      { path: "branches", element: <BranchManagementPage /> },
      { path: "recipes", element: <RecipePage /> },
      { path: "inventory", element: <Navigate to="../stock" replace /> },
      { path: "ingredients", element: <AdminIngredientsPage /> },
      { path: "stock", element: <AdminStockPage /> },
      { path: "purchase-receipts", element: <AdminReceiptsPage /> },
      { path: "stocktakes", element: <AdminStocktakesPage /> },
      { path: "cashflow", element: <CashbookPage /> },
      { path: "shifts", element: <ShiftPage inAdmin /> },
      { path: "ai-reports", element: <AiReportsPage /> },
      // Các chức năng trong phạm vi BE 3.1–3.7 -> UI khớp Figma
      { path: "menu", element: <MenuCatalogPage /> },
      { path: "tables", element: <TableLayoutPage /> },
      { path: "printers", element: <PrintersPage /> },
      { path: "kitchen-stations", element: <KitchenStationsPage /> },
      { path: "employees", element: <PaymentAndStaffPage key="staff" /> },
      { path: "payment-settings", element: <PaymentAndStaffPage key="payment" payment /> },
      { path: "orders", element: <OrdersRefundPage /> },
      { path: "vietqr-reconciliation", element: <VietQrReconciliationPage /> },
      { path: "ai-ocr", element: <AiBillOcrPage /> },
      { path: "profile", element: <AccountProfilePage /> },
    ],
  },
  {
    path: "/pos",
    element: (
      <RequireRole area="pos">
        <PosLayout />
      </RequireRole>
    ),
    children: [
      { index: true, element: <Navigate to="tables" replace /> },
      { path: "tables", element: <PosTablesPage /> },
      { path: "shift", element: <ShiftPage /> },
      { path: "refunds", element: <PosRefundPage /> },
    ],
  },
  {
    path: "/kds",
    element: (
      <RequireRole area="kds">
        <KdsLayout />
      </RequireRole>
    ),
    children: [
      { index: true, element: <Navigate to="kitchen" replace /> },
      { path: "kitchen", element: <KitchenPage /> },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
]);

export function AppRouter() {
  return (
    <Suspense fallback={<Loading />}>
      <RouterProvider router={router} />
    </Suspense>
  );
}
