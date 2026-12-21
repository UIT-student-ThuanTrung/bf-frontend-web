import { useQuery } from "@tanstack/react-query";
import { branchShifts } from "@/features/pos/api/shift";
import { shortCode, useStaffNames } from "@/shared/auth/useStaffNames";
import { useInventoryScope } from "../api/use-inventory";
import { formatTime } from "../api/cashbook";
import { useInventoryContext } from "../components/InventoryContext";

export function useShiftLabel(enabled: boolean) {
  const { key, branchId, session } = useInventoryScope();
  const { branch } = useInventoryContext();
  const { names } = useStaffNames();
  const shifts = useQuery({
    queryKey: [...key, "cashbook", "shift-labels"],
    enabled: enabled && !!branchId && branch?.branchId === branchId &&
      (session?.claims.role === "MANAGER" || session?.claims.role === "OWNER"),
    queryFn: ({ signal }) => branchShifts(signal), retry: false, gcTime: 0, staleTime: 30000,
  });
  return (id: string, drawer?: string) => {
    const shift = shifts.data?.find(row => row.shiftId === id);
    if (!shift || !branch) return [drawer, "Ca " + shortCode(id)].filter(Boolean).join(" · ");
    const name = names.get(shift.openedBy);
    return [drawer || shift.label, "Mở " + formatTime(shift.openedAt, branch.timezone),
      name && "Người mở " + name, "Ca " + shortCode(id)].filter(Boolean).join(" · ");
  };
}
