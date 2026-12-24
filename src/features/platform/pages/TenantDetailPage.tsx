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
  const active = t.status === "ACTIVE";
  return <div className="space-y-5">
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
      <Link to="/platform/tenants" className="!min-h-0 !justify-start !px-0 !py-0.5 text-xs font-semibold text-slate-500 hover:text-blue-600">
        ← Danh sách gian hàng
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="!m-0 text-2xl font-bold text-slate-900">{t.tenantName}</h1>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${active ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${active ? "bg-emerald-500" : "bg-rose-500"}`} />
              {businessLabel(t.status)}
            </span>
            <code className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">{t.tenantCode}</code>
          </div>
          <p className="m-0 text-xs text-slate-500">
            {t.tenantCode} · {businessLabel(t.status)} · {t.subscriptionPlan} · Hết hạn: {formatDateTime(t.planExpiresAt)}
          </p>
        </div>
        <TenantControls key={tenantId} tenant={t} onGrant={view => {
          setSupport(view); setNotice(""); setTab("support");
        }} />
      </div>
      <nav className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1" aria-label="Nội dung chi tiết">
        {([["summary", "Tổng quan"], ["support", "Hỗ trợ"], ["audit", "Nhật ký"]] as const).map(([id, label]) => (
          <button
            key={id}
            aria-current={tab === id ? "page" : undefined}
            className={`!min-h-[34px] !px-3.5 !py-1.5 !text-xs ${tab === id ? "primary" : "!border-transparent !bg-transparent !text-slate-600 hover:!bg-white"}`}
            onClick={() => { if (id !== "support") exit(""); setTab(id); }}
          >
            {label}
          </button>
        ))}
      </nav>
    </div>
    {tab === "support" && support && <SupportPanel key={support.sessionId} view={support} tenantLabel={`${t.tenantName} (${t.tenantCode})`} close={exit} />}
    {tab === "support" && notice && <MessageBox tone="success">{notice}</MessageBox>}
    {tab === "summary" ? (
      <section className="cp4-panel !m-0 space-y-4">
        <h2 className="!m-0 text-base font-bold text-slate-900">Thông tin gian hàng</h2>
        <dl className="cp4-grid !gap-4">
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
            <dt>Chủ gian hàng</dt><dd className="font-semibold">{t.ownerFullName ?? "—"}</dd>
            <dt>Email</dt><dd className="!mb-0">{t.ownerEmail ?? "—"}</dd>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
            <dt>Số điện thoại</dt><dd className="font-semibold">{t.ownerPhone ?? "—"}</dd>
            <dt>Ngày tạo</dt><dd className="!mb-0">{formatDateTime(t.createdAt)}</dd>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
            <dt>Gói dịch vụ</dt><dd className="font-semibold">{t.subscriptionPlan}</dd>
            <dt>Lý do khóa</dt><dd className="!mb-0">{t.suspensionReason ?? "—"}</dd>
          </div>
        </dl>
      </section>
    ) : (
      <TenantHistory onRevoke={id => {
        if (id === support?.sessionId) exit("Đã đóng dữ liệu hỗ trợ.");
      }} key={`${tenantId}-${tab}`} tenantId={tenantId} tenantLabel={`${t.tenantName} (${t.tenantCode})`} kind={tab} />
    )}
  </div>;
}
