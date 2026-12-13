import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { RequireRole } from "@/shared/auth/RequireRole";
import { ComingSoonPage } from "@/shared/ui/ComingSoonPage";
import { NotFoundPage } from "@/shared/ui/NotFoundPage";

// Mỗi khu vực được tải riêng để bundle POS không chứa code của Web Admin và ngược lại.
const LandingPage = lazy(() => import("@/features/landing/pages/LandingPage").then((m) => ({ default: m.LandingPage })));
const OwnerLoginPage = lazy(() => import("@/features/auth/pages/OwnerLoginPage").then((m) => ({ default: m.OwnerLoginPage })));
const DeviceSetupPage = lazy(() => import("@/features/auth/pages/DeviceSetupPage").then((m) => ({ default: m.DeviceSetupPage })));
const DeviceLoginPage = lazy(() => import("@/features/auth/pages/DeviceLoginPage").then((m) => ({ default: m.DeviceLoginPage })));
const AdminLayout = lazy(() => import("@/features/admin/AdminLayout").then((m) => ({ default: m.AdminLayout })));
const AdminDashboardPage = lazy(() => import("@/features/admin/pages/DashboardPage").then((m) => ({ default: m.DashboardPage })));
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
const WarehousePage = lazy(() => import("@/features/inventory/pages/InventoryPages").then(m => ({ default: m.WarehousePage })));

function Loading() {
  return <div className="p-8 text-sm text-slate-500">Đang tải…</div>;
}

const router = createBrowserRouter([
  { path: "/", element: <LandingPage /> },
  { path: "/login", element: <OwnerLoginPage /> },
  { path: "/forgot-password", element: <RecoveryPage /> },
  { path: "/reset-password", element: <RecoveryPage /> },
  { path: "/platform/login", element: <PlatformLoginPage /> },
  { path: "/platform", element: <RequireRole area="platform"><PlatformLayout /></RequireRole>, children: [
    { index: true, element: <Navigate to="tenants" replace /> },
    { path: "tenants", element: <TenantDirectoryPage /> },
    { path: "tenants/:tenantId", element: <TenantDetailPage /> },
  ] },
  { path: "/warehouse", element: <RequireRole area="warehouse"><WarehousePage /></RequireRole> },
  { path: "/register", element: <ComingSoonPage title="Đăng ký gian hàng" description="Luồng đăng ký chủ quán và khởi tạo gian hàng sẽ được bổ sung ở giai đoạn sau." /> },
  { path: "/device/setup", element: <DeviceSetupPage /> },
  { path: "/device/login", element: <DeviceLoginPage /> },
  {
    path: "/admin",
    element: (
      <RequireRole area="admin">
        <AdminLayout />
      </RequireRole>
    ),
    children: [
      { index: true, element: <Navigate to="dashboard" replace /> },
      { path: "dashboard", element: <AdminDashboardPage /> },
      { path: "ingredients", element: <AdminIngredientsPage /> },
      { path: "stock", element: <AdminStockPage /> },
      { path: "menu", element: <ComingSoonPage title="Thực đơn & Nhóm món" /> },
      { path: "recipes", element: <RecipePage /> },
      { path: "employees", element: <ComingSoonPage title="Nhân viên & Phân quyền" /> },
      { path: "cashflow", element: <CashbookPage /> },
      { path: "ai-reports", element: <ComingSoonPage title="Báo cáo thông minh (AI)" /> },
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
      { path: "shift", element: <ShiftPage /> },
      { path: "tables", element: <PosTablesPage /> },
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
