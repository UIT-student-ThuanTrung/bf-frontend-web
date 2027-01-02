import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  Layers,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type { CategoryResponse, ProductResponse, ProductStatus } from "@/features/catalog/api/catalog-api";
import { formatVnd } from "@/shared/lib/format";
import { Button } from "@/shared/ui/Button";

interface CategoryTreePanelProps {
  categories: CategoryResponse[];
  products: ProductResponse[];
  selectedCategoryId: string;
  selectedStatus: string;
  isLoadingCategories: boolean;
  canDeleteCategory: boolean;
  canManageCategories: boolean;
  reordering: boolean;
  onSelectCategory: (categoryId: string) => void;
  onSelectStatus: (status: string) => void;
  onCreateCategory: () => void;
  onEditCategory: (category: CategoryResponse) => void;
  onDeleteCategory: (category: CategoryResponse) => void;
  onMoveCategory: (category: CategoryResponse, direction: -1 | 1) => void;
  onQuickAddProduct: (categoryId: string) => void;
  onQuickEditProduct: (product: ProductResponse) => void;
}

const STATUS_DOT: Record<ProductStatus, string> = {
  ACTIVE: "bg-emerald-500",
  OUT_OF_STOCK: "bg-amber-500",
  INACTIVE: "bg-slate-400",
};

export function CategoryTreePanel({
  categories,
  products,
  selectedCategoryId,
  selectedStatus,
  isLoadingCategories,
  canDeleteCategory,
  canManageCategories,
  reordering,
  onSelectCategory,
  onSelectStatus,
  onCreateCategory,
  onEditCategory,
  onDeleteCategory,
  onMoveCategory,
  onQuickAddProduct,
  onQuickEditProduct,
}: CategoryTreePanelProps) {
  const [treeSearch, setTreeSearch] = useState("");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // Gom nhóm sản phẩm theo categoryId để đếm nhanh và hiển thị nhánh con trong cây
  const productsByCategory = useMemo(() => {
    const map = new Map<string, ProductResponse[]>();
    for (const product of products) {
      const list = map.get(product.categoryId) ?? [];
      list.push(product);
      map.set(product.categoryId, list);
    }
    return map;
  }, [products]);

  const statusCounts = useMemo(() => {
    let active = 0;
    let outOfStock = 0;
    let inactive = 0;
    for (const product of products) {
      if (product.status === "ACTIVE") active += 1;
      else if (product.status === "OUT_OF_STOCK") outOfStock += 1;
      else inactive += 1;
    }
    return { active, outOfStock, inactive };
  }, [products]);

  const visibleCategories = useMemo(() => {
    const q = treeSearch.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((cat) => {
      if (cat.categoryName.toLowerCase().includes(q)) return true;
      const children = productsByCategory.get(cat.id) ?? [];
      return children.some(
        (p) => p.productName.toLowerCase().includes(q) || p.productCode.toLowerCase().includes(q),
      );
    });
  }, [categories, productsByCategory, treeSearch]);

  function toggleExpand(categoryId: string) {
    setExpandedIds((prev) => ({ ...prev, [categoryId]: !prev[categoryId] }));
  }

  return (
    <aside
      aria-label="Cây danh mục thực đơn"
      className="flex flex-col rounded-[var(--radius-xl,16px)] border border-[var(--color-border-default,#e2e8f0)] bg-white shadow-sm lg:sticky lg:top-4 lg:max-h-[calc(100dvh-6rem)]"
    >
      {/* Tiêu đề & nút thêm nhanh danh mục */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3.5">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900">Cây danh mục</h2>
          <p className="text-[11px] text-slate-500">
            {categories.length} danh mục · {products.length} món
          </p>
        </div>
        {canManageCategories && (
          <Button size="sm" onClick={onCreateCategory} className="shrink-0">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Danh mục
          </Button>
        )}
      </div>

      {/* Ô lọc nhanh danh mục trong cây */}
      {categories.length > 5 && (
        <div className="border-b border-slate-100 px-3 py-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={treeSearch}
              onChange={(e) => setTreeSearch(e.target.value)}
              placeholder="Lọc nhanh danh mục..."
              aria-label="Lọc nhanh danh mục"
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-1.5 pl-8 pr-2.5 text-xs text-slate-800 outline-none transition focus:border-[var(--color-bg-primary,#0070f4)] focus:bg-white"
            />
          </div>
        </div>
      )}

      {/* Nội dung cây cuộn độc lập */}
      <nav
        aria-label="Danh sách danh mục thực đơn"
        className="flex-1 space-y-1 overflow-y-auto overscroll-contain p-2.5 [scrollbar-gutter:stable]"
      >
        {/* Node gốc: Tất cả thực đơn */}
        <button
          type="button"
          onClick={() => onSelectCategory("ALL")}
          aria-current={selectedCategoryId === "ALL" ? "true" : undefined}
          className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm font-semibold transition-colors ${
            selectedCategoryId === "ALL"
              ? "bg-blue-50 text-[var(--color-bg-primary,#0070f4)] ring-1 ring-blue-200/80"
              : "text-slate-800 hover:bg-slate-50"
          }`}
        >
          <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">Tất cả thực đơn</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              selectedCategoryId === "ALL"
                ? "bg-[var(--color-bg-primary,#0070f4)] text-white"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            {products.length}
          </span>
        </button>

        {/* Các node danh mục */}
        <div className="space-y-0.5 pt-1">
          {isLoadingCategories ? (
            <p className="px-3 py-4 text-xs text-slate-400">Đang tải danh mục...</p>
          ) : visibleCategories.length === 0 ? (
            <p className="px-3 py-4 text-xs text-slate-400">
              {categories.length === 0
                ? "Chưa có danh mục nào. Hãy bấm + Danh mục."
                : "Không tìm thấy danh mục phù hợp."}
            </p>
          ) : (
            visibleCategories.map((cat, index) => {
              const children = productsByCategory.get(cat.id) ?? [];
              const isSelected = selectedCategoryId === cat.id;
              const isExpanded = Boolean(expandedIds[cat.id]);
              const isFirst = index === 0;
              const isLast = index === visibleCategories.length - 1;

              return (
                <div key={cat.id} className="space-y-0.5">
                  <div
                    className={`group flex items-center gap-1 rounded-xl px-1.5 py-1.5 transition-colors ${
                      isSelected
                        ? "bg-blue-50 text-[var(--color-bg-primary,#0070f4)] ring-1 ring-blue-200/80"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {/* Nút mở rộng / thu gọn nhánh con */}
                    <button
                      type="button"
                      onClick={() => toggleExpand(cat.id)}
                      aria-expanded={isExpanded}
                      aria-label={`${isExpanded ? "Thu gọn" : "Mở rộng"} danh mục ${cat.categoryName}`}
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-white/80 hover:text-slate-700"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>

                    {/* Chọn danh mục */}
                    <button
                      type="button"
                      onClick={() => onSelectCategory(cat.id)}
                      aria-current={isSelected ? "true" : undefined}
                      className="flex min-w-0 flex-1 items-center gap-2 py-0.5 text-left"
                    >
                      {isSelected || isExpanded ? (
                        <FolderOpen className="h-4 w-4 shrink-0 text-[var(--color-bg-primary,#0070f4)]" aria-hidden="true" />
                      ) : (
                        <Folder className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                      )}
                      <span
                        className={`min-w-0 flex-1 truncate text-sm ${
                          isSelected ? "font-semibold" : "font-medium"
                        } ${cat.status === "INACTIVE" ? "line-through opacity-60" : ""}`}
                        title={cat.categoryName}
                      >
                        {cat.categoryName}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                          isSelected
                            ? "bg-[var(--color-bg-primary,#0070f4)] text-white"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {children.length}
                      </span>
                    </button>
                  </div>

                  {/* Thanh thao tác nhanh cho danh mục đang chọn */}
                  {isSelected && canManageCategories && (
                    <div className="ml-7 flex flex-wrap items-center gap-1 pb-1 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onQuickAddProduct(cat.id)}
                        className="inline-flex items-center gap-1 rounded-md bg-blue-50/80 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
                        title="Thêm món mới vào danh mục này"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        Thêm món
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditCategory(cat)}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-200"
                        title="Đổi tên hoặc mô tả danh mục"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        Sửa
                      </button>
                      {!treeSearch && (
                        <>
                          <button
                            type="button"
                            disabled={isFirst || reordering}
                            onClick={() => onMoveCategory(cat, -1)}
                            aria-label={`Đưa danh mục ${cat.categoryName} lên trên`}
                            title="Lên trên"
                            className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-slate-600 hover:bg-slate-200 disabled:opacity-40"
                          >
                            <ArrowUp className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={isLast || reordering}
                            onClick={() => onMoveCategory(cat, 1)}
                            aria-label={`Đưa danh mục ${cat.categoryName} xuống dưới`}
                            title="Xuống dưới"
                            className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-slate-600 hover:bg-slate-200 disabled:opacity-40"
                          >
                            <ArrowDown className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </>
                      )}
                      {canDeleteCategory && (
                        <button
                          type="button"
                          onClick={() => onDeleteCategory(cat)}
                          aria-label={`Xóa danh mục ${cat.categoryName}`}
                          title="Xóa danh mục"
                          className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-rose-50 text-rose-600 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  )}

                  {/* Nhánh con: danh sách món rút gọn trong danh mục khi mở rộng */}
                  {isExpanded && (
                    <ul className="ml-5 space-y-0.5 border-l border-slate-200 pl-2.5 py-0.5">
                      {children.length === 0 ? (
                        <li className="py-1 text-[11px] italic text-slate-400">Chưa có món trong danh mục</li>
                      ) : (
                        children.map((product) => (
                          <li key={product.id}>
                            <button
                              type="button"
                              onClick={() => onQuickEditProduct(product)}
                              className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-xs text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                              title={`Bấm để sửa nhanh: ${product.productName} (${formatVnd(product.price)})`}
                            >
                              <span
                                className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOT[product.status]}`}
                                aria-hidden="true"
                              />
                              <span className="min-w-0 flex-1 truncate">{product.productName}</span>
                              <span className="shrink-0 text-[11px] text-slate-400">
                                {formatVnd(product.price)}
                              </span>
                            </button>
                          </li>
                        ))
                      )}
                    </ul>
                  )}
                </div>
              );
            })
          )}
        </div>
      </nav>

      {/* Lọc nhanh theo trạng thái ở chân cây */}
      <div className="border-t border-slate-100 bg-slate-50/60 p-3 rounded-b-[var(--radius-xl,16px)]">
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Trạng thái bán
        </p>
        <div className="grid grid-cols-2 gap-1.5 text-xs">
          {[
            { value: "ALL", label: "Tất cả", count: products.length },
            { value: "ACTIVE", label: "Đang bán", count: statusCounts.active },
            { value: "OUT_OF_STOCK", label: "Hết món", count: statusCounts.outOfStock },
            { value: "INACTIVE", label: "Ngừng bán", count: statusCounts.inactive },
          ].map((item) => {
            const active = selectedStatus === item.value;
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => onSelectStatus(item.value)}
                className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
                  active
                    ? "bg-white text-[var(--color-bg-primary,#0070f4)] shadow-sm ring-1 ring-blue-200"
                    : "text-slate-600 hover:bg-white/80"
                }`}
              >
                <span className="truncate">{item.label}</span>
                <span className="ml-1 text-[11px] text-slate-400">{item.count}</span>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
