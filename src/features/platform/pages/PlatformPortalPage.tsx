import { useQuery } from "@tanstack/react-query";
import { listPlatformAuditLogs } from "@/features/auth/api/auth-api";
import { useSession } from "@/shared/auth/useSession";
import { ReadError } from "@/shared/ui/ReadFeedback";

export function PlatformPortalPage() {
  const session = useSession();
  const query = useQuery({
    queryKey: ["platform", session?.claims.subject, "audit"],
    queryFn: ({ signal }) => listPlatformAuditLogs(signal),
  });

  return <section className="cp4-panel">
    <h1>Nhật ký kiểm toán nền tảng</h1>
    {query.isPending && <p role="status">Đang tải nhật ký…</p>}
    {query.isError && <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} />}
    {query.isSuccess && (query.data.content?.length ? <ul className="space-y-2">
      {query.data.content.map(log => <li key={log.id} className="rounded border p-3">
        <strong>{log.action}</strong>
        {log.actorEmail && <p>{log.actorEmail}</p>}
        {log.detail && <p>{log.detail}</p>}
        {log.createdAt && <time dateTime={log.createdAt}>{log.createdAt}</time>}
      </li>)}
    </ul> : <p>Chưa có bản ghi kiểm toán.</p>)}
  </section>;
}
