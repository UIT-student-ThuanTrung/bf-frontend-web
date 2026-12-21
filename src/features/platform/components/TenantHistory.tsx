import { businessLabel } from "@/shared/lib/business-labels";
import { shortCode } from "@/shared/auth/useStaffNames";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/shared/auth/useSession";
import { formatDateTime } from "@/shared/lib/date-time";
import { useAction } from "@/shared/lib/use-action";
import { Dialog } from "@/shared/ui/Dialog";
import { Feedback } from "@/shared/ui/AuthPanel";
import { auditHistory, supportHistory, revokeSupport, platformKey } from "@/features/platform/api/platform-api";
import { Pagination, ReadError } from "@/features/platform/components/ReadFeedback";
export function TenantHistory({ tenantId, kind, tenantLabel = tenantId, onRevoke }: { onRevoke?: (id: string) => void; tenantId: string; tenantLabel?: string; kind: "audit" | "support" }) {
  const session = useSession(); const actor = session?.claims.subject ?? ""; const client = useQueryClient(); const action = useAction(); const [page, setPage] = useState(0); const [revoke, setRevoke] = useState<{ id: string; ticket?: string; admin?: string; expiresAt?: string } | null>(null); const [success, setSuccess] = useState("");
  const support = useQuery({ queryKey: [...platformKey(actor), tenantId, "support", page], enabled: kind === "support" && !!session, queryFn: ({ signal }) => supportHistory(tenantId, page, signal) });
  const audit = useQuery({ queryKey: [...platformKey(actor), tenantId, "audit", page], enabled: kind === "audit" && !!session, queryFn: ({ signal }) => auditHistory(tenantId, page, signal) });
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const query = kind === "support" ? support : audit;
  if (query.isPending) return <p role="status">Đang tải lịch sử…</p>;
  if (query.isError) return <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} />;
  return <section className="cp4-panel"><h2>{kind === "support" ? "Phiên hỗ trợ" : "Nhật ký thao tác"}</h2><Feedback success message={success} />{kind === "support" && support.data && <>{support.data.content.length === 0 ? <p>Chưa có phiên hỗ trợ.</p> : <div className="cp4-table-scroll" tabIndex={0} role="region" aria-label="Lịch sử hỗ trợ"><table><thead><tr><th>Phiếu hỗ trợ / Người cấp</th><th>Lý do / Căn cứ chấp thuận</th><th>Hạn</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>{support.data.content.map(row => <tr key={row.id}><td>{row.ticketNumber ?? "—"}<br />{row.adminUsername ?? "—"}</td><td>{row.reason ?? "—"}<br />{row.consentBasis ?? "—"}</td><td>{formatDateTime(row.expiresAt)}</td><td>{row.revokedAt ? "Đã thu hồi" : row.expiresAt && Date.parse(row.expiresAt) <= now ? "Đã hết hạn" : row.isActive === true ? "Đang hiệu lực" : row.isActive === false ? "Không còn hiệu lực" : "Chưa xác định hiệu lực"}</td><td><button disabled={!row.isActive || !!row.revokedAt || (!!row.expiresAt && Date.parse(row.expiresAt) <= now)} onClick={() => { action.setMessage(""); setRevoke({ id: row.id, ticket: row.ticketNumber, admin: row.adminUsername, expiresAt: row.expiresAt }); }}>Thu hồi phiên</button></td></tr>)}</tbody></table></div>}</>}{kind === "audit" && audit.data && <>{audit.data.content.length === 0 ? <p>Chưa có nhật ký.</p> : <div className="cp4-table-scroll" tabIndex={0} role="region" aria-label="Nhật ký thao tác"><table><thead><tr><th>Thời điểm</th><th>Người thực hiện</th><th>Hành động</th><th>Lý do</th></tr></thead><tbody>{audit.data.content.map(row => <tr key={row.id}><td>{formatDateTime(row.createdAt)}</td><td>{row.adminUsername ?? "—"}</td><td>{businessLabel(row.action)}</td><td>{row.reason ?? "—"}</td></tr>)}</tbody></table></div>}</>}{query.data && <Pagination page={query.data.pageNumber} last={query.data.isLast} total={query.data.totalElements} busy={query.isFetching} change={setPage} />}{revoke && <Dialog title="Thu hồi phiên hỗ trợ" busy={action.busy} onClose={() => setRevoke(null)}><p>Gian hàng {tenantLabel} · Phiếu hỗ trợ {revoke.ticket ?? "chưa có mã"} · Phiên {shortCode(revoke.id)}</p>
    <p>Người cấp {revoke.admin ?? "chưa xác định"} · Hết hạn {formatDateTime(revoke.expiresAt)}</p>
    <details><summary>Đối chiếu mã phiên</summary><code>{revoke.id}</code></details>
    <p>Quyền chỉ được xác nhận thu hồi sau phản hồi thành công từ máy chủ.</p><Feedback message={action.message} /><button className="primary" disabled={action.busy} onClick={() => void action.run(async () => { try { onRevoke?.(revoke.id); await revokeSupport(tenantId, revoke.id); setRevoke(null); setSuccess("Máy chủ đã xác nhận thu hồi phiên."); } catch { action.setMessage("Chưa xác nhận thu hồi. Phiên trên máy chủ có thể vẫn còn hiệu lực."); } finally { await client.invalidateQueries({ queryKey: platformKey(actor) }); } })}>{action.busy ? "Đang thu hồi…" : "Xác nhận thu hồi"}</button></Dialog>}</section>;
}
