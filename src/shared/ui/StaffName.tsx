import { useSession } from "@/shared/auth/useSession";
import { shortCode, useStaffNames } from "@/shared/auth/useStaffNames";

type StaffProps = { id?: string | null; fallback?: string };

export function StaffName({ id, fallback }: StaffProps) {
  return useSession() ? <ResolvedStaff id={id} fallback={fallback} />
    : <>{fallback ?? (id ? shortCode(id) : "Chưa rõ người thực hiện")}</>;
}

function ResolvedStaff({ id, fallback }: StaffProps) {
  const { person, names } = useStaffNames();
  return <>{(id && names.get(id)) || fallback || person(id)}</>;
}
