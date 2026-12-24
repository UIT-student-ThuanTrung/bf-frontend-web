import { ChevronLeft, ChevronRight } from "lucide-react";
import { ApiError, errorMessage } from "@/shared/api/client";
import { MessageBox } from "./MessageBox";

export function ReadError({ error, retry, busy = false, message }: { error: unknown; retry: () => void; busy?: boolean; message?: string }) {
  const apiError = error instanceof ApiError ? error : undefined;
  return <MessageBox tone="error" action={{ label: "Thử tải lại", run: retry, busy }}
    details={apiError?.requestId && <details><summary>Thông tin hỗ trợ</summary>{apiError.requestId}</details>}>
    {message ?? apiError?.message ?? errorMessage(error)}
  </MessageBox>;
}

function pageWindow(current: number, totalPages: number): (number | "ellipsis")[] {
  if (totalPages <= 5) return Array.from({ length: totalPages }, (_, i) => i);
  const pages: (number | "ellipsis")[] = [0];
  const start = Math.max(1, current - 1);
  const end = Math.min(totalPages - 2, current + 1);
  if (start > 1) pages.push("ellipsis");
  for (let i = start; i <= end; i++) pages.push(i);
  if (end < totalPages - 2) pages.push("ellipsis");
  pages.push(totalPages - 1);
  return pages;
}

export function Pagination({
  page,
  last,
  total,
  totalPages,
  busy,
  change,
  label = "Phân trang",
  summary,
}: {
  page: number;
  last: boolean;
  total?: number;
  totalPages?: number;
  busy: boolean;
  change: (page: number) => void;
  label?: string;
  summary?: string;
}) {
  const count = totalPages ?? (last ? page + 1 : Math.max(page + 2, 1));
  const items = pageWindow(page, Math.max(1, count));

  return (
    <nav aria-label={label} className="bf-pagination">
      <span className="bf-pagination-summary">
        {summary ?? (total != null ? `Trang ${page + 1} · Tổng ${total}` : `Trang ${page + 1}`)}
      </span>
      <div className="bf-pagination-controls">
        <button
          type="button"
          className="bf-page-btn bf-page-nav"
          disabled={busy || page === 0}
          onClick={() => change(page - 1)}
          aria-label="Trang trước"
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          <span className="bf-page-nav-label">Trang trước</span>
        </button>
        {totalPages != null && totalPages > 1 && items.map((item, idx) =>
          item === "ellipsis" ? (
            <span key={`e-${idx}`} className="bf-page-ellipsis" aria-hidden="true">…</span>
          ) : (
            <button
              key={item}
              type="button"
              className={`bf-page-btn${item === page ? " is-active" : ""}`}
              aria-current={item === page ? "page" : undefined}
              disabled={busy || item === page}
              onClick={() => change(item)}
            >
              {item + 1}
            </button>
          ),
        )}
        <button
          type="button"
          className="bf-page-btn bf-page-nav"
          disabled={busy || last}
          onClick={() => change(page + 1)}
          aria-label="Trang sau"
        >
          <span className="bf-page-nav-label">Trang sau</span>
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
