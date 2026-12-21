import { useQuery } from "@tanstack/react-query";
import { listCategories, listProducts } from "@/features/catalog/api/catalog-api";
import { branchShifts } from "@/features/pos/api/shift";
import { getSessionEpoch } from "@/shared/auth/session";
import { useSession } from "@/shared/auth/useSession";
import { useStaffNames } from "@/shared/auth/useStaffNames";
import { caption, type Row } from "./sales";

export type Dimension = Row["dimension"];
export type View = Dimension | "overview" | "all";
export const dateLabel = (day: string) => day.split("-").reverse().join("/");
const time = (stamp: string) => new Date(Date.parse(stamp) + 7 * 3600000).toISOString();
const clean = (value: string) => value.replace(/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/gi, "").trim();

export function shiftLabel(label: string, start: string, end?: string) {
  const from = time(start), to = end && time(end);
  const day = (s: string) => dateLabel(s.slice(0, 10));
  const until = to ? (day(to) === day(from) ? "" : day(to) + " ") + to.slice(11, 16) : "chưa kiểm đếm";
  return [clean(label) || "Quầy", day(from), from.slice(11, 16) + " – " + until].join(" · ");
}

export type Directory = Record<"people" | "shifts" | "groups" | "products", Map<string, string>>;
export function describe(row: Row, directory: Directory) {
  const { dimension, label, detail } = row;
  switch (dimension) {
    case "DAY": return dateLabel(label);
    case "HOUR": return label + ":00 – " + label + ":59";
    case "SHIFT": case "REFUND": case "FEE":
      return directory.shifts.get(label) || "Ca chưa có thông tin";
    case "STAFF": case "DISCOUNT": case "CANCEL": {
      const person = clean(directory.people.get(label) ?? "") || "Chưa rõ nhân viên";
      const reason = clean(caption({ ...row, label: "", detail }));
      return reason ? person + " · " + reason : person;
    }
    case "ITEM": return clean(detail) || directory.products.get(label) || "Chưa rõ tên món";
    case "CATEGORY": return directory.groups.get(label) || "Chưa rõ nhóm món";
    default: return clean(caption(row)) || "Chưa phân loại";
  }
}

export function useSalesLabels(branch: string, rows: Row[]) {
  const tenant = useSession()?.claims.tenantId;
  const { names: people, loading } = useStaffNames();
  const lookup = useQuery({
    queryKey: ["sales-labels", getSessionEpoch(), tenant, branch, rows.some(r => r.dimension === "ITEM" && !r.detail)],
    gcTime: 0, retry: false, staleTime: 60000,
    queryFn: async ({ signal }) => {
      const [shifts, groups, products] = await Promise.allSettled([
        branchShifts(signal), listCategories(),
        rows.some(r => r.dimension === "ITEM" && !r.detail) ? listProducts() : Promise.resolve([]),
      ]);
      return {
        shifts: new Map(shifts.status === "fulfilled" ? shifts.value.map(s =>
          [s.shiftId, shiftLabel(s.label, s.openedAt, s.statement?.countedAt)] as const) : []),
        groups: new Map(groups.status === "fulfilled" ? groups.value.filter(c => c.tenantId === tenant)
          .map(c => [c.id, clean(c.categoryName)] as const) : []),
        products: new Map(products.status === "fulfilled" ? products.value.filter(p => p.tenantId === tenant)
          .map(p => [p.id, clean(p.productName)] as const) : []),
      };
    },
  });
  const directory: Directory = { people, shifts: lookup.data?.shifts ?? new Map(),
    groups: lookup.data?.groups ?? new Map(), products: lookup.data?.products ?? new Map() };
  return { label: (row: Row) => describe(row, directory), pending: loading || lookup.isLoading };
}
