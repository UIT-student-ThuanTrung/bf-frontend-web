# Backend requests from Frontend

## CP4-C01 — Tenant lock success responses absent from OpenAPI

Status: BLOCKED_CONTRACT / OWNER_SCOPE_APPROVAL_REQUIRED. Date: 2026-12-11.

Affected: POST /api/v1/platform/tenants/{tenantId}/prepare-lock and PUT /api/v1/platform/tenants/{tenantId}/status.

Evidence: canonical Docs cbf74822c50ef79898c313cc6493cb2555a45a38 Auth/Gateway snapshots declare only 401/403/503/409; their success DTOs are attached to 409, with no HTTP 200. Backend 89a11ce6a47ccdbfe4680652f8bc16817e3421b4 PlatformTenantController returns ResponseEntity.ok for both methods. PlatformTenantProvidersPostgresTest also expects 200 on successful preparation/status change.

Impact: generated types faithfully omit success 200; typed Frontend lock/status integration is blocked. Do not treat 409 as success or edit generated files manually. Other Portal read/plan/support design work is independent.

Requested future scope: owner-authorized correction of OpenAPI response annotations and regenerated canonical Auth/Gateway snapshots; preserve business behavior, proof TTL/bindings/atomicity and error outcomes. This entry grants no Backend or Docs modification authority. No correction has been implemented in CP4.

Traceability: US-58 / UC-43; CP4 design review package under the task-local QA directory. UI, actual Backend integration and mutation smoke remain unimplemented/not run at this design-only checkpoint.
## CP4 delivery checkpoint — 2026-12-11

C-01 historical entry above is superseded: Backend PR78 merge ceef4bb and Docs PR30 merge3a463ff integrated response metadata; Frontend b363728 synchronized canonical200/409. Docs PR31 subsequently integrated approved CP4 design at294cf65. No Backend/contract edits requested by this Frontend implementation.

Deferred dependencies remain: staff identity lookup for early PIN unlock; authorized active-device switch; idle/KDS configuration and open-shift integration; logo/QR/link setup. Do not invent missing endpoints or expand authority to hide these gaps. MANAGER email-login clarification still pending; current email-login slice is OWNER only.

UC-03 E4 requires a separately scoped durable tenant/actor business-draft ownership/persistence/replay design. Current remote query-cache teardown does not establish E4 and must not erase unsynchronized business data. Existing POS business state is still mock/component-local; no new offline store or replay policy was introduced.

US-58 support implementation is grant/history/revoke only; delegated data-access draft remains unapproved. US-19 whole story and remaining US/UC acceptance are PARTIAL. Actual Backend smoke depends on an available isolated runtime; mocked browser/unit fixtures are not live Backend evidence.

## Batch4 C-02 — Receipt approval request schema collision — 12/12/2026

Status: LOCAL_CORRECTION_VERIFIED / INTEGRATION_PENDING. Owner approved the bounded local correction in this task. Runtime and canonical POST /api/v1/auth/receipt-approvals previously referenced the unrelated internal access-verify Request schema. Actual public receipt approval still accepted its six-field body.

Backend 0b637705fd5d7235953f3e1aaa249656b4ac3ebb gives the public request its own ReceiptApprovalRequest schema and extends the existing live OpenAPI regression. Docs 2d39106327e70f67daf866ffc841d5672edc86da updates only Auth/Gateway request metadata plus CHANGELOG. Generated types here use this corrected local commit; no manual generated edit or shadow DTO. Backend behavior/status/payload/security policy remain unchanged. Published Docs/main is not yet corrected. Publication/integration requires a later owner gate; no push, merge or deploy is authorized here.


## Batch5 US-06 — Recipe owner labels and browser CORS —13/12/2026

Owner approved Batch5–7 scope and five layouts under controlled autonomous delivery. Tokens1.1 and SCR-ADM-08 apply; no business/security authority, GOLDEN, price/quote, OWNER OTP or deployment change.

Recipe owner display metadata is INTEGRATED_POST_MERGE_VERIFIED: Backend [PR83](https://github.com/UIT-student-ThuanTrung/bf-backend-core/pull/83), merge ae6baeb670449383f4a5a355e8fdc2c0476cb62b; Docs [PR35](https://github.com/UIT-student-ThuanTrung/bf-product-docs/pull/35), merge26af895cbd7d5b0d646dc728cc2ded8c76aac25e. Public groupCode/groupName/itemCode/itemName allow explicit final-quantity configuration. Internal reference wire records remain unchanged. Generated client comes from this canonical Docs/main, deterministic2/2; no manual generated edit.

B5-CORS01 is INTEGRATED_POST_MERGE_VERIFIED: Backend [PR84](https://github.com/UIT-student-ThuanTrung/bf-backend-core/pull/84), merge daac8a9703c9ed6e954f1aa04cd24fa77bb30bc6. Actual browser login/Inventory work while Catalog browser reads fail; Gateway regressions reproduce duplicated allow-origin headers for Catalog and Recipe. Minimal correction uses RETAIN_UNIQUE on those two public routes for allow-origin/credentials only. The allowlist, auth boundaries, payloads, statuses and conflicting-origin rejection remain unchanged. Local Gateway52/52, build and conventions PASS. Default existing hosted Gateway task executes the regression class; no new dedicated task. PR verification:4 workflows/7 jobs PASS,5 policy skips;168 required tests PASS/0 skipped with XML/manifests/digests/cleanup. Fresh push49053249370:60 required PASS/0 skipped; identity76/revocation22/reset10 NOT_RUN_PUSH_POLICY. Final local Frontend234 tests/type-check/lint/build PASS. Actual browser15 checks +43 service/HTTP assertions PASS, matching source/JAR digests and exact cleanup. The prerequisite gates are satisfied; Frontend publication/whole-story closure are separate steps.

Recipe publication has no released idempotency API. Frontend keeps a same-session, actor/tenant/epoch/owner scoped uncertain outcome, blocks automatic replay, reads history, and requires explicit acknowledgment before another intentional create. Matching server content is not proof of the exact prior operation. No durable/offline replay or invented header/API is claimed. Approved Batch6/7 API, dependency and policy gates remain.


## US-20 P2 · Hợp đồng OTP OWNER

Thiết kế SCR-ADM-01/02 v1.1 đã được duyệt. Frontend cần Backend PR #123 và phần công bố hợp đồng Gateway cho các thao tác đăng nhập, xác minh, thiết lập và phục hồi OTP OWNER theo phạm vi đã duyệt. Cấp phiên đầy đủ sau xác minh yếu tố. Khôi phục thu hồi phiên cũ và yêu cầu đăng ký lại. Chỉ bật giao diện sau khi Auth/Gateway đã phát hành và schema được đồng bộ từ Docs. Giao diện mặc định tắt qua cấu hình bản build.


## US-22 / US-30 · Giảm giá demo trong POS

Cần hợp đồng Gateway đã công bố cho ba thao tác trong Backend #127: đọc quyền áp dụng theo đơn, áp dụng trong hạn mức, đọc người duyệt có quyền ở quầy gốc. Luồng vượt hạn mức sử dụng thao tác đã công bố `discount-approval` của Backend #126. Giao diện chỉ hiển thị khi máy chủ trả quyền áp dụng và không thay đổi thuế, phí hoặc quyền thu thay.

## US-24 · Chi nhánh, giá và trạng thái món

Catalog cần cung cấp danh sách và thao tác lưu/xóa ghi đè của chi nhánh lấy từ phiên OWNER. POS và Order dùng giá, trạng thái bán hiệu lực của Catalog. Scope ghi trong SCR-ADM-10 v1.2 và UC-05. Phụ thuộc triển khai tại [Backend #134](https://github.com/UIT-student-ThuanTrung/bf-backend-core/pull/134) và snapshot sinh từ runtime tại [Product Docs #72](https://github.com/UIT-student-ThuanTrung/bf-product-docs/pull/72).

### US-36 · Ghi nhận hoàn VietQR thủ công

POS dùng trường manualQrRefundReference của Order refund theo Docs #73. Trường bắt buộc cho đơn đã thu qua một giao dịch VietQR. Order lưu mã và gửi bút toán BANK OUT sang Cashflow.
