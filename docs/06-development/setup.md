# Hướng dẫn cài đặt và phát triển

## 1. Yêu cầu môi trường

- Node.js 20 trở lên.
- pnpm 9 trở lên.

Repo không còn `pnpm-lock.yaml` (đã xóa cùng dự án Next.js). Chạy `pnpm install` để tạo lại lockfile và commit file mới.

## 2. Cài đặt

```bash
pnpm install
cp .env.example .env.local
```

Biến môi trường (`.env.local`):

```env
VITE_API_GATEWAY_URL=http://localhost:8080
VITE_WS_ENDPOINT=http://localhost:8080/ws-stomp
```

Mặc định ứng dụng dùng `http://localhost:8080`, nên không cần đặt biến nếu gateway chạy ở địa chỉ này. Gateway phải cho phép CORS từ `http://localhost:3000`.

## 3. Lệnh

| Lệnh | Mục đích |
| :--- | :--- |
| `pnpm dev` | Máy chủ phát triển tại `http://localhost:3000` |
| `pnpm type-check` | Kiểm tra kiểu TypeScript (`tsc --noEmit`) |
| `pnpm lint` | ESLint với flat config |
| `pnpm test` | Chạy test một lần bằng Vitest |
| `pnpm build` | Kiểm tra kiểu rồi build vào `dist/` |
| `pnpm preview` | Chạy bản build tại cổng mặc định của Vite |

## 4. Kiểm thử thủ công

1. Chạy gateway và các service auth ở môi trường local.
2. Mở `/login` và đăng nhập bằng tài khoản OWNER.
3. Mở `/device/setup`, nhập mã gian hàng, rồi đăng nhập bằng tài khoản nhân viên ở `/device/login`.
4. Kiểm tra mỗi vai trò chỉ vào được khu vực của mình. Ví dụ CASHIER không vào được `/admin`.

## 5. Ghi chú

- Dự án đã được chuyển từ Next.js sang Vite. Không dùng lại lệnh `next dev` hay `next build`.
- Ghi chú về chuyển đổi và các thay đổi hành vi nằm trong `docs/07-refactor/`.
