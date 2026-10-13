# Kiến Trúc Ứng Dụng Frontend Web (bf-frontend-web)

## 1. Tổng Quan
`bf-frontend-web` là phân hệ ứng dụng web thuộc hệ thống **Business Platform phục vụ Hộ kinh doanh (F&B)**, được xây dựng trên nền tảng **Next.js 14 LTS App Router** và **TypeScript strict mode**.

Hệ thống cung cấp giao diện chuyên biệt cho 4 nhóm đối tượng tác nhân:
- **Landing & Onboarding**: Tiếp nhận đăng ký gian hàng và cấp phát Tenant độc lập.
- **Web Admin (`/admin`)**: Cổng quản trị dành cho Chủ cửa hàng (**OWNER**), quản lý danh mục, công thức định lượng (BOM), nhân sự và báo cáo AI.
- **Web POS & Tablet (`/pos`)**: Giao diện cảm ứng dành cho Thu ngân / Phục vụ (**CASHIER**), quản lý sơ đồ bàn real-time, order món và gạch nợ VietQR động.
- **Kitchen Display System - KDS (`/kds`)**: Màn hình dành cho Bếp / Pha chế (**KITCHEN**), nhận lệnh chế biến real-time và phản hồi tiến độ 1 chạm.

---

## 2. Mô Hình Phân Lớp & Điều Hướng

```mermaid
flowchart TD
    subgraph Client["Trình duyệt / Thiết bị"]
        User["Người dùng"]
    end

    subgraph Edge["Next.js Edge Middleware"]
        MW["src/middleware.ts\n(JWT decode & RBAC Route Guard)"]
    end

    subgraph Subsystems["Phân Hệ Ứng Dụng"]
        Public["/ & /login & /register\n(Public & Onboarding)"]
        Admin["/admin/*\n(OWNER Layout & Dashboard)"]
        POS["/pos/*\n(CASHIER Touch Layout)"]
        KDS["/kds/*\n(KITCHEN Real-time Display)"]
    end

    subgraph BackendGateway["Spring Cloud Gateway :8080"]
        GW["API Gateway\n(Rate Limit, CORS, RBAC)"]
        WS["Spring STOMP WebSocket\n(/ws-stomp)"]
    end

    User --> MW
    MW --> Public
    MW --> Admin
    MW --> POS
    MW --> KDS

    Admin -->|HTTP REST + Bearer| GW
    POS -->|HTTP REST + Bearer| GW
    POS <-->|STOMP over SockJS| WS
    KDS <-->|STOMP over SockJS| WS
```

---

## 3. Các Quyết Định Kiến Trúc Then Chốt

| Thành phần | Lựa chọn | Lý do & Trade-off |
| :--- | :--- | :--- |
| **Framework** | Next.js 14.2 LTS App Router | Đảm bảo tương thích cao nhất với các thư viện WebSocket, hệ sinh thái React 18 ổn định, hỗ trợ Server Components cho Landing/Admin và Client Components cho POS/KDS. |
| **Giao Thức Real-time** | `@stomp/stompjs` + `sockjs-client` | Tương thích trực tiếp với Spring WebSocket STOMP Message Broker của backend Core; hỗ trợ auto-reconnect và heartbeat 4s. |
| **Xác thực & Phiên** | Cookie-based Access Token | Token lưu trong Cookie (`bf_access_token`) giúp Next.js Middleware kiểm tra và phân luồng RBAC trước khi request vào các trang nhạy cảm (`/admin`, `/pos`, `/kds`). |
| **Server State** | TanStack Query v5 | Cache dữ liệu danh mục món, sơ đồ bàn; giảm tải API và tự động invalidate khi có STOMP event. |
| **Kiểm tra Môi trường** | Zod Schema (`src/lib/env.ts`) | Đảm bảo biến môi trường bắt buộc được kiểm tra tính hợp lệ ngay từ lúc build. |

---

## 4. Phân Quyền (RBAC Matrix)

| Đường dẫn | Vai trò được phép | Xử lý khi không có quyền |
| :--- | :--- | :--- |
| `/admin/*` | `OWNER` | Chuyển hướng về trang mặc định theo vai trò |
| `/pos/*` | `CASHIER`, `OWNER` | Chuyển hướng về trang mặc định theo vai trò |
| `/kds/*` | `KITCHEN`, `OWNER` | Chuyển hướng về trang mặc định theo vai trò |
| Chưa đăng nhập | Khách | Chuyển hướng sang `/login?redirect=...` |

