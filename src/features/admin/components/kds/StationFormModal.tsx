import { useState, type FormEvent } from "react";
import type { CreatePrepAreaRequest, PrepAreaResponse, UpdatePrepAreaRequest } from "@/features/kds/api/kds-api";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

export interface StationFormModalProps {
  mode: "create" | "edit";
  initial?: PrepAreaResponse | null;
  defaultSortOrder: number;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmitCreate: (body: CreatePrepAreaRequest) => void;
  onSubmitEdit: (id: string, body: UpdatePrepAreaRequest) => void;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function StationFormModal({
  mode,
  initial,
  defaultSortOrder,
  isSubmitting,
  onClose,
  onSubmitCreate,
  onSubmitEdit,
}: StationFormModalProps) {
  const [areaName, setAreaName] = useState(initial?.areaName ?? "");
  const [printerName, setPrinterName] = useState(initial?.printerName ?? "");
  const [printerIp, setPrinterIp] = useState(initial?.printerIp ?? "");
  const [printerPort, setPrinterPort] = useState(initial?.printerPort ? String(initial.printerPort) : "9100");
  const [kdsDeviceId, setKdsDeviceId] = useState(initial?.kdsDeviceId ?? "");
  const [sortOrder, setSortOrder] = useState(String(initial?.sortOrder ?? defaultSortOrder));
  const [isDefault, setIsDefault] = useState(Boolean(initial?.isDefault));
  const [isActive, setIsActive] = useState(initial?.isActive !== false);
  const [formError, setFormError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedName = areaName.trim();
    if (!trimmedName) return;

    const trimmedDevice = kdsDeviceId.trim();
    if (trimmedDevice && !UUID_REGEX.test(trimmedDevice)) {
      setFormError("Mã thiết bị KDS (kdsDeviceId) phải đúng định dạng UUID hoặc để trống.");
      return;
    }

    const parsedPort = printerIp.trim() ? Math.max(1, Number(printerPort) || 9100) : undefined;
    const parsedSort = Math.max(0, Number(sortOrder) || 0);
    setFormError(null);

    if (mode === "edit" && initial) {
      onSubmitEdit(initial.id, {
        areaCode: initial.areaCode,
        areaName: trimmedName,
        printerName: printerName.trim() || undefined,
        printerIp: printerIp.trim() || undefined,
        printerPort: parsedPort,
        kdsDeviceId: trimmedDevice || undefined,
        isDefault,
        isActive,
        sortOrder: parsedSort,
      });
    } else {
      onSubmitCreate({
        areaName: trimmedName,
        printerName: printerName.trim() || undefined,
        printerIp: printerIp.trim() || undefined,
        printerPort: parsedPort,
        kdsDeviceId: trimmedDevice || undefined,
        isDefault,
        sortOrder: parsedSort,
      });
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="w-full max-w-md bg-white rounded-2xl p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
      >
        <h3 className="text-base font-semibold text-slate-900">
          {mode === "edit" ? `Chỉnh sửa trạm — ${initial?.areaName ?? ""}` : "Thêm trạm chế biến mới (US-39)"}
        </h3>

        {formError && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-medium px-3 py-2 rounded-lg">
            {formError}
          </div>
        )}

        <Input
          id="st-name"
          label="Tên khu vực chế biến"
          placeholder="Bếp Nóng / Quầy Bar"
          value={areaName}
          onChange={(e) => setAreaName(e.target.value)}
          required
        />

        <Input
          id="st-code"
          label="Mã trạm"
          value={mode === "edit" ? (initial?.areaCode ?? "") : ""}
          placeholder="Hệ thống tự động sinh (VD: KDS-001)"
          readOnly
          className="bg-slate-100 text-slate-500 cursor-not-allowed"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            id="st-printer"
            label="Tên máy in (tùy chọn)"
            placeholder="Epson TM-T82"
            value={printerName}
            onChange={(e) => setPrinterName(e.target.value)}
          />
          <Input
            id="st-sort"
            label="Thứ tự hiển thị"
            type="number"
            min={0}
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <Input
              id="st-ip"
              label="IP máy in (tùy chọn)"
              placeholder="192.168.1.101"
              value={printerIp}
              onChange={(e) => setPrinterIp(e.target.value)}
            />
          </div>
          <Input
            id="st-port"
            label="Cổng"
            type="number"
            min={1}
            value={printerPort}
            onChange={(e) => setPrinterPort(e.target.value)}
            disabled={!printerIp.trim()}
          />
        </div>

        <Input
          id="st-device"
          label="Mã thiết bị KDS (UUID — tùy chọn)"
          placeholder="Để trống nếu chưa gán thiết bị cố định"
          value={kdsDeviceId}
          onChange={(e) => setKdsDeviceId(e.target.value)}
        />

        <div className="space-y-2 pt-1">
          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
            Đặt làm trạm mặc định của chi nhánh
          </label>
          {mode === "edit" && (
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                disabled={Boolean(initial?.isDefault)}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              Trạm đang hoạt động {initial?.isDefault ? "(trạm mặc định luôn bật)" : ""}
            </label>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Hủy
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Đang lưu..." : mode === "edit" ? "Lưu thay đổi" : "Lưu trạm"}
          </Button>
        </div>
      </form>
    </div>
  );
}
