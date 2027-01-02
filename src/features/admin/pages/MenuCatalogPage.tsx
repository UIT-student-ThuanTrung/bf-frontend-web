import { useMemo, useState, type FormEvent } from "react";
import { LayoutGrid, List, Search, SlidersHorizontal } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CategoryFormModal, type CategoryFormValues } from "@/features/admin/components/menu/CategoryFormModal";
import { CategoryTreePanel } from "@/features/admin/components/menu/CategoryTreePanel";
import { ProductCardGrid } from "@/features/admin/components/menu/ProductCardGrid";
import { ProductCompactTable } from "@/features/admin/components/menu/ProductCompactTable";
import { MenuOptions } from "@/features/catalog/MenuOptions";
import { PhotoPicker, PhotoUpload, uploadPhoto } from "@/features/catalog/ProductPhoto";
import {
  createCategory,
  createProduct,
  deleteCategory,
  deleteProduct,
  listCategories,
  listProducts,
  updateCategory,
  updateProduct,
  updateProductStatus,
  type CategoryResponse,
  type ProductResponse,
  type ProductStatus,
  type VariantRequest,
} from "@/features/catalog/api/catalog-api";
import { ApiError } from "@/shared/api/client";
import { useSession } from "@/shared/auth/useSession";
import { formatVnd } from "@/shared/lib/format";
import { Button } from "@/shared/ui/Button";
import { CurrencyInput } from "@/shared/ui/CurrencyInput";
import { Input } from "@/shared/ui/Input";
import { MessageBox } from "@/shared/ui/MessageBox";
import { ModalShell } from "@/shared/ui/ModalShell";

const FNB_UNIT_SUGGESTIONS = [
  "Phần",
  "Tô",
  "Dĩa",
  "Ly",
  "Cốc",
  "Chai",
  "Lon",
  "Bát",
  "Suất",
  "Cái",
  "Ổ",
  "Hộp",
  "Nồi",
  "Kg",
  "Gram",
] as const;

type ViewMode = "grid" | "table";

/**
 * Quản lý Thực đơn, Cây Danh mục & Biến thể (Catalog US-05), nối dữ liệu thật từ catalog-service.
 */
export function MenuCatalogPage() {
  const queryClient = useQueryClient();

  const [keyword, setKeyword] = useState("");
  const [selectedCat, setSelectedCat] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  const [pageError, setPageError] = useState<string | null>(null);
  const [categoryModalState, setCategoryModalState] = useState<{
    open: boolean;
    category: CategoryResponse | null;
  }>({ open: false, category: null });
  const [categoryModalError, setCategoryModalError] = useState<string | null>(null);
  const [confirmDeleteCategory, setConfirmDeleteCategory] = useState<CategoryResponse | null>(null);

  const [productFieldErrors, setProductFieldErrors] = useState<{
    name?: string;
    categoryId?: string;
    price?: string;
    unit?: string;
  }>({});

  // Trạng thái modal thêm / sửa món ăn
  const [editingProduct, setEditingProduct] = useState<ProductResponse | null>(null);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [formCode, setFormCode] = useState("");
  const role = useSession()?.claims.role;
  const owner = role === "OWNER";
  const manageCatalog = owner || role === "MANAGER";
  const [options, setOptions] = useState<{ product?: ProductResponse }>();
  const [file, setFile] = useState<File>();
  const [photo, setPhoto] = useState("");
  const [formName, setFormName] = useState("");
  const [formCatId, setFormCatId] = useState("");
  const [formPrice, setFormPrice] = useState("35000");
  const [formUnit, setFormUnit] = useState("Phần");
  const [formIsTopping, setFormIsTopping] = useState(false);
  const [formVariants, setFormVariants] = useState<VariantRequest[]>([]);
  const [newVariantCode, setNewVariantCode] = useState("");
  const [newVariantName, setNewVariantName] = useState("");
  const [newVariantPrice, setNewVariantPrice] = useState("");

  const [confirmDelete, setConfirmDelete] = useState<ProductResponse | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ["catalog", "categories"],
    queryFn: () => listCategories(),
  });

  // Tải toàn bộ danh sách món của quán để cây danh mục luôn có số đếm chính xác và chuyển nhóm tức thì
  const productsQuery = useQuery({
    queryKey: ["catalog", "products"],
    queryFn: () => listProducts(),
  });

  const categories = useMemo(() => {
    const list = categoriesQuery.data ?? [];
    return [...list].sort(
      (a, b) => a.displayOrder - b.displayOrder || a.categoryName.localeCompare(b.categoryName, "vi"),
    );
  }, [categoriesQuery.data]);

  const products = useMemo(() => productsQuery.data ?? [], [productsQuery.data]);

  const activeCategory = useMemo(
    () => (selectedCat === "ALL" ? null : categories.find((c) => c.id === selectedCat) ?? null),
    [categories, selectedCat],
  );

  const saveCategoryMut = useMutation({
    mutationFn: async (values: CategoryFormValues) => {
      if (categoryModalState.category) {
        return updateCategory(categoryModalState.category.id, {
          categoryCode: categoryModalState.category.categoryCode,
          categoryName: values.categoryName,
          description: values.description || undefined,
          displayOrder: values.displayOrder,
          status: values.status,
        });
      }
      return createCategory({
        categoryName: values.categoryName,
        description: values.description || undefined,
        displayOrder: values.displayOrder,
      });
    },
    onSuccess: (saved) => {
      setCategoryModalState({ open: false, category: null });
      setCategoryModalError(null);
      setPageError(null);
      if (!categoryModalState.category && saved?.id) {
        setSelectedCat(saved.id);
      }
      void queryClient.invalidateQueries({ queryKey: ["catalog", "categories"] });
    },
    onError: (err) => {
      setCategoryModalError(err instanceof ApiError ? err.message : "Không thể lưu danh mục.");
    },
  });

  const reorderCategoryMut = useMutation({
    mutationFn: async ({ cat, direction }: { cat: CategoryResponse; direction: -1 | 1 }) => {
      const idx = categories.findIndex((c) => c.id === cat.id);
      const targetIdx = idx + direction;
      if (idx < 0 || targetIdx < 0 || targetIdx >= categories.length) return;
      const other = categories[targetIdx];
      const nextCurrentOrder = other.displayOrder === cat.displayOrder ? targetIdx + 1 : other.displayOrder;
      const nextOtherOrder = other.displayOrder === cat.displayOrder ? idx + 1 : cat.displayOrder;
      await Promise.all([
        updateCategory(cat.id, {
          categoryCode: cat.categoryCode,
          categoryName: cat.categoryName,
          description: cat.description ?? undefined,
          displayOrder: nextCurrentOrder,
          status: cat.status,
        }),
        updateCategory(other.id, {
          categoryCode: other.categoryCode,
          categoryName: other.categoryName,
          description: other.description ?? undefined,
          displayOrder: nextOtherOrder,
          status: other.status,
        }),
      ]);
    },
    onSuccess: () => {
      setPageError(null);
      void queryClient.invalidateQueries({ queryKey: ["catalog", "categories"] });
    },
    onError: (err) => {
      setPageError(err instanceof ApiError ? err.message : "Không thể sắp xếp lại thứ tự danh mục.");
    },
  });

  const deleteCategoryMut = useMutation({
    mutationFn: deleteCategory,
    onSuccess: (_, deletedId) => {
      setConfirmDeleteCategory(null);
      if (selectedCat === deletedId) setSelectedCat("ALL");
      setPageError(null);
      void queryClient.invalidateQueries({ queryKey: ["catalog", "categories"] });
    },
    onError: (err) => {
      setConfirmDeleteCategory(null);
      setPageError(err instanceof ApiError ? err.message : "Không thể xóa danh mục.");
    },
  });

  const saveProductMut = useMutation({
    mutationFn: async () => {
      const price = Math.max(0, Number(formPrice) || 0);
      const variants = formVariants.map((variant) =>
        variant.sizeCode.toUpperCase() === "DEFAULT" ? { ...variant, basePrice: price } : variant,
      );
      let imageUrl = photo || undefined;
      if (owner && file) {
        setPageError(null);
        imageUrl = await uploadPhoto(file);
        setPhoto(imageUrl);
        setFile(undefined);
      }
      if (editingProduct) {
        return updateProduct(editingProduct.id, {
          categoryId: formCatId,
          productCode: formCode.trim(),
          productName: formName.trim(),
          price,
          unit: formUnit.trim() || "Phần",
          variants: variants.length > 0 ? variants : undefined,
          isTopping: formIsTopping,
          imageUrl,
          status: editingProduct.status,
        });
      }
      return createProduct({
        imageUrl,
        categoryId: formCatId,
        productCode: formCode.trim() || undefined,
        productName: formName.trim(),
        price,
        unit: formUnit.trim() || "Phần",
        variants: variants.length > 0 ? variants : undefined,
        isTopping: formIsTopping,
        status: "ACTIVE",
      });
    },
    onSuccess: () => {
      setIsProductModalOpen(false);
      setFile(undefined);
      setPageError(null);
      void queryClient.invalidateQueries({ queryKey: ["catalog", "products"] });
    },
    onError: (err) => setPageError(err instanceof ApiError ? err.message : "Không thể lưu món ăn."),
  });

  const toggleStatusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ProductStatus }) => updateProductStatus(id, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["catalog", "products"] });
    },
    onError: (err) => setPageError(err instanceof ApiError ? err.message : "Không thể đổi trạng thái món."),
  });

  const deleteProductMut = useMutation({
    mutationFn: deleteProduct,
    onSuccess: () => {
      setConfirmDelete(null);
      setPageError(null);
      void queryClient.invalidateQueries({ queryKey: ["catalog", "products"] });
    },
    onError: (err) => {
      setConfirmDelete(null);
      setPageError(err instanceof ApiError ? err.message : "Không thể ngừng bán món.");
    },
  });

  const filteredProducts = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCat !== "ALL" && p.categoryId !== selectedCat) return false;
      if (selectedStatus !== "ALL" && p.status !== selectedStatus) return false;
      if (!q) return true;
      return (
        p.productName.toLowerCase().includes(q) ||
        p.productCode.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q)
      );
    });
  }, [products, selectedCat, selectedStatus, keyword]);

  function openCreateProduct(preferredCategoryId?: string) {
    if (categories.length === 0) {
      setPageError("Bạn cần tạo ít nhất 1 danh mục trước khi thêm món mới.");
      return;
    }
    setPageError(null);
    setProductFieldErrors({});
    setEditingProduct(null);
    setFormCode("");
    setFile(undefined);
    setPhoto("");
    setFormName("");
    setFormCatId(
      preferredCategoryId ?? (selectedCat !== "ALL" ? selectedCat : categories[0].id),
    );
    setFormPrice("35000");
    setFormUnit("Phần");
    setFormIsTopping(false);
    setFormVariants([]);
    setIsProductModalOpen(true);
  }

  function openEditProduct(p: ProductResponse) {
    setPageError(null);
    setProductFieldErrors({});
    setEditingProduct(p);
    setFormCode(p.productCode);
    setFile(undefined);
    setPhoto(p.imageUrl ?? "");
    setFormName(p.productName);
    setFormCatId(p.categoryId);
    setFormPrice(String(p.price));
    setFormUnit(p.unit);
    setFormIsTopping(p.isTopping);
    setFormVariants(
      (p.variants ?? []).map((v) => ({
        sizeCode: v.sizeCode,
        sizeName: v.sizeName,
        basePrice: v.basePrice,
        sortOrder: v.sortOrder,
      })),
    );
    setIsProductModalOpen(true);
  }

  function handleAddVariant() {
    if (!newVariantName.trim()) return;
    const sizeCode = (newVariantCode.trim() || `S${formVariants.length + 1}`).toUpperCase().slice(0, 20);
    setFormVariants((prev) => [
      ...prev,
      {
        sizeCode,
        sizeName: newVariantName.trim(),
        basePrice: Math.max(0, Number(newVariantPrice) || 0),
        sortOrder: prev.length + 1,
      },
    ]);
    setNewVariantCode("");
    setNewVariantName("");
    setNewVariantPrice("");
  }

  function handleSaveProduct(e: FormEvent) {
    e.preventDefault();
    if (saveProductMut.isPending) return;
    const errors: { name?: string; categoryId?: string; price?: string; unit?: string } = {};
    if (!formName.trim()) {
      errors.name = "Vui lòng nhập tên món ăn.";
    }
    if (!formCatId) {
      errors.categoryId = "Vui lòng chọn danh mục (tạo danh mục trước nếu chưa có).";
    }
    const parsedPrice = Number(formPrice);
    if (formPrice.trim() === "" || Number.isNaN(parsedPrice) || parsedPrice < 0) {
      errors.price = "Giá bán phải là số không âm.";
    }
    if (!formUnit.trim()) {
      errors.unit = "Vui lòng nhập hoặc chọn đơn vị tính.";
    }
    if (Object.keys(errors).length > 0) {
      setProductFieldErrors(errors);
      return;
    }
    setProductFieldErrors({});
    saveProductMut.mutate();
  }

  const productsInDeleteCategory = confirmDeleteCategory
    ? products.filter((p) => p.categoryId === confirmDeleteCategory.id).length
    : 0;

  return (
    <div className="space-y-4 pb-24">
      {!isProductModalOpen && !categoryModalState.open && pageError && (
        <MessageBox tone="error">{pageError}</MessageBox>
      )}

      {/* Bố cục Master–Detail: Cây danh mục bên trái + Thực đơn trực quan bên phải */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[296px_minmax(0,1fr)]">
        <CategoryTreePanel
          categories={categories}
          products={products}
          selectedCategoryId={selectedCat}
          selectedStatus={selectedStatus}
          isLoadingCategories={categoriesQuery.isLoading}
          canDeleteCategory={owner}
          canManageCategories={manageCatalog}
          reordering={reorderCategoryMut.isPending}
          onSelectCategory={setSelectedCat}
          onSelectStatus={setSelectedStatus}
          onCreateCategory={() => {
            setCategoryModalError(null);
            setCategoryModalState({ open: true, category: null });
          }}
          onEditCategory={(cat) => {
            setCategoryModalError(null);
            setCategoryModalState({ open: true, category: cat });
          }}
          onDeleteCategory={(cat) => setConfirmDeleteCategory(cat)}
          onMoveCategory={(cat, direction) => reorderCategoryMut.mutate({ cat, direction })}
          onQuickAddProduct={(catId) => openCreateProduct(catId)}
          onQuickEditProduct={(p) => openEditProduct(p)}
        />

        {/* Khu vực hiển thị & quản lý món bên phải */}
        <section
          aria-label="Danh sách món theo danh mục"
          className="min-w-0 space-y-4 rounded-[var(--radius-xl,16px)] border border-[var(--color-border-default,#e2e8f0)] bg-white p-5 shadow-sm"
        >
          {/* Header ngữ cảnh + nút hành động */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">
                Thực đơn /{" "}
                <span className="text-slate-700">
                  {activeCategory ? activeCategory.categoryName : "Tất cả danh mục"}
                </span>
              </p>
              <h1 className="mt-0.5 truncate text-lg font-bold text-slate-900">
                {activeCategory ? activeCategory.categoryName : "Tất cả Thực đơn & Biến thể"}
                <span className="ml-2 text-sm font-medium text-slate-500">
                  ({filteredProducts.length} món)
                </span>
              </h1>
              {activeCategory?.description && (
                <p className="mt-0.5 text-xs text-slate-500">{activeCategory.description}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {manageCatalog && (
                <Button variant="secondary" onClick={() => setOptions({})}>
                  <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                  Nhóm tùy chọn
                </Button>
              )}
              {options && <MenuOptions product={options.product} close={() => setOptions(undefined)} />}
              <Button onClick={() => openCreateProduct()}>
                {activeCategory ? `+ Thêm món vào ${activeCategory.categoryName}` : "+ Thêm món mới"}
              </Button>
            </div>
          </div>

          {/* Thanh tìm kiếm, lọc trạng thái và chuyển chế độ Thẻ / Bảng */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                placeholder="Tìm theo tên món, mã món..."
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[var(--color-bg-primary,#0070f4)]"
              />
            </div>

            <select
              aria-label="Lọc theo trạng thái"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-[var(--color-bg-primary,#0070f4)]"
            >
              <option value="ALL">Mọi trạng thái</option>
              <option value="ACTIVE">Đang bán</option>
              <option value="OUT_OF_STOCK">Hết món</option>
              <option value="INACTIVE">Ngừng kinh doanh</option>
            </select>

            <div
              role="group"
              aria-label="Chế độ hiển thị thực đơn"
              className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5"
            >
              <button
                type="button"
                aria-pressed={viewMode === "grid"}
                onClick={() => setViewMode("grid")}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === "grid"
                    ? "bg-white text-[var(--color-bg-primary,#0070f4)] shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                Thẻ ảnh
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "table"}
                onClick={() => setViewMode("table")}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === "table"
                    ? "bg-white text-[var(--color-bg-primary,#0070f4)] shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                Bảng gọn
              </button>
            </div>
          </div>

          {/* Nội dung danh sách món */}
          {productsQuery.isLoading ? (
            <p className="py-12 text-center text-sm text-slate-500">Đang tải danh sách thực đơn...</p>
          ) : filteredProducts.length === 0 ? (
            <div className="space-y-2 rounded-xl border border-dashed border-slate-200 py-12 text-center">
              <p className="text-sm font-medium text-slate-700">
                {products.length === 0
                  ? "Chưa có món ăn nào trong thực đơn của quán."
                  : "Không có món ăn nào phù hợp với bộ lọc hiện tại."}
              </p>
              <p className="text-xs text-slate-500">
                {products.length === 0
                  ? "Hãy chọn hoặc tạo danh mục ở cột bên trái rồi bấm “+ Thêm món mới”."
                  : "Thử đổi danh mục ở cây bên trái, xóa từ khóa tìm kiếm hoặc chọn Mọi trạng thái."}
              </p>
            </div>
          ) : viewMode === "grid" ? (
            <ProductCardGrid
              products={filteredProducts}
              manageOptions={manageCatalog}
              togglePending={toggleStatusMut.isPending}
              onToggleStatus={(id, status) => toggleStatusMut.mutate({ id, status })}
              onOpenOptions={(product) => setOptions({ product })}
              onEdit={openEditProduct}
              onRequestStop={setConfirmDelete}
            />
          ) : (
            <ProductCompactTable
              products={filteredProducts}
              manageOptions={manageCatalog}
              togglePending={toggleStatusMut.isPending}
              onToggleStatus={(id, status) => toggleStatusMut.mutate({ id, status })}
              onOpenOptions={(product) => setOptions({ product })}
              onEdit={openEditProduct}
              onRequestStop={setConfirmDelete}
            />
          )}
        </section>
      </div>

      {/* Modal Thêm / Sửa Danh mục */}
      {categoryModalState.open && (
        <CategoryFormModal
          category={categoryModalState.category}
          defaultOrder={categories.length + 1}
          busy={saveCategoryMut.isPending}
          error={categoryModalError}
          onClose={() => {
            setCategoryModalError(null);
            setCategoryModalState({ open: false, category: null });
          }}
          onSubmit={(values) => saveCategoryMut.mutate(values)}
        />
      )}

      {/* Modal xác nhận xóa Danh mục */}
      {confirmDeleteCategory && (
        <ModalShell
          title="Xóa danh mục thực đơn"
          size="md"
          danger
          busy={deleteCategoryMut.isPending}
          onClose={() => setConfirmDeleteCategory(null)}
        >
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Bạn có chắc muốn xóa danh mục <strong>{confirmDeleteCategory.categoryName}</strong>?
            </p>
            {productsInDeleteCategory > 0 && (
              <MessageBox tone="error">
                Danh mục này đang có {productsInDeleteCategory} món. Bạn cần chuyển các món sang danh mục khác trước khi xóa.
              </MessageBox>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirmDeleteCategory(null)}>
                Hủy
              </Button>
              <Button
                variant="danger"
                disabled={deleteCategoryMut.isPending || productsInDeleteCategory > 0}
                onClick={() => deleteCategoryMut.mutate(confirmDeleteCategory.id)}
              >
                Xác nhận xóa
              </Button>
            </div>
          </div>
        </ModalShell>
      )}

      {/* Modal Thêm / Sửa Món ăn */}
      {isProductModalOpen && (
        <ModalShell
          title={editingProduct ? `Chỉnh sửa Món ăn (${editingProduct.productCode})` : "Thêm Món ăn mới"}
          size="2xl"
          busy={saveProductMut.isPending}
          onClose={() => {
            setProductFieldErrors({});
            setIsProductModalOpen(false);
          }}
        >
          <form
            onSubmit={handleSaveProduct}
            noValidate
            className="max-h-[78dvh] space-y-4 overflow-y-auto pr-1"
          >
            <fieldset disabled={saveProductMut.isPending} className="min-w-0 space-y-4 !border-0 !p-0 !shadow-none">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  id="prod-code"
                  label="Mã món"
                  placeholder="Hệ thống tự động sinh (VD: SP-001)"
                  value={editingProduct ? formCode : ""}
                  readOnly
                  className="cursor-not-allowed bg-slate-100 text-slate-500"
                />
                <Input
                  id="prod-name"
                  label="Tên món ăn"
                  placeholder="Ví dụ: Phở bò tái nạm"
                  value={formName}
                  error={productFieldErrors.name}
                  onChange={(e) => {
                    setFormName(e.target.value);
                    if (productFieldErrors.name) setProductFieldErrors((prev) => ({ ...prev, name: undefined }));
                  }}
                  required
                />
              </div>

              {pageError && <MessageBox tone="error">{pageError}</MessageBox>}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label htmlFor="prod-cat" className="block text-sm font-medium text-slate-900">
                    Danh mục
                  </label>
                  <select
                    id="prod-cat"
                    value={formCatId}
                    onChange={(e) => {
                      setFormCatId(e.target.value);
                      if (productFieldErrors.categoryId) {
                        setProductFieldErrors((prev) => ({ ...prev, categoryId: undefined }));
                      }
                    }}
                    aria-invalid={Boolean(productFieldErrors.categoryId)}
                    className={`w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm ${
                      productFieldErrors.categoryId ? "border-red-500" : "border-slate-300"
                    }`}
                    required
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.categoryName}
                      </option>
                    ))}
                  </select>
                  {productFieldErrors.categoryId && (
                    <p role="alert" className="text-xs text-red-600">
                      {productFieldErrors.categoryId}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="prod-price" className="block text-sm font-medium text-slate-900">
                    Giá bán niêm yết (VNĐ) <span className="text-red-500">*</span>
                  </label>
                  <CurrencyInput
                    id="prod-price"
                    value={formPrice}
                    allowEmpty
                    aria-invalid={Boolean(productFieldErrors.price)}
                    onTextChange={(digits) => {
                      setFormPrice(digits);
                      if (productFieldErrors.price) setProductFieldErrors((prev) => ({ ...prev, price: undefined }));
                    }}
                    onValueChange={() => undefined}
                    className={productFieldErrors.price ? "!border-red-500" : ""}
                    required
                  />
                  {productFieldErrors.price && (
                    <p role="alert" className="text-xs text-red-600">
                      {productFieldErrors.price}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="prod-unit" className="block text-sm font-medium text-slate-900">
                    Đơn vị tính
                  </label>
                  <input
                    id="prod-unit"
                    list="fnb-unit-options"
                    placeholder="Chọn hoặc nhập ĐVT..."
                    value={formUnit}
                    onChange={(e) => {
                      setFormUnit(e.target.value);
                      if (productFieldErrors.unit) setProductFieldErrors((prev) => ({ ...prev, unit: undefined }));
                    }}
                    aria-invalid={Boolean(productFieldErrors.unit)}
                    className={`w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[var(--color-bg-primary,#0070f4)] ${
                      productFieldErrors.unit ? "border-red-500" : "border-slate-300"
                    }`}
                    required
                  />
                  {productFieldErrors.unit && (
                    <p role="alert" className="text-xs text-red-600">
                      {productFieldErrors.unit}
                    </p>
                  )}
                  <datalist id="fnb-unit-options">
                    {FNB_UNIT_SUGGESTIONS.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </div>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={formIsTopping}
                  onChange={(e) => setFormIsTopping(e.target.checked)}
                />
                Đánh dấu là Topping bán kèm
              </label>

              <details open={Boolean(file || photo || editingProduct?.imageUrl)} className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                <summary className="cursor-pointer text-sm font-semibold text-slate-900">
                  Hình ảnh món ăn (Tùy chọn)
                </summary>
                <div className="mt-3 space-y-3">
                  {owner && <PhotoUpload file={file} change={setFile} />}
                  {!file && <PhotoPicker value={photo} original={editingProduct?.imageUrl} change={setPhoto} />}
                </div>
              </details>

              {/* Biến thể kích cỡ */}
              <details open={formVariants.length > 0} className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                <summary className="cursor-pointer text-sm font-semibold text-slate-900">
                  Kích cỡ / Biến thể giá (Tùy chọn) {formVariants.length > 0 ? `· ${formVariants.length} kích cỡ` : ""}
                </summary>
                <div className="mt-3 space-y-2.5">
                  <p className="text-xs text-slate-500">
                    Chỉ cần thêm nếu món có nhiều kích cỡ với giá khác nhau (vd: Size M — 35.000đ, Size L — 45.000đ). Nếu món chỉ có 1 giá thì bỏ qua.
                  </p>
                  {formVariants.map((v, idx) => (
                    <div
                      key={`${v.sizeCode}-${idx}`}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                    >
                      <span className="font-medium text-slate-900">
                        {v.sizeName} <span className="text-xs text-slate-500">({v.sizeCode})</span>
                      </span>
                      <span className="font-semibold text-[var(--color-bg-primary,#0070f4)]">
                        {formatVnd(
                          v.sizeCode.toUpperCase() === "DEFAULT"
                            ? Math.max(0, Number(formPrice) || 0)
                            : v.basePrice,
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => setFormVariants((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-xs font-semibold text-red-600 hover:underline"
                      >
                        Xóa
                      </button>
                    </div>
                  ))}
                  <div className="grid grid-cols-1 items-end gap-2 pt-1 sm:grid-cols-12">
                    <div className="space-y-1 sm:col-span-3">
                      <label htmlFor="var-code" className="text-xs font-medium text-slate-600">
                        Mã size
                      </label>
                      <input
                        id="var-code"
                        placeholder="VD: M, L"
                        value={newVariantCode}
                        onChange={(e) => setNewVariantCode(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-4">
                      <label htmlFor="var-name" className="text-xs font-medium text-slate-600">
                        Tên kích cỡ
                      </label>
                      <input
                        id="var-name"
                        placeholder="VD: Tô lớn"
                        value={newVariantName}
                        onChange={(e) => setNewVariantName(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-3">
                      <label htmlFor="var-price" className="text-xs font-medium text-slate-600">
                        Giá bán (VNĐ)
                      </label>
                      <CurrencyInput
                        id="var-price"
                        placeholder="45.000"
                        value={newVariantPrice}
                        allowEmpty
                        onTextChange={(digits) => setNewVariantPrice(digits)}
                        onValueChange={() => undefined}
                        className="!py-2 !text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Button size="sm" variant="ghost" onClick={handleAddVariant} className="w-full py-2">
                        + Thêm
                      </Button>
                    </div>
                  </div>
                </div>
              </details>

              <div className="sticky bottom-0 z-10 -mx-1 flex justify-end gap-2 border-t border-slate-100 bg-white/95 px-1 pb-1 pt-3 backdrop-blur">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setProductFieldErrors({});
                    setIsProductModalOpen(false);
                  }}
                >
                  Hủy bỏ
                </Button>
                <Button type="submit" disabled={saveProductMut.isPending}>
                  {saveProductMut.isPending ? "Đang lưu..." : "Lưu thay đổi"}
                </Button>
              </div>
            </fieldset>
          </form>
        </ModalShell>
      )}

      {/* Modal xác nhận ngừng bán món */}
      {confirmDelete && (
        <ModalShell
          title="Ngừng kinh doanh món"
          size="md"
          danger
          busy={deleteProductMut.isPending}
          onClose={() => setConfirmDelete(null)}
        >
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Lịch sử đơn hàng sẽ được giữ lại. Ngừng bán món <strong>{confirmDelete.productName}</strong> (
              {confirmDelete.productCode})?
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirmDelete(null)}>
                Hủy
              </Button>
              <Button
                variant="danger"
                disabled={deleteProductMut.isPending}
                onClick={() => deleteProductMut.mutate(confirmDelete.id)}
              >
                Xác nhận ngừng bán
              </Button>
            </div>
          </div>
        </ModalShell>
      )}
    </div>
  );
}
