# Backend requests from Frontend

## CP4-C01 — Tenant lock success responses absent from OpenAPI

Status: BLOCKED_CONTRACT / OWNER_SCOPE_APPROVAL_REQUIRED. Date: 2026-12-11.

Affected: POST /api/v1/platform/tenants/{tenantId}/prepare-lock and PUT /api/v1/platform/tenants/{tenantId}/status.

Evidence: canonical Docs cbf74822c50ef79898c313cc6493cb2555a45a38 Auth/Gateway snapshots declare only 401/403/503/409; their success DTOs are attached to 409, with no HTTP 200. Backend 89a11ce6a47ccdbfe4680652f8bc16817e3421b4 PlatformTenantController returns ResponseEntity.ok for both methods. PlatformTenantProvidersPostgresTest also expects 200 on successful preparation/status change.

Impact: generated types faithfully omit success 200; typed Frontend lock/status integration is blocked. Do not treat 409 as success or edit generated files manually. Other Portal read/plan/support design work is independent.

Requested future scope: owner-authorized correction of OpenAPI response annotations and regenerated canonical Auth/Gateway snapshots; preserve business behavior, proof TTL/bindings/atomicity and error outcomes. This entry grants no Backend or Docs modification authority. No correction has been implemented in CP4.

Traceability: US-58 / UC-43; CP4 design review package under the task-local QA directory. UI, actual Backend integration and mutation smoke remain unimplemented/not run at this design-only checkpoint.