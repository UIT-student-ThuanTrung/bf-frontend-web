# Kiến trúc frontend bf-frontend-web

## 1. Tổng quan

`bf-frontend-web` là ứng dụng web của hệ thống Business Platform F&B. Ứng dụng là một SPA (single-page application) chạy hoàn toàn trên trình duyệt, gọi API qua API Gateway.

Ứng dụng phục vụ bốn nhóm đối tượng:

- **Trang công khai**: trang chủ, đăng nhập chủ cửa hàng, thiết lập thiết bị, đăng nhập ca.
- **Web Admin (`/admin`)**: Chủ cửa hàng (OWNER) và Quản lý (MANAGER).
- **Web POS (`/pos`)**: Thu ngân (CASHIER) và Phục vụ (WAITER), chạy trên máy tính tiền hoặc tablet.
- **KDS (`/kds`)**: Bếp và Bar (KITCHEN).

Thủ kho (STOREKEEPER) dùng App Kho là ứng dụng mobile riêng, nằm ngoài repo này.

## 2. Mô hình chạy

```mermaid
flowchart LR
    subgraph Browser["Trình duyệt / thiết bị"]
        Router["React Router\nsrc/app/router.tsx"]
        Guard["RequireRole\n(điều hướng theo vai trò)"]
        Session["Phiên trong bộ nhớ\nsrc/shared/auth/session.ts"]
        Api["apiClient\nsrc/shared/api/client.ts"]
        Ws["STOMP over SockJS\nsrc/shared/realtime"]
    end

    Gateway["API Gateway :8080\nxác thực JWT, rate limit, CORS"]
    Backend["Các microservice\n(auth, catalog, recipe, ...)"]

    Router --> Guard --> Session
    Api -->|Bearer token| Gateway --> Backend
    Ws -->|STOMP, Bearer| Gateway
```

Khác với Next.js, không còn lớp middleware chạy trên server. Việc kiểm tra vai trò chỉ diễn ra trên trình duyệt, để điều hướng. Backend là nơi kiểm tra quyền thật.

## 3. Các quyết định kiến trúc

| Thành phần | Lựa chọn | Lý do |
| :--- | :--- | :--- |
| Framework | Vite 6 + React 18 | Ứng dụng sau đăng nhập, không cần SEO hay render phía server. Cấu hình ít hơn Next.js. |
| Routing | React Router 7 (`createBrowserRouter`) | Khai báo route tập trung, hỗ trợ lazy-load theo khu vực. |
| Lưu access token | Bộ nhớ | Không để token trong `localStorage` để giảm rủi ro khi có XSS. |
| Thiết bị dùng chung | Mã gian hàng lưu cục bộ, đăng nhập PIN mỗi ca | Phù hợp luồng nhân viên dùng chung thiết bị tại quán. |
| Realtime | `@stomp/stompjs` + `sockjs-client` | Khớp với Spring WebSocket của backend (`/ws-stomp`). |
| Server state | TanStack Query | Cache, retry và trạng thái tải dùng chung. |
| Styling | Tailwind CSS 3 | Giữ nguyên hệ thống token và class đã có. |

## 4. Luồng đăng nhập

| Khu vực | Màn hình | Endpoint backend | Ghi chú |
| :--- | :--- | :--- | :--- |
| Web Admin | `/login` | `POST /api/v1/auth/login` | Email và mật khẩu. Thành công thì chuyển đến `/admin/dashboard`. |
| Thiết bị | `/device/setup` | `POST /api/v1/auth/tenants/resolve` | Nhập mã gian hàng một lần. Lưu `tenantId` cục bộ. |
| POS, KDS | `/device/login` | `POST /api/v1/auth/staffs/login` kèm header `X-Tenant-Id` | Tên đăng nhập và PIN. Xóa PIN sau khi gửi. |

Auth routes were integrated in CP4. Batch 3 inventory contracts and branch context were checked against the merged canonical Gateway snapshot and actual Auth → Gateway → Inventory services.

## 5. Các khoảng trống đã biết

- Staff sessions use the CP4 refresh lifecycle. OWNER branch tokens expire after 15 minutes and return to owner login; tokens remain in memory.
- **Tải lại trang xóa phiên.** Thiết bị POS và KDS phải nhập lại PIN sau khi tải lại trang. Access and refresh tokens are deliberately kept in memory.
- **Dữ liệu nghiệp vụ là mẫu.** POS, KDS và trang tổng quan Web Admin dùng dữ liệu trong `src/mocks/`.
- **Realtime chưa được nối.** `stomp-client.ts` đã có nhưng chưa có màn hình nào dùng.

Chi tiết và các câu hỏi cần quyết định nằm trong [docs/07-refactor/2026-11-04-nextjs-to-vite.md](../07-refactor/2026-11-04-nextjs-to-vite.md).


## Batch 3 — US-40/US-45 inventory

Approved tokens 1.1 and screens SCR-ADM-06, SCR-ADM-07, SCR-STK-01 govern the inventory views. Canonical Gateway input is Docs/main merge `8c115538246fc91e10d87c2dca6918e93227427e`; generated schema is produced with openapi-typescript, never edited manually.

- `/admin/ingredients` and `/admin/stock`: OWNER/MANAGER catalogue administration, stock balances and movement cards.
- `/warehouse`: responsive inventory workspace for OWNER/MANAGER/STOREKEEPER; STOREKEEPER is read-only and enters through device PIN login.
- OWNER selects only server-provided eligible branches. A successful branch exchange replaces the in-memory token and clears requests/cache by session epoch. Staff remain bound to their assigned branch; the client cannot select scope using arbitrary headers.
- Catalogue is tenant-wide; balances, movement cards and opening receipts are branch-bound. Query keys include tenant, branch, actor and epoch. No late response from a previous context is applied.
- Ingredient PATCH uses the exact GET ETag; stale/missing versions require reload. Code, base unit, units and supplier remain immutable in editing. Hiding preserves history; duplicate-name override requires explicit acknowledgement of the server warning.
- RAW opening stock has review/confirm steps and a stable idempotency key. Unknown outcomes retain the same payload/key for explicit retry within the SPA; there is no automatic retry, offline queue or persistence across page reloads. Viewing stock creates no transaction.
- XLSX export goes through the authenticated API client and includes all rows matching applied filters, rather than the visible page. Movement dates use the server branch timezone and half-open UTC bounds. Missing costs display an em dash; zero stays zero.

Run `pnpm type-check`, `pnpm lint`, `pnpm test`, then `pnpm build`. Tests cover role routing, branch exchanges, late-response isolation, ETags, opening retries, binary errors, pagination, filters and dialog focus. Existing dashboard/POS/KDS sample data is outside this delivery. Receipt processing beyond approved opening stock, supplier CRUD, purchasing, accounting and OWNER OTP P2 remain outside scope.
