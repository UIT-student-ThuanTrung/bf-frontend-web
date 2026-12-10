import { useState, type FormEvent } from "react";
import {
  createCategory,
  createProduct,
  deleteCategory,
  deleteProduct,
  updateProduct,
  updateProductStatus,
  type Category,
  type OptionGroup,
  type Product,
  type ProductStatus,
  type ProductVariant,
} from "@/features/catalog/api/catalog-api";
import { formatVnd } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

const DEFAULT_OPTION_GROUPS: OptionGroup[] = [
  {
    id: "og-ice",
    name: "Mức đá & Đường",
    required: false,
    multiSelect: false,
    items: [
      { id: "oi-1", name: "Ít đá / 70% đường", extraPrice: 0 },
      { id: "oi-2", name: "Không đá / 50% đường", extraPrice: 0 },
    ],
  },
  {
    id: "og-topping",
    name: "Topping thêm",
    required: false,
    multiSelect: true,
    items: [
      { id: "oi-3", name: "Trân châu đen", extraPrice: 8000 },
      { id: "oi-4", name: "Thịt bò thêm", extraPrice: 20000 },
      { id: "oi-5", name: "Kem cheese", extraPrice: 12000 },
    ],
  },
];

const INITIAL_CATEGORIES: Category[] = [
  { id: "cat-1", code: "MON-NUOC", name: "Món nước", sortOrder: 1, productCount: 2 },
  { id: "cat-2", code: "CA-PHE", name: "Cà phê", sortOrder: 2, productCount: 2 },
  { id: "cat-3", code: "TRA-TRAI-CAY", name: "Trà trái cây", sortOrder: 3, productCount: 1 },
];

const INITIAL_PRODUCTS: Product[] = [
  {
    id: "p-1",
    productCode: "SP001",
    name: "Phở bò tái nạm",
    categoryId: "cat-1",
    categoryName: "Món nước",
    vatRate: 8,
    kdsStation: "Bếp Nóng",
    status: "ACTIVE",
    variants: [
      { id: "v-1", sku: "SP001-M", name: "Tô nhỏ (Size M)", price: 45000 },
      { id: "v-2", sku: "SP001-L", name: "Tô lớn (Size L)", price: 55000 },
    ],
    optionGroups: [DEFAULT_OPTION_GROUPS[1]],
  },
  {
    id: "p-2",
    productCode: "SP002",
    name: "Bún bò Huế đặc biệt",
    categoryId: "cat-1",
    categoryName: "Món nước",
    vatRate: 8,
    kdsStation: "Bếp Nóng",
    status: "ACTIVE",
    variants: [{ id: "v-3", sku: "SP002-L", name: "Tô đặc biệt", price: 65000 }],
    optionGroups: [],
  },
  {
    id: "p-3",
    productCode: "SP003",
    name: "Cà phê sữa đá Sài Gòn",
    categoryId: "cat-2",
    categoryName: "Cà phê",
    vatRate: 8,
    kdsStation: "Quầy Bar",
    status: "ACTIVE",
    variants: [
      { id: "v-4", sku: "SP003-M", name: "Size M", price: 29000 },
      { id: "v-5", sku: "SP003-L", name: "Size L", price: 35000 },
    ],
    optionGroups: [DEFAULT_OPTION_GROUPS[0]],
  },
  {
    id: "p-4",
    productCode: "SP004",
    name: "Bạc xỉu kem muối",
    categoryId: "cat-2",
    categoryName: "Cà phê",
    vatRate: 8,
    kdsStation: "Quầy Bar",
    status: "OUT_OF_STOCK",
    variants: [{ id: "v-6", sku: "SP004-M", name: "Size M", price: 39000 }],
    optionGroups: [DEFAULT_OPTION_GROUPS[0], DEFAULT_OPTION_GROUPS[1]],
  },
  {
    id: "p-5",
    productCode: "SP005",
    name: "Trà đào cam sả",
    categoryId: "cat-3",
    categoryName: "Trà trái cây",
    vatRate: 8,
    kdsStation: "Quầy Bar",
    status: "ACTIVE",
    variants: [
      { id: "v-7", sku: "SP005-M", name: "Size M", price: 42000 },
      { id: "v-8", sku: "SP005-L", name: "Size L", price: 49000 },
    ],
    optionGroups: [DEFAULT_OPTION_GROUPS[0], DEFAULT_OPTION_GROUPS[1]],
  },
];

/**
 * Figma WEB-01 & CRUD-01 — Quản lý Thực đơn, Danh mục, Biến thể & Nhóm Tùy chọn (Catalog US-05).
 */
export function MenuCatalogPage() {
  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);

  // Filters (JPA Specification)
  const [keyword, setKeyword] = useState("");
  const [selectedCat, setSelectedCat] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");

  // Category creation
  const [newCatName, setNewCatName] = useState("");
  const [catError, setCatError] = useState<string | null>(null);

  // Product modal (Create / Edit)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [formCode, setFormCode] = useState("");
  const [formName, setFormName] = useState("");
  const [formCatId, setFormCatId] = useState(INITIAL_CATEGORIES[0].id);
  const [formVat, setFormVat] = useState<0 | 5 | 8 | 10>(8);
  const [formStation, setFormStation] = useState("Bếp Nóng");
  const [formVariants, setFormVariants] = useState<ProductVariant[]>([]);
  const [formOptionIds, setFormOptionIds] = useState<string[]>([]);
  const [newVariantName, setNewVariantName] = useState("");
  const [newVariantPrice, setNewVariantPrice] = useState("45000");

  // Delete confirmation modal (CRUD-01 right panel)
  const [confirmDelete, setConfirmDelete] = useState<Product | null>(null);

  const filteredProducts = products.filter((p) => {
    const matchKeyword =
      !keyword.trim() ||
      p.name.toLowerCase().includes(keyword.toLowerCase()) ||
      p.productCode.toLowerCase().includes(keyword.toLowerCase());
    const matchCat = selectedCat === "ALL" || p.categoryId === selectedCat;
    const matchStatus = selectedStatus === "ALL" || p.status === selectedStatus;
    return matchKeyword && matchCat && matchStatus;
  });

  function openCreateProduct() {
    setEditingProduct(null);
    setFormCode(`SP00${products.length + 1}`);
    setFormName("");
    setFormCatId(categories[0]?.id ?? "");
    setFormVat(8);
    setFormStation("Bếp Nóng");
    setFormVariants([{ id: `v-${Date.now()}`, sku: `SP00${products.length + 1}-M`, name: "Tiêu chuẩn (M)", price: 45000 }]);
    setFormOptionIds([]);
    setIsProductModalOpen(true);
  }

  function openEditProduct(p: Product) {
    setEditingProduct(p);
    setFormCode(p.productCode);
    setFormName(p.name);
    setFormCatId(p.categoryId);
    setFormVat(p.vatRate);
    setFormStation(p.kdsStation);
    setFormVariants(p.variants);
    setFormOptionIds(p.optionGroups.map((og) => og.id));
    setIsProductModalOpen(true);
  }

  function handleAddVariant() {
    if (!newVariantName.trim()) return;
    const price = Math.max(0, Number(newVariantPrice) || 0);
    setFormVariants((prev) => [
      ...prev,
      {
        id: `v-${Date.now()}`,
        sku: `${formCode}-${prev.length + 1}`,
        name: newVariantName.trim(),
        price,
      },
    ]);
    setNewVariantName("");
  }

  async function handleSaveProduct(e: FormEvent) {
    e.preventDefault();
    if (!formName.trim() || formVariants.length === 0) return;
    const cat = categories.find((c) => c.id === formCatId);
    const selectedGroups = DEFAULT_OPTION_GROUPS.filter((g) => formOptionIds.includes(g.id));

    const payload = {
      productCode: formCode.trim(),
      name: formName.trim(),
      categoryId: formCatId,
      vatRate: formVat,
      kdsStation: formStation,
      status: editingProduct?.status ?? ("ACTIVE" as ProductStatus),
      variants: formVariants,
      optionGroups: selectedGroups,
    };

    if (editingProduct) {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === editingProduct.id
            ? { ...editingProduct, ...payload, categoryName: cat?.name ?? editingProduct.categoryName }
            : p,
        ),
      );
      try {
        await updateProduct(editingProduct.id, payload);
      } catch {
        // Optimistic update kept offline
      }
    } else {
      const created: Product = {
        id: `p-${Date.now()}`,
        ...payload,
        categoryName: cat?.name ?? "Khác",
      };
      setProducts((prev) => [created, ...prev]);
      try {
        await createProduct(payload);
      } catch {
        // Optimistic create kept offline
      }
    }
    setIsProductModalOpen(false);
  }

  async function handleToggleStatus(p: Product) {
    const nextStatus: ProductStatus = p.status === "ACTIVE" ? "OUT_OF_STOCK" : "ACTIVE";
    setProducts((prev) => prev.map((item) => (item.id === p.id ? { ...item, status: nextStatus } : item)));
    try {
      await updateProductStatus(p.id, nextStatus);
    } catch {
      // Optimistic toggle
    }
  }

  async function handleConfirmDeleteProduct() {
    if (!confirmDelete) return;
    const targetId = confirmDelete.id;
    setProducts((prev) => prev.filter((p) => p.id !== targetId));
    setConfirmDelete(null);
    try {
      await deleteProduct(targetId);
    } catch {
      // Optimistic delete
    }
  }

  async function handleAddCategory(e: FormEvent) {
    e.preventDefault();
    setCatError(null);
    if (!newCatName.trim()) return;
    const code = newCatName.trim().toUpperCase().replace(/\s+/g, "-");
    const created: Category = {
      id: `cat-${Date.now()}`,
      code,
      name: newCatName.trim(),
      sortOrder: categories.length + 1,
      productCount: 0,
    };
    setCategories((prev) => [...prev, created]);
    setNewCatName("");
    try {
      await createCategory({ code: created.code, name: created.name, sortOrder: created.sortOrder });
    } catch {
      // Optimistic
    }
  }

  async function handleDeleteCategory(cat: Category) {
    setCatError(null);
    const hasProducts = products.some((p) => p.categoryId === cat.id);
    if (hasProducts) {
      setCatError(`Không thể xóa danh mục "${cat.name}" vì đang chứa món ăn (Ràng buộc xóa US-05).`);
      return;
    }
    setCategories((prev) => prev.filter((c) => c.id !== cat.id));
    if (selectedCat === cat.id) setSelectedCat("ALL");
    try {
      await deleteCategory(cat.id);
    } catch {
      // Optimistic
    }
  }

  return (
    <div className="space-y-6">
      {/* Category Management Strip */}
      <div className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Danh mục Thực đơn (Catalog Service • US-05)</h2>
            <p className="text-xs text-slate-500">Hỗ trợ lọc động JPA Specification &amp; kiểm tra ràng buộc xóa</p>
          </div>
          <form onSubmit={handleAddCategory} className="flex items-center gap-2">
            <input
              placeholder="Tên danh mục mới..."
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg outline-none focus:border-[var(--color-bg-primary,#0070f4)]"
            />
            <Button size="sm" type="submit">
              + Thêm danh mục
            </Button>
          </form>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCat("ALL")}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              selectedCat === "ALL" ? "bg-[var(--color-bg-primary,#0070f4)] text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Tất cả ({products.length})
          </button>
          {categories.map((cat) => {
            const count = products.filter((p) => p.categoryId === cat.id).length;
            const active = selectedCat === cat.id;
            return (
              <div
                key={cat.id}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold ${
                  active ? "bg-[var(--color-bg-primary,#0070f4)] text-white" : "bg-slate-100 text-slate-700"
                }`}
              >
                <button type="button" onClick={() => setSelectedCat(cat.id)}>
                  {cat.name} ({count})
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteCategory(cat)}
                  className={`ml-1 text-[10px] hover:underline ${active ? "text-blue-100" : "text-red-500"}`}
                  title="Xóa danh mục"
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
        {catError && <p className="text-xs text-red-600 bg-red-50 px-3 py-2 rounded-lg">{catError}</p>}
      </div>

      {/* Product Table (WEB-01) */}
      <div className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">
            Danh sách Thực đơn, Biến thể (Variants) &amp; Nhóm tùy chọn (US-05)
          </h2>
          <Button onClick={openCreateProduct}>+ Thêm món mới</Button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            placeholder="Tìm theo mã món (SP001) hoặc tên món..."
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
            <option value="ACTIVE">Đang bán (ACTIVE)</option>
            <option value="OUT_OF_STOCK">Hết món (OUT_OF_STOCK)</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[var(--color-bg-subtle,#f1f5f9)] text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-3 rounded-l-lg">Mã / Tên món</th>
                <th className="py-2.5 px-3">Danh mục</th>
                <th className="py-2.5 px-3">Biến thể &amp; Giá bán</th>
                <th className="py-2.5 px-3">VAT / Trạm KDS</th>
                <th className="py-2.5 px-3">Trạng thái nhanh</th>
                <th className="py-2.5 px-3 rounded-r-lg text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredProducts.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-3">
                    <p className="font-semibold text-slate-900">{p.name}</p>
                    <p className="text-xs text-slate-500">{p.productCode}</p>
                  </td>
                  <td className="py-3 px-3 text-slate-700">{p.categoryName}</td>
                  <td className="py-3 px-3">
                    <div className="space-y-0.5">
                      {p.variants.map((v) => (
                        <p key={v.id} className="text-xs text-slate-700">
                          <span className="font-medium">{v.name}:</span>{" "}
                          <span className="font-semibold text-[var(--color-bg-primary,#0070f4)]">{formatVnd(v.price)}</span>
                        </p>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-1.5">
                      <Badge status="neutral">VAT {p.vatRate}%</Badge>
                      <Badge status="info">{p.kdsStation}</Badge>
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <button type="button" onClick={() => void handleToggleStatus(p)} title="Bấm để chuyển nhanh ACTIVE / OUT_OF_STOCK">
                      <Badge status={p.status === "ACTIVE" ? "success" : "danger"}>
                        {p.status === "ACTIVE" ? "ACTIVE • Đang bán" : "OUT_OF_STOCK • Hết món"}
                      </Badge>
                    </button>
                  </td>
                  <td className="py-3 px-3 text-right space-x-2">
                    <Button size="sm" variant="secondary" onClick={() => openEditProduct(p)}>
                      Sửa
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => setConfirmDelete(p)}>
                      Xóa
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* CRUD-01 Modal: Create / Edit Product + Variants + Option Groups */}
      {isProductModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveProduct}
            className="w-full max-w-2xl bg-white rounded-[var(--radius-xl,16px)] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">
                {editingProduct ? `Chỉnh sửa Món ăn (${editingProduct.productCode})` : "Thêm Món ăn mới"}
              </h3>
              <Badge status="info">{editingProduct ? "PUT /api/v1/products/{id}" : "POST /api/v1/products"}</Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                id="prod-code"
                label="Mã món (productCode)"
                value={formCode}
                onChange={(e) => setFormCode(e.target.value)}
                required
              />
              <Input
                id="prod-name"
                label="Tên món ăn"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label htmlFor="prod-cat" className="text-xs font-semibold text-slate-700">
                  Danh mục
                </label>
                <select
                  id="prod-cat"
                  value={formCatId}
                  onChange={(e) => setFormCatId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="prod-vat" className="text-xs font-semibold text-slate-700">
                  Thuế VAT (%)
                </label>
                <select
                  id="prod-vat"
                  value={formVat}
                  onChange={(e) => setFormVat(Number(e.target.value) as 0 | 5 | 8 | 10)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value={0}>0%</option>
                  <option value={5}>5%</option>
                  <option value={8}>8%</option>
                  <option value={10}>10%</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="prod-kds" className="text-xs font-semibold text-slate-700">
                  Khu vực KDS mặc định
                </label>
                <select
                  id="prod-kds"
                  value={formStation}
                  onChange={(e) => setFormStation(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Bếp Nóng">Bếp Nóng</option>
                  <option value="Quầy Bar">Quầy Bar</option>
                  <option value="Bếp Lạnh / Salad">Bếp Lạnh / Salad</option>
                </select>
              </div>
            </div>

            {/* Product Variants (v5 schema) */}
            <div className="space-y-2">
              <p className="text-sm font-semibold text-slate-900">Danh sách Biến thể (product_variants)</p>
              {formVariants.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-sm"
                >
                  <span className="font-medium text-slate-900">
                    {v.name} <span className="text-xs text-slate-500">({v.sku})</span>
                  </span>
                  <span className="font-semibold text-[var(--color-bg-primary,#0070f4)]">{formatVnd(v.price)}</span>
                  <button
                    type="button"
                    onClick={() => setFormVariants((prev) => prev.filter((item) => item.id !== v.id))}
                    className="text-xs font-semibold text-red-600 hover:underline"
                  >
                    Xóa size
                  </button>
                </div>
              ))}

              <div className="flex flex-wrap gap-2 pt-1">
                <input
                  placeholder="Tên size (vd: Size L)"
                  value={newVariantName}
                  onChange={(e) => setNewVariantName(e.target.value)}
                  className="flex-1 min-w-[140px] px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="number"
                  placeholder="Giá bán"
                  value={newVariantPrice}
                  onChange={(e) => setNewVariantPrice(e.target.value)}
                  className="w-32 px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
                <Button size="sm" variant="ghost" onClick={handleAddVariant}>
                  + Thêm biến thể
                </Button>
              </div>
            </div>

            {/* Option Groups (option_groups / option_items) */}
            <div className="space-y-1.5">
              <p className="text-sm font-semibold text-slate-900">Gán Nhóm Tùy chọn / Topping (option_groups)</p>
              <div className="flex flex-wrap gap-3">
                {DEFAULT_OPTION_GROUPS.map((og) => {
                  const checked = formOptionIds.includes(og.id);
                  return (
                    <label
                      key={og.id}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setFormOptionIds((prev) =>
                            e.target.checked ? [...prev, og.id] : prev.filter((id) => id !== og.id),
                          )
                        }
                      />
                      {og.name} ({og.items.length} lựa chọn)
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <Button variant="secondary" onClick={() => setIsProductModalOpen(false)}>
                Hủy bỏ
              </Button>
              <Button type="submit">Lưu thay đổi</Button>
            </div>
          </form>
        </div>
      )}

      {/* CRUD-01 Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border-2 border-[var(--color-status-danger,#ef4444)] rounded-[var(--radius-xl,16px)] p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-semibold text-slate-900">Xác nhận Xóa Món ăn</h3>
            <p className="text-sm text-slate-600">
              Bạn chắc chắn muốn xóa món <strong>{confirmDelete.name}</strong> ({confirmDelete.productCode})? Hệ thống sẽ
              kiểm tra ràng buộc đơn hàng đang mở trước khi thực thi <code>DELETE /api/v1/products/&#123;id&#125;</code>.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirmDelete(null)}>
                Hủy
              </Button>
              <Button variant="danger" onClick={() => void handleConfirmDeleteProduct()}>
                Xác nhận xóa
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
