import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { RequireRole } from "@/shared/auth/RequireRole";
import { BlankPage } from "@/shared/ui/BlankPage";
import { NotFoundPage } from "@/shared/ui/NotFoundPage";

// Mỗi khu vực được tải riêng để bundle POS không chứa code của Web Admin và ngược lại.
const LandingPage = lazy(() => import("@/features/landing/pages/LandingPage").then((m) => ({ default: m.LandingPage })));
const OwnerLoginPage = lazy(() => import("@/features/auth/pages/OwnerLoginPage").then((m) => ({ default: m.OwnerLoginPage })));
const RegisterPage = lazy(() => import("@/features/auth/pages/RegisterPage").then((m) => ({ default: m.RegisterPage })));
const ResetPasswordAndBranchPage = lazy(() =>
  import("@/features/auth/pages/ResetPasswordAndBranchPage").then((m) => ({ default: m.ResetPasswordAndBranchPage })),
);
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

const PosLayout = lazy(() => import("@/features/pos/PosLayout").then((m) => ({ default: m.PosLayout })));
const PosTablesPage = lazy(() => import("@/features/pos/pages/TablesPage").then((m) => ({ default: m.TablesPage })));
const KdsLayout = lazy(() => import("@/features/kds/KdsLayout").then((m) => ({ default: m.KdsLayout })));
const KitchenPage = lazy(() => import("@/features/kds/pages/KitchenPage").then((m) => ({ default: m.KitchenPage })));
const PlatformPortalPage = lazy(() =>
  import("@/features/platform/pages/PlatformPortalPage").then((m) => ({ default: m.PlatformPortalPage })),
);

function Loading() {
  return <div className="p-8 text-sm text-slate-500">Đang tải…</div>;
}

const router = createBrowserRouter([
  { path: "/", element: <LandingPage /> },
  { path: "/login", element: <OwnerLoginPage /> },
  { path: "/register", element: <RegisterPage /> },
  { path: "/forgot-password", element: <ResetPasswordAndBranchPage /> },
  { path: "/device/setup", element: <DeviceSetupPage /> },
  { path: "/device/login", element: <DeviceLoginPage /> },
  { path: "/platform", element: <PlatformPortalPage /> },
  {
    path: "/admin",
    element: (
      <RequireRole area="admin">
        <AdminLayout />
      </RequireRole>
    ),
    children: [
      { index: true, element: <Navigate to="menu" replace /> },
      // Các chức năng ngoài phạm vi BE đã liệt kê -> trang trắng tinh (BlankPage)
      { path: "dashboard", element: <BlankPage /> },
      { path: "recipes", element: <BlankPage /> },
      { path: "inventory", element: <BlankPage /> },
      { path: "cashflow", element: <BlankPage /> },
      { path: "ai-reports", element: <BlankPage /> },
      // Các chức năng trong phạm vi BE 3.1–3.7 -> UI khớp Figma
      { path: "menu", element: <MenuCatalogPage /> },
      { path: "tables", element: <TableLayoutPage /> },
      { path: "printers", element: <PrintersPage /> },
      { path: "kitchen-stations", element: <KitchenStationsPage /> },
      { path: "employees", element: <PaymentAndStaffPage /> },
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
