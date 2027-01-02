import { ImageOff } from "lucide-react";
import { ProductPhoto } from "@/features/catalog/ProductPhoto";
import type { ProductResponse, ProductStatus } from "@/features/catalog/api/catalog-api";
import { formatVnd } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";

interface ProductCompactTableProps {
  products: ProductResponse[];
  manageOptions: boolean;
  togglePending: boolean;
  onToggleStatus: (id: string, status: ProductStatus) => void;
  onOpenOptions: (product: ProductResponse) => void;
  onEdit: (product: ProductResponse) => void;
  onRequestStop: (product: ProductResponse) => void;
}

export function ProductCompactTable({
  products,
  manageOptions,
  togglePending,
  onToggleStatus,
  onOpenOptions,
  onEdit,
  onRequestStop,
}: ProductCompactTableProps) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200/80">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="bg-[var(--color-bg-subtle,#f1f5f9)] text-xs font-semibold text-slate-600">
            <th className="px-3 py-2.5">Món ăn / Mã</th>
            <th className="px-3 py-2.5">Danh mục</th>
            <th className="px-3 py-2.5">Giá &amp; Biến thể</th>
            <th className="px-3 py-2.5">ĐVT</th>
            <th className="px-3 py-2.5">Trạng thái</th>
            <th className="px-3 py-2.5 text-right">Thao tác</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-sm">
          {products.map((p) => (
            <tr key={p.id} className="hover:bg-slate-50/70">
              <td className="px-3 py-2.5">
                <div className="flex items-center gap-3">
                  {p.imageUrl ? (
                    <ProductPhoto url={p.imageUrl} className="size-11 shrink-0 rounded-lg" />
                  ) : (
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                      <ImageOff className="h-4 w-4" aria-hidden="true" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{p.productName}</p>
                    <p className="text-xs text-slate-500">{p.productCode}</p>
                  </div>
                </div>
              </td>
              <td className="px-3 py-2.5 text-xs text-slate-600">{p.categoryName}</td>
              <td className="px-3 py-2.5">
                <p className="font-semibold text-[var(--color-bg-primary,#0070f4)]">{formatVnd(p.price)}</p>
                {p.variants && p.variants.length > 0 && (
                  <p className="text-xs text-slate-500">
                    {p.variants.map((v) => `${v.sizeName}: ${formatVnd(v.basePrice)}`).join(" · ")}
                  </p>
                )}
              </td>
              <td className="px-3 py-2.5">
                <div className="flex items-center gap-1">
                  <Badge status="neutral">{p.unit}</Badge>
                  {p.isTopping && <Badge status="info">Topping</Badge>}
                </div>
              </td>
              <td className="px-3 py-2.5">
                <button
                  type="button"
                  onClick={() =>
                    onToggleStatus(p.id, p.status === "ACTIVE" ? "OUT_OF_STOCK" : "ACTIVE")
                  }
                  title="Bấm để đổi trạng thái bán của món"
                >
                  <Badge status={p.status === "ACTIVE" ? "success" : "danger"}>
                    {p.status === "ACTIVE"
                      ? "Đang bán"
                      : p.status === "OUT_OF_STOCK"
                        ? "Hết món"
                        : "Ngừng kinh doanh"}
                  </Badge>
                </button>
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right space-x-1.5">
                {manageOptions && (
                  <Button size="sm" variant="secondary" onClick={() => onOpenOptions(p)}>
                    Tùy chọn
                  </Button>
                )}
                <Button size="sm" variant="secondary" onClick={() => onEdit(p)}>
                  Sửa
                </Button>
                {p.status === "INACTIVE" ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={togglePending}
                    onClick={() => onToggleStatus(p.id, "ACTIVE")}
                    className="!border-emerald-200 !bg-emerald-50 !text-emerald-700 hover:!bg-emerald-100"
                  >
                    Mở bán lại
                  </Button>
                ) : (
                  <Button size="sm" variant="danger" onClick={() => onRequestStop(p)}>
                    Ngừng bán
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
