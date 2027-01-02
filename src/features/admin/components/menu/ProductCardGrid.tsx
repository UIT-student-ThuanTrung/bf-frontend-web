import { ImageOff } from "lucide-react";
import { ProductPhoto } from "@/features/catalog/ProductPhoto";
import type { ProductResponse, ProductStatus } from "@/features/catalog/api/catalog-api";
import { formatVnd } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";

interface ProductViewProps {
  products: ProductResponse[];
  manageOptions: boolean;
  togglePending: boolean;
  onToggleStatus: (id: string, status: ProductStatus) => void;
  onOpenOptions: (product: ProductResponse) => void;
  onEdit: (product: ProductResponse) => void;
  onRequestStop: (product: ProductResponse) => void;
}

function statusLabel(status: ProductStatus): string {
  if (status === "ACTIVE") return "Đang bán";
  if (status === "OUT_OF_STOCK") return "Hết món";
  return "Ngừng kinh doanh";
}

export function ProductCardGrid({
  products,
  manageOptions,
  togglePending,
  onToggleStatus,
  onOpenOptions,
  onEdit,
  onRequestStop,
}: ProductViewProps) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(235px,1fr))] gap-4">
      {products.map((p) => (
        <article
          key={p.id}
          className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-shadow hover:shadow-md"
        >
          {/* Khung ảnh món tỉ lệ 4:3 cố định chống nhảy bố cục */}
          <div className="relative aspect-[4/3] w-full bg-slate-100">
            {p.imageUrl ? (
              <ProductPhoto url={p.imageUrl} className="h-full w-full rounded-none" />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-slate-400">
                <ImageOff className="h-7 w-7" aria-hidden="true" />
                <span className="text-[11px] font-medium">Chưa có ảnh</span>
              </div>
            )}

            {/* Nhãn trạng thái nhanh góc phải ảnh */}
            <button
              type="button"
              onClick={() =>
                onToggleStatus(p.id, p.status === "ACTIVE" ? "OUT_OF_STOCK" : "ACTIVE")
              }
              title="Bấm để đổi nhanh trạng thái bán"
              className="absolute right-2.5 top-2.5 rounded-full shadow-sm"
            >
              <Badge status={p.status === "ACTIVE" ? "success" : "danger"}>
                {statusLabel(p.status)}
              </Badge>
            </button>

            {p.isTopping && (
              <span className="absolute left-2.5 top-2.5">
                <Badge status="info">Topping</Badge>
              </span>
            )}
          </div>

          {/* Nội dung thông tin món */}
          <div className="flex flex-1 flex-col gap-2 p-3.5">
            <div className="min-w-0">
              <div className="flex items-start justify-between gap-2">
                <h3
                  className="line-clamp-2 text-sm font-semibold text-slate-900"
                  title={p.productName}
                >
                  {p.productName}
                </h3>
              </div>
              <p className="mt-0.5 truncate text-xs text-slate-500">
                {p.productCode} · {p.categoryName}
              </p>
            </div>

            <div className="flex items-baseline justify-between gap-2 pt-0.5">
              <span className="text-base font-bold text-[var(--color-bg-primary,#0070f4)]">
                {formatVnd(p.price)}
              </span>
              <Badge status="neutral">{p.unit}</Badge>
            </div>

            {/* Tóm tắt biến thể kích cỡ */}
            {p.variants && p.variants.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {p.variants.map((v) => (
                  <span
                    key={v.id}
                    className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600"
                  >
                    {v.sizeName}: {formatVnd(v.basePrice)}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Thanh thao tác độc lập ở chân thẻ */}
          <footer className="flex items-center justify-end gap-1.5 border-t border-slate-100 bg-slate-50/50 px-3 py-2.5">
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
          </footer>
        </article>
      ))}
    </div>
  );
}
