import { useState, type FormEvent } from "react";
import type { CategoryResponse, CategoryStatus } from "@/features/catalog/api/catalog-api";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { MessageBox } from "@/shared/ui/MessageBox";
import { ModalShell } from "@/shared/ui/ModalShell";

export interface CategoryFormValues {
  categoryName: string;
  description: string;
  displayOrder: number;
  status: CategoryStatus;
}

interface CategoryFormModalProps {
  category: CategoryResponse | null;
  defaultOrder: number;
  busy: boolean;
  error?: string | null;
  onClose: () => void;
  onSubmit: (values: CategoryFormValues) => void;
}

export function CategoryFormModal({
  category,
  defaultOrder,
  busy,
  error,
  onClose,
  onSubmit,
}: CategoryFormModalProps) {
  const [name, setName] = useState(category?.categoryName ?? "");
  const [description, setDescription] = useState(category?.description ?? "");
  const [displayOrder, setDisplayOrder] = useState(String(category?.displayOrder ?? defaultOrder));
  const [status, setStatus] = useState<CategoryStatus>(category?.status ?? "ACTIVE");
  const [nameError, setNameError] = useState<string | undefined>();

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!name.trim()) {
      setNameError("Vui lòng nhập tên danh mục.");
      return;
    }
    setNameError(undefined);
    const parsedOrder = Number(displayOrder);
    onSubmit({
      categoryName: name.trim(),
      description: description.trim(),
      displayOrder: Number.isFinite(parsedOrder) && parsedOrder >= 0 ? Math.floor(parsedOrder) : defaultOrder,
      status,
    });
  }

  return (
    <ModalShell
      title={category ? `Chỉnh sửa danh mục (${category.categoryCode})` : "Thêm danh mục thực đơn"}
      subtitle="Phân nhóm món ăn và đồ uống theo thứ tự hiển thị trên POS"
      size="md"
      busy={busy}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <fieldset disabled={busy} className="min-w-0 space-y-4 !border-0 !p-0 !shadow-none">
          {error && <MessageBox tone="error">{error}</MessageBox>}

          <Input
            id="cat-form-name"
            label="Tên danh mục"
            placeholder="Ví dụ: Trà trái cây, Bánh ngọt..."
            value={name}
            error={nameError}
            onChange={(e) => {
              setName(e.target.value);
              if (nameError) setNameError(undefined);
            }}
            required
          />

          <div className="space-y-1.5">
            <label htmlFor="cat-form-desc" className="block text-sm font-medium text-slate-900">
              Mô tả (Tùy chọn)
            </label>
            <input
              id="cat-form-desc"
              placeholder="Ghi chú ngắn cho quản lý và nhân viên..."
              value={description}
              maxLength={255}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[var(--color-bg-primary,#0070f4)]"
            />
          </div>

          <div className={`grid gap-3 ${category ? "grid-cols-2" : "grid-cols-1"}`}>
            <Input
              id="cat-form-order"
              label="Thứ tự hiển thị"
              type="number"
              min={0}
              value={displayOrder}
              onChange={(e) => setDisplayOrder(e.target.value)}
            />
            {category && (
              <div className="space-y-1.5">
                <label htmlFor="cat-form-status" className="block text-sm font-medium text-slate-900">
                  Trạng thái
                </label>
                <select
                  id="cat-form-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as CategoryStatus)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[var(--color-bg-primary,#0070f4)]"
                >
                  <option value="ACTIVE">Đang hiển thị</option>
                  <option value="INACTIVE">Tạm ẩn</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button variant="secondary" onClick={onClose}>
              Hủy bỏ
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Đang lưu..." : category ? "Lưu danh mục" : "Tạo danh mục"}
            </Button>
          </div>
        </fieldset>
      </form>
    </ModalShell>
  );
}
