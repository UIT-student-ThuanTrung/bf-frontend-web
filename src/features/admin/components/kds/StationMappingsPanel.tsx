import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FolderTree, Plus, Search, Trash2, UtensilsCrossed } from "lucide-react";
import { listCategories, listProducts } from "@/features/catalog/api/catalog-api";
import {
  assignPrepAreaMappings,
  deletePrepAreaMapping,
  listPrepAreaMappings,
  type PrepAreaResponse,
  type PrepTargetType,
} from "@/features/kds/api/kds-api";
import { ApiError } from "@/shared/api/client";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { RequiredMark } from "@/shared/ui/RequiredMark";
import { ReadError } from "@/shared/ui/ReadFeedback";

export interface StationMappingsPanelProps {
  station: PrepAreaResponse;
  branchId?: string;
  onError: (msg: string | null) => void;
  onNotice: (msg: string) => void;
}

export function StationMappingsPanel({ station, branchId, onError, onNotice }: StationMappingsPanelProps) {
  const queryClient = useQueryClient();
  const [targetType, setTargetType] = useState<PrepTargetType>("CATEGORY");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [priority, setPriority] = useState("10");

  const mappingsQuery = useQuery({
    queryKey: ["kitchen", "prep-areas", station.id, "mappings", branchId],
    queryFn: () => listPrepAreaMappings(station.id, branchId),
  });

  const categoriesQuery = useQuery({
    queryKey: ["catalog", "categories"],
    queryFn: () => listCategories(),
  });

  const productsQuery = useQuery({
    queryKey: ["catalog", "products", branchId],
    queryFn: () => listProducts({ branchId }),
  });

  const mappings = useMemo(() => mappingsQuery.data ?? [], [mappingsQuery.data]);
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
  const products = useMemo(() => productsQuery.data ?? [], [productsQuery.data]);

  const categoryNameMap = useMemo(() => new Map(categories.map((c) => [c.id, c.categoryName])), [categories]);
  const productNameMap = useMemo(
    () => new Map(products.map((p) => [p.id, `${p.productName}${p.categoryName ? ` (${p.categoryName})` : ""}`])),
    [products],
  );

  const mappedKeys = useMemo(
    () => new Set(mappings.map((m) => `${m.targetType}:${m.targetId}`)),
    [mappings],
  );

  const candidateOptions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (targetType === "CATEGORY") {
      return categories
        .filter((c) => !mappedKeys.has(`CATEGORY:${c.id}`))
        .filter((c) => !q || c.categoryName.toLowerCase().includes(q) || c.categoryCode.toLowerCase().includes(q))
        .map((c) => ({ id: c.id, label: c.categoryName, sub: c.categoryCode }));
    }
    return products
      .filter((p) => !mappedKeys.has(`PRODUCT:${p.id}`))
      .filter(
        (p) =>
          !q ||
          p.productName.toLowerCase().includes(q) ||
          p.productCode.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q),
      )
      .map((p) => ({ id: p.id, label: p.productName, sub: `${p.productCode} • ${p.categoryName}` }));
  }, [targetType, categories, products, mappedKeys, searchTerm]);

  const assignMut = useMutation({
    mutationFn: () =>
      assignPrepAreaMappings(
        station.id,
        {
          targetType,
          targetIds: selectedIds,
          priority: Math.max(0, Number(priority) || 0),
        },
        branchId,
      ),
    onSuccess: () => {
      const count = selectedIds.length;
      setSelectedIds([]);
      onError(null);
      onNotice(`Đã gán ${count} ${targetType === "CATEGORY" ? "nhóm món" : "món lẻ"} vào trạm ${station.areaName}.`);
      void queryClient.invalidateQueries({ queryKey: ["kitchen", "prep-areas"] });
    },
    onError: (err) => onError(err instanceof ApiError ? err.message : "Không thể gán món vào trạm."),
  });

  const deleteMut = useMutation({
    mutationFn: (mappingId: string) => deletePrepAreaMapping(station.id, mappingId, branchId),
    onSuccess: () => {
      onError(null);
      onNotice("Đã gỡ phân công món khỏi trạm.");
      void queryClient.invalidateQueries({ queryKey: ["kitchen", "prep-areas"] });
    },
    onError: (err) => onError(err instanceof ApiError ? err.message : "Không thể gỡ ánh xạ."),
  });

  function toggleSelection(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  return (
    <div className="space-y-5">
      {/* Existing mappings */}
      <section aria-labelledby="station-current-mappings" className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 id="station-current-mappings" className="text-sm font-semibold text-slate-900">
            Đã gán vào trạm ({mappings.length})
          </h3>
        </div>

        {mappingsQuery.isLoading ? (
          <p className="text-xs text-slate-500 py-4 text-center">Đang tải danh sách ánh xạ...</p>
        ) : mappingsQuery.isError ? (
          <ReadError error={mappingsQuery.error} busy={mappingsQuery.isFetching} retry={() => void mappingsQuery.refetch()} />
        ) : mappings.length === 0 ? (
          <div className="border border-dashed border-slate-200 rounded-xl p-5 text-center text-xs text-slate-500">
            Chưa có nhóm món hoặc món ăn nào được gán riêng vào trạm này.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-60 overflow-y-auto bg-white">
            {mappings.map((m) => {
              const displayName =
                m.targetType === "CATEGORY"
                  ? (categoryNameMap.get(m.targetId) ?? m.targetId)
                  : (productNameMap.get(m.targetId) ?? m.targetId);

              return (
                <div key={m.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Badge status={m.targetType === "CATEGORY" ? "info" : "neutral"}>
                      {m.targetType === "CATEGORY" ? "Nhóm món" : "Món lẻ"}
                    </Badge>
                    <span className="font-medium text-slate-900 truncate">{displayName}</span>
                    {typeof m.priority === "number" && (
                      <span className="text-[11px] text-slate-400 shrink-0">Ưu tiên: {m.priority}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={deleteMut.isPending}
                    onClick={() => deleteMut.mutate(m.id)}
                    title="Gỡ ánh xạ"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Add new mappings */}
      <section aria-labelledby="station-add-mappings" className="border border-blue-100 rounded-xl p-4 bg-blue-50/40 space-y-3">
        <h3 id="station-add-mappings" className="text-sm font-semibold text-slate-900">Gán thêm món hoặc nhóm món</h3>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => {
                setTargetType("CATEGORY");
                setSelectedIds([]);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                targetType === "CATEGORY" ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FolderTree className="w-3.5 h-3.5" /> Gán theo Nhóm món
            </button>
            <button
              type="button"
              onClick={() => {
                setTargetType("PRODUCT");
                setSelectedIds([]);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                targetType === "PRODUCT" ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <UtensilsCrossed className="w-3.5 h-3.5" /> Gán theo Món lẻ
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="mapping-priority" className="text-slate-600 font-medium">
              Độ ưu tiên:
            </label>
            <input
              id="mapping-priority"
              type="number"
              min={0}
              max={100}
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-900"
            />
          </div>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={targetType === "CATEGORY" ? "Tìm nhóm món để gán..." : "Tìm tên hoặc mã món lẻ..."}
            className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />
        </div>

        <p id="station-mapping-choices" className="text-xs font-medium text-slate-700">Chọn ít nhất một {targetType === "CATEGORY" ? "nhóm món" : "món lẻ"}<RequiredMark /></p>
        <div role="group" aria-labelledby="station-mapping-choices" className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
          {categoriesQuery.isLoading || productsQuery.isLoading ? (
            <p className="text-xs text-slate-500 py-4 text-center">Đang tải danh mục thực đơn...</p>
          ) : (targetType === "CATEGORY" ? categoriesQuery.isError : productsQuery.isError) ? (
            <div className="p-3 text-sm">
              {targetType === "CATEGORY"
                ? <ReadError error={categoriesQuery.error} busy={categoriesQuery.isFetching} retry={() => void categoriesQuery.refetch()} />
                : <ReadError error={productsQuery.error} busy={productsQuery.isFetching} retry={() => void productsQuery.refetch()} />}
            </div>
          ) : candidateOptions.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              Không còn {targetType === "CATEGORY" ? "nhóm món" : "món lẻ"} nào chưa được gán.
            </p>
          ) : (
            candidateOptions.map((opt) => {
              const checked = selectedIds.includes(opt.id);
              return (
                <label
                  key={opt.id}
                  className={`flex items-center gap-2.5 px-3 py-2 text-xs cursor-pointer transition-colors ${
                    checked ? "bg-blue-50/70" : "hover:bg-slate-50"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSelection(opt.id)}
                    className="rounded border-slate-300"
                  />
                  <span className="font-medium text-slate-900 flex-1 truncate">{opt.label}</span>
                  <span className="text-[11px] text-slate-400 shrink-0">{opt.sub}</span>
                </label>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="text-xs text-slate-500">Đã chọn: {selectedIds.length} mục</span>
          <Button size="sm" disabled={selectedIds.length === 0 || assignMut.isPending || mappingsQuery.isError || (targetType === "CATEGORY" ? categoriesQuery.isError : productsQuery.isError)} onClick={() => assignMut.mutate()}>
            <Plus className="w-3.5 h-3.5" /> {assignMut.isPending ? "Đang gán..." : "Gán vào trạm"}
          </Button>
        </div>
      </section>
    </div>
  );
}
