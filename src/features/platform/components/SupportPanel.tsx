import { businessLabel } from "@/shared/lib/business-labels";
import { shortCode } from "@/shared/auth/useStaffNames";
import { useEffect, useState } from "react";
import type { SupportDetail, SupportView } from "../api/platform-api";
import { formatDateTime } from "@/shared/lib/date-time";

export function SupportPanel({ view, close, tenantLabel }: { tenantLabel?: string; view: SupportView; close: (message: string) => void }) {
  const [opened, setOpened] = useState(false);
  const [detail, setDetail] = useState<SupportDetail>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let pending = false;
    function finish(message: string) {
      controller.abort();
      close(message);
    }
    async function refresh() {
      if (signal.aborted || pending) return;
      if (!view.valid()) return finish("Phiên hỗ trợ đã hết hạn.");
      if (!opened) return;
      pending = true;
      try {
        const value = await view.read(AbortSignal.any([signal, AbortSignal.timeout(10000)]));
        if (!signal.aborted) setDetail(value);
      } catch {
        if (!signal.aborted) finish("Không thể xác minh quyền hỗ trợ. Đã đóng dữ liệu.");
      } finally { pending = false; }
    }
    const expiry = setTimeout(() => finish("Phiên hỗ trợ đã hết hạn."), Math.max(0, Date.parse(view.expiresAt) - Date.now()));
    const interval = setInterval(refresh, 15000);
    const visibility = () => {
      if (document.hidden) finish("Đã đóng thông tin hỗ trợ khi rời tab.");
      else void refresh();
    };
    document.addEventListener("visibilitychange", visibility);
    void refresh();
    return () => {
      controller.abort();
      clearTimeout(expiry);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [opened, view, close]);
  return <section className="cp4-panel" aria-label="Thông tin hỗ trợ">
    <h2>Hỗ trợ chỉ đọc · {view.ticket}</h2>
    <p>Gian hàng {tenantLabel ?? detail?.tenantName ?? shortCode(view.tenantId)} · Hết hạn {formatDateTime(view.expiresAt)}</p>
    {!opened ? <button onClick={() => setOpened(true)}>Mở thông tin hỗ trợ</button>
      : !detail ? <p role="status">Đang xác minh quyền hỗ trợ…</p>
      : <dl className="cp4-grid">
        <div><dt>Gian hàng</dt><dd>{detail.tenantName} ({detail.tenantCode}) · {businessLabel(detail.status)}</dd>
          <dt>Gói</dt><dd>{detail.subscriptionPlan} · {formatDateTime(detail.planExpiresAt)}</dd></div>
        <div><dt>Chủ gian hàng</dt><dd>{detail.ownerFullName || "Chưa có"}</dd>
          <dt>Điện thoại</dt><dd>{detail.ownerPhone || "Chưa có"}</dd>
          <dt>Email</dt><dd>{detail.ownerEmail || "Chưa có"}</dd></div>
      </dl>}
    <p>Thoát chỉ đóng dữ liệu tại đây. Để kết thúc phiên trên máy chủ, chọn thu hồi trong lịch sử.</p>
    <button onClick={() => close("Đã thoát vùng hỗ trợ.")}>Thoát hỗ trợ</button>
  </section>;
}
