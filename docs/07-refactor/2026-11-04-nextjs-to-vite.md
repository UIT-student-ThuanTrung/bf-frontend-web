# Refactor: từ Next.js sang Vite SPA

Ngày: 04/11/2026. Trạng thái: đã chuyển mã nguồn, chưa kiểm chứng bằng build và test trên máy phát triển.

## 1. Lý do

- Ứng dụng nằm sau đăng nhập, dữ liệu realtime, dùng trên thiết bị dùng chung. Không có nhu cầu SEO hay render phía server.
- Lớp middleware của Next.js đọc JWT từ cookie `bf_access_token`, nhưng backend không set cookie này. Trên thực tế, việc bảo vệ route không hoạt động với đăng nhập thật.
- Kiến trúc SPA đơn giản hơn: một bundle, cấu hình ít, dễ kiểm soát phần tải theo khu vực.

## 2. Những gì đã thay đổi

| Hạng mục | Trước (Next.js 14) | Sau (Vite) |
| :--- | :--- | :--- |
| Build | `next dev`, `next build` | `vite`, `tsc --noEmit && vite build` |
| Routing | App Router, thư mục `src/app/` | `createBrowserRouter` trong `src/app/router.tsx` |
| Bảo vệ route | `src/middleware.ts` đọc cookie | `RequireRole` đọc phiên trong bộ nhớ |
| Biến môi trường | `NEXT_PUBLIC_*`, `AUTH_COOKIE_NAME` | `VITE_API_GATEWAY_URL`, `VITE_WS_ENDPOINT` |
| Font | `next/font/local` | `@font-face` trong `src/styles/globals.css` |
| Lint | `next lint`, `.eslintrc.json` | ESLint 9 flat config (`eslint.config.js`) |
| Test | Chưa có | Vitest, Testing Library (`src/**/*.test.ts`) |
| Lockfile | `pnpm-lock.yaml` | Đã xóa, cần `pnpm install` để tạo lại |
| Cổng dev | 3000 | 3000 (giữ nguyên) |

## 3. Thay đổi hành vi

Những thay đổi này khác với bản Next.js cũ. Cần xác nhận với nhóm.

1. **Vai trò STOREKEEPER.** Bản cũ điều hướng STOREKEEPER về `/admin/dashboard`, nhưng trang này chỉ cho OWNER, nên gây vòng lặp chuyển hướng. Bản mới điều hướng về `/`, vì App Kho là ứng dụng mobile.
2. **MANAGER được vào Web Admin, POS và KDS.** Bản cũ chỉ cho OWNER. Đây là quyết định theo danh sách vai trò của backend. Cần xác nhận.
3. **WAITER được vào POS.** Bản cũ không có vai trò này.
4. **Đăng nhập nhân viên qua PIN.** Bản cũ không có trang đăng nhập nhân viên, nên POS và KDS không vào được. Bản mới thêm luồng thiết lập thiết bị và đăng nhập PIN theo tài liệu auth-service.
5. **Trạng thái realtime.** Bản cũ hiển thị "STOMP Real-time: Đã kết nối" và "WebSocket Live" dù chưa có kết nối thật. Bản mới hiển thị "chưa kết nối".
6. **Tải lại trang xóa phiên.** Bản cũ không hoạt động với đăng nhập thật nên không có hành vi này để so sánh. Đây là hệ quả của lựa chọn lưu token trong bộ nhớ.
7. **Dữ liệu tổng quan.** Số liệu trang tổng quan là mẫu, đã đánh dấu rõ trên giao diện.

## 4. Các câu hỏi cần quyết định

| # | Câu hỏi | Ảnh hưởng | Đề xuất |
| :--- | :--- | :--- | :--- |
| 1 | Backend có cung cấp refresh token không? Nếu có, cookie hay body? | Phiên có tồn tại qua lần tải lại trang không | Yêu cầu backend tài liệu hóa `POST /api/v1/auth/refresh` và cookie refresh httpOnly |
| 2 | Thiết bị POS, KDS có được lưu token trong `sessionStorage` không? | Trải nghiệm ca làm việc, rủi ro XSS | Chỉ chấp nhận nếu có CSP chặt và đã đánh giá rủi ro |
| 3 | Response của `POST /api/v1/auth/login` có những trường gì? | `AccessTokenResponse` trong `auth-api.ts` | Đối chiếu với code `OwnerAuthController` |
| 4 | Claim JWT thực tế là `tenant_id` hay `tenantId`? | `decodeJwtClaims` hỗ trợ cả hai | Xác nhận bằng một token thật |
| 5 | Có endpoint đăng xuất để thu hồi token không? | Hiện đăng xuất chỉ xóa phiên trên trình duyệt | Xác nhận với backend |
| 6 | Vai trò nào được vào POS và KDS? | Danh sách `AREA_ROLES` trong `roles.ts` | Xác nhận với nhóm nghiệp vụ |

## 5. Kiểm chứng

Trong quá trình refactor, môi trường không kết nối được registry npm, nên không cài được dependency. Các kiểm tra đã thực hiện:

- Cú pháp TypeScript của toàn bộ file trong `src/`: không có lỗi.
- Mọi import nội bộ (`@/...`, đường dẫn tương đối) đều trỏ tới file tồn tại.
- Không còn tham chiếu `next/*`, `process.env`, `NEXT_PUBLIC_*`, `"use client"`.
- Kiểm tra kiểu: các lỗi còn lại đều do thiếu package (`vite/client`, `react-router`, `@testing-library/jest-dom`, `@types/react`), sẽ hết sau khi chạy `pnpm install`.

Chưa thực hiện: `pnpm install`, `pnpm build`, `pnpm test`, `pnpm lint`, chạy ứng dụng với gateway thật. Các lệnh này cần chạy trên máy phát triển trước khi merge.

## 6. Việc tiếp theo

1. Chạy `pnpm install`, commit `pnpm-lock.yaml` mới.
2. Chạy `pnpm type-check`, `pnpm lint`, `pnpm test`, `pnpm build` và ghi kết quả.
3. Đối chiếu các endpoint trong `auth-api.ts` với code backend.
4. Quyết định các mục trong bảng ở mục 4.
5. Nối POS và KDS với API khi `order-service`, `kitchen-service`, `table-service` sẵn sàng. Thay từng file trong `src/mocks/` bằng dữ liệu thật.
