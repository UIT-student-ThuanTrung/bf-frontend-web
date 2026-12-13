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
