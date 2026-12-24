import { MenuOptions } from "@/features/catalog/MenuOptions";
import { useSession } from "@/shared/auth/useSession";
import { PhotoPicker, ProductPhoto, PhotoUpload, uploadPhoto } from "@/features/catalog/ProductPhoto";
import { MessageBox } from "@/shared/ui/MessageBox";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createCategory,
  createProduct,
  deleteCategory,
  deleteProduct,
  listCategories,
  listProducts,
  updateProduct,
  updateProductStatus,
  type CategoryResponse,
  type ProductResponse,
  type ProductStatus,
  type VariantRequest,
} from "@/features/catalog/api/catalog-api";
import { ApiError } from "@/shared/api/client";
import { formatVnd } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { CurrencyInput } from "@/shared/ui/CurrencyInput";
import { Input } from "@/shared/ui/Input";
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

/**
 * Figma WEB-01 & CRUD-01 — Quản lý Thực đơn, Danh mục & Biến thể (Catalog US-05), nối dữ liệu thật từ catalog-service.
 */
export function MenuCatalogPage() {
  const queryClient = useQueryClient();

  const [keyword, setKeyword] = useState("");
  const [selectedCat, setSelectedCat] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");

  const [newCatName, setNewCatName] = useState("");
  const [catError, setCatError] = useState<string | undefined>();
  const [pageError, setPageError] = useState<string | null>(null);
  const [productFieldErrors, setProductFieldErrors] = useState<{
    name?: string;
    categoryId?: string;
    price?: string;
    unit?: string;
  }>({});

  // Product modal state
  const [editingProduct, setEditingProduct] = useState<ProductResponse | null>(null);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [formCode, setFormCode] = useState("");
  const role = useSession()?.claims.role;
  const owner = role === "OWNER";
  const manageOptions = owner || role === "MANAGER";
  const [options, setOptions] = useState<{product?: ProductResponse}>();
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

  const productsQuery = useQuery({
    queryKey: ["catalog", "products", selectedCat, selectedStatus],
    queryFn: () =>
      listProducts({
        categoryId: selectedCat === "ALL" ? undefined : selectedCat,
        status: selectedStatus === "ALL" ? undefined : (selectedStatus as ProductStatus),
      }),
  });

  const categories = categoriesQuery.data ?? [];
  const products = productsQuery.data ?? [];

  const createCategoryMut = useMutation({
    mutationFn: createCategory,
    onSuccess: () => {
      setNewCatName("");
      setPageError(null);
      void queryClient.invalidateQueries({ queryKey: ["catalog", "categories"] });
    },
    onError: (err) => setPageError(err instanceof ApiError ? err.message : "Không thể tạo danh mục."),
  });

  const deleteCategoryMut = useMutation({
    mutationFn: deleteCategory,
    onSuccess: (_, deletedId) => {
      if (selectedCat === deletedId) setSelectedCat("ALL");
      setPageError(null);
      void queryClient.invalidateQueries({ queryKey: ["catalog", "categories"] });
    },
    onError: (err) => setPageError(err instanceof ApiError ? err.message : "Không thể xóa danh mục."),
  });

  const saveProductMut = useMutation({
    mutationFn: async () => {
      const price = Math.max(0, Number(formPrice) || 0);
      const variants = formVariants.map((variant) => variant.sizeCode.toUpperCase() === "DEFAULT"
        ? { ...variant, basePrice: price }
        : variant);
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

  const filteredProducts = products.filter((p) => {
    if (!keyword.trim()) return true;
    const q = keyword.toLowerCase();
    return p.productName.toLowerCase().includes(q) || p.productCode.toLowerCase().includes(q);
  });

  function openCreateProduct() {
    if (categories.length === 0) {
      setPageError("Bạn cần tạo ít nhất 1 danh mục trước khi thêm món mới.");
      return;
    }
    setPageError(null);
    setEditingProduct(null);
    setFormCode("");
    setFile(undefined);
    setPhoto("");
    setFormName("");
    setFormCatId(selectedCat !== "ALL" ? selectedCat : categories[0].id);
    setFormPrice("35000");
    setFormUnit("Phần");
    setFormIsTopping(false);
    setFormVariants([]);
    setIsProductModalOpen(true);
  }

  function openEditProduct(p: ProductResponse) {
    setPageError(null);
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

  function handleAddCategory(e: FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) {
      setCatError("Vui lòng nhập tên danh mục mới.");
      return;
    }
    setCatError(undefined);
    createCategoryMut.mutate({
      categoryName: newCatName.trim(),
      displayOrder: categories.length + 1,
    });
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

  return (
    <div className="space-y-6">
      {!isProductModalOpen && pageError && <MessageBox tone="error">{pageError}</MessageBox>}

      {/* Category Management Strip */}
      <div className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Danh mục Thực đơn</h2>
            <p className="text-xs text-slate-500">Phân nhóm món ăn và đồ uống để hiển thị trên màn hình bán hàng POS</p>
          </div>
          <form onSubmit={handleAddCategory} noValidate className="flex flex-col items-end gap-1">
            <div className="flex items-center gap-2">
              <input
                placeholder="Tên danh mục mới..."
                value={newCatName}
                onChange={(e) => {
                  setNewCatName(e.target.value);
                  if (catError) setCatError(undefined);
                }}
                aria-invalid={Boolean(catError)}
                className={`px-3 py-1.5 text-sm border rounded-lg outline-none focus:border-[var(--color-bg-primary,#0070f4)] ${
                  catError ? "border-red-500" : "border-slate-300"
                }`}
              />
              <Button size="sm" type="submit" disabled={createCategoryMut.isPending}>
                {createCategoryMut.isPending ? "Đang tạo..." : "+ Thêm danh mục"}
              </Button>
            </div>
            {catError && (
              <p role="alert" className="text-xs text-red-600">
                {catError}
              </p>
            )}
          </form>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCat("ALL")}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              selectedCat === "ALL"
                ? "bg-[var(--color-bg-primary,#0070f4)] text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Tất cả ({products.length})
          </button>
          {categories.map((cat: CategoryResponse) => {
            const active = selectedCat === cat.id;
            return (
              <div
                key={cat.id}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold ${
                  active ? "bg-[var(--color-bg-primary,#0070f4)] text-white" : "bg-slate-100 text-slate-700"
                }`}
              >
                <button type="button" onClick={() => setSelectedCat(cat.id)}>
                  {cat.categoryName}
                </button>
                <button
                  type="button"
                  onClick={() => deleteCategoryMut.mutate(cat.id)}
                  className={`ml-1 text-[10px] hover:underline ${active ? "text-blue-100" : "text-red-500"}`}
                  title="Xóa danh mục"
                >
                  ×
                </button>
              </div>
            );
          })}
          {!categoriesQuery.isLoading && categories.length === 0 && (
            <span className="text-xs text-slate-400">Chưa có danh mục nào. Hãy thêm danh mục đầu tiên cho quán.</span>
          )}
        </div>
      </div>

      {/* Product Table */}
      <div className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">Danh sách Thực đơn &amp; Biến thể</h2>
          {manageOptions && <Button variant="secondary" onClick={() => setOptions({})}>Nhóm tùy chọn</Button>}
          {options && <MenuOptions product={options.product} close={() => setOptions(undefined)} />}
          <Button onClick={openCreateProduct}>+ Thêm món mới</Button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            placeholder="Tìm theo mã món hoặc tên món..."
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            className="flex-1 min-w-[220px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg outline-none focus:border-[var(--color-bg-primary,#0070f4)]"
          />
          <select
            aria-label="Lọc theo trạng thái"
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">Mọi trạng thái</option>
            <option value="ACTIVE">Đang bán</option>
            <option value="OUT_OF_STOCK">Hết món</option>
            <option value="INACTIVE">Ngừng kinh doanh</option>
          </select>
        </div>

        {productsQuery.isLoading ? (
          <p className="text-sm text-slate-500 py-8 text-center">Đang tải danh sách thực đơn...</p>
        ) : filteredProducts.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-slate-200 rounded-xl space-y-2">
            <p className="text-sm font-medium text-slate-700">Chưa có món ăn nào trong thực đơn của quán.</p>
            <p className="text-xs text-slate-500">Hãy tạo danh mục ở trên rồi bấm &ldquo;+ Thêm món mới&rdquo;.</p>
          </div>
        ) : (
          <div className="max-h-[62vh] overflow-auto rounded-lg border border-slate-100">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[var(--color-bg-subtle,#f1f5f9)] text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-3 rounded-l-lg">Mã / Tên món</th>
                  <th className="py-2.5 px-3">Danh mục</th>
                  <th className="py-2.5 px-3">Giá &amp; Biến thể</th>
                  <th className="py-2.5 px-3">Loại / ĐVT</th>
                  <th className="py-2.5 px-3">Trạng thái nhanh</th>
                  <th className="py-2.5 px-3 rounded-r-lg text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3">
                      <ProductPhoto url={p.imageUrl} />
                      <p className="font-semibold text-slate-900">{p.productName}</p>
                      <p className="text-xs text-slate-500">{p.productCode}</p>
                    </td>
                    <td className="py-3 px-3 text-slate-700">{p.categoryName}</td>
                    <td className="py-3 px-3">
                      <p className="font-semibold text-[var(--color-bg-primary,#0070f4)]">{formatVnd(p.price)}</p>
                      {p.variants && p.variants.length > 0 && (
                        <div className="space-y-0.5 mt-0.5">
                          {p.variants.map((v) => (
                            <p key={v.id} className="text-xs text-slate-600">
                              {v.sizeName} ({v.sizeCode}): {formatVnd(v.basePrice)}
                            </p>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        <Badge status="neutral">{p.unit}</Badge>
                        {p.isTopping && <Badge status="info">Topping</Badge>}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() =>
                          toggleStatusMut.mutate({
                            id: p.id,
                            status: p.status === "ACTIVE" ? "OUT_OF_STOCK" : "ACTIVE",
                          })
                        }
                        title="Bấm để đổi trạng thái bán của món"
                      >
                        <Badge status={p.status === "ACTIVE" ? "success" : "danger"}>
                          {p.status === "ACTIVE" ? "Đang bán" : p.status === "OUT_OF_STOCK" ? "Hết món" : "Ngừng kinh doanh"}
                        </Badge>
                      </button>
                    </td>
                    <td className="py-3 px-3 text-right space-x-2">
                      {manageOptions && <Button size="sm" variant="secondary" onClick={() => setOptions({product:p})}>Tùy chọn</Button>}
                      <Button size="sm" variant="secondary" onClick={() => openEditProduct(p)}>
                        Sửa
                      </Button>
                      {p.status === "INACTIVE" ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={toggleStatusMut.isPending}
                          onClick={() => toggleStatusMut.mutate({ id: p.id, status: "ACTIVE" })}
                          className="!border-emerald-200 !bg-emerald-50 !text-emerald-700 hover:!bg-emerald-100"
                        >
                          Mở bán lại
                        </Button>
                      ) : (
                        <Button size="sm" variant="danger" onClick={() => setConfirmDelete(p)}>
                          Ngừng bán
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Product Modal */}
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
            className="max-h-[78dvh] overflow-y-auto space-y-4 pr-1"
          >
            <fieldset disabled={saveProductMut.isPending} className="min-w-0 space-y-4 !border-0 !p-0 !shadow-none">

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                id="prod-code"
                label="Mã món"
                placeholder="Hệ thống tự động sinh (VD: SP-001)"
                value={editingProduct ? formCode : ""}
                readOnly
                className="bg-slate-100 text-slate-500 cursor-not-allowed"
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
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                  className={`w-full px-3.5 py-2.5 text-sm border rounded-lg bg-white ${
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
                  className={`w-full px-3.5 py-2.5 text-sm bg-white rounded-lg border focus:border-[var(--color-bg-primary,#0070f4)] outline-none ${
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

            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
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

            {/* Variants */}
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
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-sm"
                >
                  <span className="font-medium text-slate-900">
                    {v.sizeName} <span className="text-xs text-slate-500">({v.sizeCode})</span>
                  </span>
                  <span className="font-semibold text-[var(--color-bg-primary,#0070f4)]">
                    {formatVnd(v.sizeCode.toUpperCase() === "DEFAULT" ? Math.max(0, Number(formPrice) || 0) : v.basePrice)}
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
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end pt-1">
                <div className="sm:col-span-3 space-y-1">
                  <label htmlFor="var-code" className="text-xs font-medium text-slate-600">
                    Mã size
                  </label>
                  <input
                    id="var-code"
                    placeholder="VD: M, L"
                    value={newVariantCode}
                    onChange={(e) => setNewVariantCode(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-4 space-y-1">
                  <label htmlFor="var-name" className="text-xs font-medium text-slate-600">
                    Tên kích cỡ
                  </label>
                  <input
                    id="var-name"
                    placeholder="VD: Tô lớn"
                    value={newVariantName}
                    onChange={(e) => setNewVariantName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-3 space-y-1">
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

            <div className="sticky bottom-0 z-10 -mx-1 flex justify-end gap-2 border-t border-slate-100 bg-white/95 px-1 pt-3 pb-1 backdrop-blur">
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

      {/* Delete Confirmation Modal */}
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
              Lịch sử đơn hàng sẽ được giữ lại. Ngừng bán món <strong>{confirmDelete.productName}</strong> ({confirmDelete.productCode})?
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
