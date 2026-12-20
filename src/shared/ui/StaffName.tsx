import { useSession } from "@/shared/auth/useSession";
import { shortCode } from "@/shared/auth/useStaffNames";
import { useStaffNames } from "@/shared/auth/useStaffNames";

export function StaffName({ id }: { id?: string | null }) {
  return useSession() ? <ResolvedStaff id={id} /> : <>{id ? shortCode(id) : "Chưa rõ người thực hiện"}</>;
}

function ResolvedStaff({ id }: { id?: string | null }) {
  const { person } = useStaffNames();
  return <>{person(id)}</>;
}
