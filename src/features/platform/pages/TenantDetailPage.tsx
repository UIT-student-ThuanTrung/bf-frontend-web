import { MessageBox } from "@/shared/ui/MessageBox";
import { businessLabel } from "@/shared/lib/business-labels";
import { SupportPanel } from "../components/SupportPanel";
import type { SupportView } from "../api/platform-api";
import { useCallback, useState } from "react";
import { Link, useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { getSessionEpoch } from "@/shared/auth/session";
import { useSession } from "@/shared/auth/useSession";
import { formatDateTime } from "@/shared/lib/date-time";
import { tenantDetail, platformKey } from "@/features/platform/api/platform-api";
import { ReadError } from "@/features/platform/components/ReadFeedback";
import { TenantControls } from "@/features/platform/components/TenantControls";
import { TenantHistory } from "@/features/platform/components/TenantHistory";
export function TenantDetailPage() {
  const session = useSession();
  const { tenantId } = useParams();
  return <ScopedDetail key={JSON.stringify([tenantId, session?.claims.subject, getSessionEpoch()])} />;
}
function ScopedDetail() {
  const session = useSession(); const { tenantId = "" } = useParams(); const [tab, setTab] = useState<"summary" | "support" | "audit">("summary"); const valid = z.string().uuid().safeParse(tenantId).success;
  const [support, setSupport] = useState<SupportView>();
  const [notice, setNotice] = useState("");
  const exit = useCallback((message: string) => { setSupport(undefined); setNotice(message); }, []);
  const detail = useQuery({ queryKey: [...platformKey(session?.claims.subject ?? ""), tenantId, "detail"], enabled: valid && !!session, queryFn: ({ signal }) => tenantDetail(tenantId, signal) });
  if (!valid) return <p role="alert">Không tìm thấy gian hàng hợp lệ.</p>;
  if (detail.isPending) return <p role="status">Đang tải gian hàng…</p>;
  if (detail.isError) return <ReadError error={detail.error} busy={detail.isFetching} retry={() => void detail.refetch()} />;
  const t = detail.data;
  return <><Link to="/platform/tenants">← Danh sách gian hàng</Link><h1>{t.tenantName}</h1><p>{t.tenantCode} · {businessLabel(t.status)} · {t.subscriptionPlan} · Hết hạn: {formatDateTime(t.planExpiresAt)}</p><TenantControls key={tenantId} tenant={t} onGrant={view => {
    setSupport(view); setNotice(""); setTab("support");
  }} /><nav className="cp4-actions" aria-label="Nội dung chi tiết"><button aria-current={tab === "summary" ? "page" : undefined} onClick={() => { exit(""); setTab("summary"); }}>Tổng quan</button><button aria-current={tab === "support" ? "page" : undefined} onClick={() => setTab("support")}>Hỗ trợ</button><button aria-current={tab === "audit" ? "page" : undefined} onClick={() => { exit(""); setTab("audit"); }}>Nhật ký</button></nav>
    {tab === "support" && support && <SupportPanel key={support.sessionId} view={support} tenantLabel={`${t.tenantName} (${t.tenantCode})`} close={exit} />}
    {tab === "support" && notice && <MessageBox tone="success">{notice}</MessageBox>}
    {tab === "summary" ? <section className="cp4-panel"><h2>Thông tin gian hàng</h2><dl className="cp4-grid"><div><dt>Chủ gian hàng</dt><dd>{t.ownerFullName ?? "—"}</dd><dt>Email</dt><dd>{t.ownerEmail ?? "—"}</dd></div><div><dt>Số điện thoại</dt><dd>{t.ownerPhone ?? "—"}</dd><dt>Ngày tạo</dt><dd>{formatDateTime(t.createdAt)}</dd></div><div><dt>Lý do khóa</dt><dd>{t.suspensionReason ?? "—"}</dd></div></dl></section> : <TenantHistory onRevoke={id => {
      if (id === support?.sessionId) exit("Đã đóng dữ liệu hỗ trợ.");
    }} key={`${tenantId}-${tab}`} tenantId={tenantId} tenantLabel={`${t.tenantName} (${t.tenantCode})`} kind={tab} />}</>;
}
