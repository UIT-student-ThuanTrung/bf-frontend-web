# bf-frontend-web

Giao diện web của nền tảng **Business Platform F&B**: Web Admin (chủ cửa hàng), Web POS (thu ngân, phục vụ) và màn hình bếp KDS.

Ứng dụng là một **SPA React + Vite + TypeScript**. Trước đây là Next.js App Router; xem [docs/07-refactor/2026-11-04-nextjs-to-vite.md](docs/07-refactor/2026-11-04-nextjs-to-vite.md) để biết lý do và các thay đổi hành vi.

## Yêu cầu

- Node.js 20 trở lên.
- pnpm 9 trở lên.

## Bắt đầu nhanh

```bash
pnpm install
cp .env.example .env.local     # chỉnh địa chỉ gateway nếu cần
pnpm dev                       # http://localhost:3000
npm.cmd run dev

```

| Lệnh | Mục đích |
| :--- | :--- |
| `pnpm dev` | Máy chủ phát triển Vite (cổng 3000) |
| `pnpm type-check` | Kiểm tra kiểu TypeScript (strict) |
| `pnpm lint` | ESLint (flat config) |
| `pnpm test` | Vitest, chạy một lần |
| `pnpm build` | Kiểm tra kiểu rồi build production vào `dist/` |
| `pnpm preview` | Xem bản build production |

## Các route

| Đường dẫn | Khu vực | Vai trò được vào | Đăng nhập |
| :--- | :--- | :--- | :--- |
| `/` | Trang chủ | Công khai | — |
| `/login` | Đăng nhập chủ cửa hàng | Công khai | Email và mật khẩu |
| `/device/setup` | Thiết lập thiết bị | Công khai | Nhập mã gian hàng một lần |
| `/device/login` | Đăng nhập ca (POS, KDS) | Công khai | Tên đăng nhập và PIN |
| `/admin/*` | Web Admin | OWNER, MANAGER | Phiên chủ cửa hàng |
| `/pos/*` | Web POS | OWNER, MANAGER, CASHIER, WAITER | Phiên nhân viên |
| `/kds/*` | KDS | OWNER, MANAGER, KITCHEN | Phiên nhân viên |

Các màn hình `/admin/menu`, `/admin/recipes`, `/admin/employees`, `/admin/cashflow`, `/admin/ai-reports`, `/register` hiện là trang "đang phát triển".

## Cấu trúc thư mục

```
src/
├── app/            Router, providers (khai báo route và ngữ cảnh toàn cục)
├── features/       Theo năng lực nghiệp vụ: auth, landing, admin, pos, kds
├── shared/         Dùng chung: api, auth, config, device, realtime, lib, ui
├── mocks/          Dữ liệu mẫu, đánh dấu // MOCK khi thay thế được bằng API
├── assets/fonts/   Font Geist
├── styles/         CSS toàn cục và Tailwind
└── test/           Thiết lập Vitest
```

Quy tắc phụ thuộc giữa các thư mục nằm trong [.agent/rules/00-project-initialization.md](.agent/rules/00-project-initialization.md) và [docs/01-overview/architecture.md](docs/01-overview/architecture.md).

## Tài liệu

- [Kiến trúc](docs/01-overview/architecture.md)
- [Thiết lập và phát triển](docs/06-development/setup.md)
- [Refactor Next.js sang Vite](docs/07-refactor/2026-11-04-nextjs-to-vite.md)

## Trạng thái

Phần xác thực (đăng nhập chủ cửa hàng, thiết lập thiết bị, đăng nhập PIN nhân viên) đã được nối với các endpoint trong tài liệu auth-service. Các màn hình POS, KDS và Web Admin vẫn dùng dữ liệu mẫu trong `src/mocks/`, chưa gọi API nghiệp vụ.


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
