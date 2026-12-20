import { ApiError, errorMessage } from "@/shared/api/client";
import { MessageBox } from "./MessageBox";

export function ReadError({ error, retry, busy = false, message }: { error: unknown; retry: () => void; busy?: boolean; message?: string }) {
  const apiError = error instanceof ApiError ? error : undefined;
  return <MessageBox tone="error" action={{ label: "Thử tải lại", run: retry, busy }}
    details={apiError?.requestId && <details><summary>Thông tin hỗ trợ</summary>{apiError.requestId}</details>}>
    {message ?? apiError?.message ?? errorMessage(error)}
  </MessageBox>;
}
export function Pagination({ page, last, total, busy, change }: { page: number; last: boolean; total: number; busy: boolean; change: (page: number) => void }) { return <nav aria-label="Phân trang" className="cp4-actions"><button type="button" disabled={busy || page === 0} onClick={() => change(page - 1)}>Trang trước</button><span>Trang {page + 1} · Tổng {total}</span><button type="button" disabled={busy || last} onClick={() => change(page + 1)}>Trang sau</button></nav>; }
