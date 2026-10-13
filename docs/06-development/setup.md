# Hướng Dẫn Cài Đặt & Phát Triển (Setup Guide)

## 1. Yêu Cầu Môi Trường
- **Node.js**: `>= 18.17.0` (Đang phát triển trên Node.js v24.21 LTS).
- **Package Manager**: `pnpm` v12.x (hoặc `npm` v11.x).

---

## 2. Cài Đặt Ban Đầu

1. Clone repo và chuyển vào thư mục dự án:
   ```bash
   cd bf-frontend-web
   ```

2. Cài đặt các thư viện phụ thuộc bằng `pnpm`:
   ```bash
   pnpm install
   ```

3. Cấu hình biến môi trường:
   Sao chép file `.env.example` thành `.env.local`:
   ```bash
   cp .env.example .env.local
   ```

   Nội dung mẫu của `.env.local`:
   ```env
   NEXT_PUBLIC_API_GATEWAY_URL=http://localhost:8080
   NEXT_PUBLIC_WS_ENDPOINT=http://localhost:8080/ws-stomp
   AUTH_COOKIE_NAME=bf_access_token
   AUTH_REFRESH_COOKIE_NAME=bf_refresh_token
   ```

---

## 3. Các Lệnh Phát Triển & Kiểm Thử

| Lệnh | Mục đích |
| :--- | :--- |
| `pnpm dev` | Khởi chạy máy chủ phát triển Next.js tại `http://localhost:3000` |
| `pnpm type-check` | Kiểm tra tĩnh kiểu dữ liệu toàn bộ dự án với TypeScript strict mode |
| `pnpm lint` | Chạy ESLint để rà soát lỗi cú pháp và quy chuẩn mã nguồn |
| `pnpm build` | Biên dịch bản tối ưu sản phẩm (Production build) |
| `pnpm start` | Khởi chạy ứng dụng với bản build production |

