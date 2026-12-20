import { useSession } from "@/shared/auth/useSession";
import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { listPrinters, type CreatePrepAreaRequest, type PrepAreaResponse, type UpdatePrepAreaRequest } from "@/features/kds/api/kds-api";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

export interface StationFormModalProps {
  mode: "create" | "edit";
  initial?: PrepAreaResponse | null;
  branchId?: string;
  stations?: PrepAreaResponse[];
  defaultSortOrder: number;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmitCreate: (body: CreatePrepAreaRequest) => void;
  onSubmitEdit: (id: string, body: UpdatePrepAreaRequest) => void;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LEGACY_PRINTER = "legacy";

export function StationFormModal({
  mode,
  initial,
  branchId,
  stations = [],
  defaultSortOrder,
  isSubmitting,
  onClose,
  onSubmitCreate,
  onSubmitEdit,
}: StationFormModalProps) {
  const [areaName, setAreaName] = useState(initial?.areaName ?? "");
  const originalPrinter = initial?.printerId ?? (initial?.printerName || initial?.printerIp ? LEGACY_PRINTER : "");
  const [printerChoice, setPrinterChoice] = useState(originalPrinter);
  const printersQuery = useQuery({
    queryKey: ["print", "printers", branchId],
    queryFn: () => listPrinters(branchId),
  });
  const printers = (printersQuery.data ?? []).filter((printer) =>
    printer.active && (printer.role === "KITCHEN" || printer.role === "BAR"),
  );
  const selectedPrinter = printers.find((printer) => printer.id === printerChoice);
  const tenantId = useSession()?.claims.tenantId;
  const screens = new Map<string, string[]>();
  for (const station of stations) {
    const id = station.kdsDeviceId;
    if (id && tenantId && branchId && station.tenantId === tenantId && station.branchId === branchId &&
        station.isActive !== false && UUID_REGEX.test(id)) {
      screens.set(id, [...(screens.get(id) ?? []), station.areaName + " (" + station.areaCode + ")"]);
    }
  }
  const [choice, setChoice] = useState("");
  const [manualId, setManualId] = useState("");
  const [sortOrder, setSortOrder] = useState(String(initial?.sortOrder ?? defaultSortOrder));
  const [isDefault, setIsDefault] = useState(Boolean(initial?.isDefault));
  const [isActive, setIsActive] = useState(initial?.isActive !== false);
  const [formError, setFormError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedName = areaName.trim();
    if (!trimmedName) {
      setFormError("Nhập tên khu vực chế biến.");
      return;
    }

    const trimmedDevice = choice === "manual" ? manualId.trim() : choice;
    if ((choice === "manual" && !trimmedDevice) || (choice && choice !== "manual" && !screens.has(choice))) {
      setFormError("Chọn màn hình đang liên kết hoặc nhập mã màn hình mới.");
      return;
    }
    if (trimmedDevice && !UUID_REGEX.test(trimmedDevice)) {
      setFormError("Hãy sao chép đầy đủ mã liên kết của màn hình bếp.");
      return;
    }

    const printerId = printerChoice !== originalPrinter ? selectedPrinter?.id : undefined;
    if (printerChoice && printerChoice !== originalPrinter && !printerId) {
      setFormError("Máy in đã chọn không còn khả dụng. Vui lòng chọn lại.");
      return;
    }
    const parsedSort = Math.max(0, Number(sortOrder) || 0);
    setFormError(null);

    if (mode === "edit" && initial) {
      onSubmitEdit(initial.id, {
        areaCode: initial.areaCode,
        areaName: trimmedName,
        printerId,
        clearPrinter: Boolean(originalPrinter && !printerChoice) || undefined,
        kdsDeviceId: trimmedDevice || undefined,
        isDefault,
        isActive,
        sortOrder: parsedSort,
      });
    } else {
      onSubmitCreate({
        areaName: trimmedName,
        printerId,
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
        className="w-full max-w-md bg-white rounded-2xl p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
      >
        <h3 className="text-base font-semibold text-slate-900">
          {mode === "edit" ? `Chỉnh sửa trạm — ${initial?.areaName ?? ""}` : "Thêm trạm chế biến mới"}
        </h3>

        {formError && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-700 text-xs font-medium px-3 py-2 rounded-lg">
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
          <div>
            <label htmlFor="st-printer" className="mb-1 block text-sm text-slate-700">Máy in (tùy chọn)</label>
            <select id="st-printer" value={printerChoice} onChange={(event) => setPrinterChoice(event.target.value)}
              disabled={printersQuery.isPending || printersQuery.isError || isSubmitting}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="">{printersQuery.isPending ? "Đang tải máy in…" : "Không gán máy in riêng"}</option>
              {originalPrinter && !printers.some((printer) => printer.id === originalPrinter) && (
                <option value={originalPrinter}>{initial?.printerName || "Máy in đã lưu"} (cấu hình hiện tại)</option>
              )}
              {printers.map((printer) => <option key={printer.id} value={printer.id}>
                {printer.name} — {printer.role === "BAR" ? "Bar" : "Bếp"} ({printer.connectionType})
              </option>)}
            </select>
            {printersQuery.isError && <p role="alert" className="mt-1 text-xs text-red-700">Không tải được máy in của chi nhánh.</p>}
            {printersQuery.isSuccess && printers.length === 0 && (
              <p className="mt-1 text-xs text-slate-600">Thêm máy in Bếp hoặc Bar ở mục Máy in để chọn.</p>
            )}
          </div>
          <Input
            id="st-sort"
            label="Thứ tự hiển thị"
            type="number"
            min={0}
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
          />
        </div>

        <div className="grid gap-1">
          <label htmlFor="st-device" className="text-sm font-medium">Màn hình bếp (không bắt buộc)</label>
          <select id="st-device" className="w-full rounded-lg border border-slate-300 p-2" value={choice}
            onChange={e => { setChoice(e.target.value); setFormError(null); }}>
            <option value="">{initial?.kdsDeviceId ? "Giữ màn hình hiện tại · " + initial.areaName : "Chưa gán màn hình"}</option>
            {[...screens].filter(([id]) => id !== initial?.kdsDeviceId).map(([id, names]) =>
              <option key={id} value={id}>Dùng chung với {names.join(", ")}</option>)}
            <option value="manual">Liên kết màn hình khác bằng mã</option>
          </select>
          {choice === "manual" ? <Input id="st-link-code" label="Mã liên kết của màn hình bếp"
            value={manualId} onChange={e => setManualId(e.target.value)} required /> :
            <p className="text-xs text-slate-600">Chỉ liệt kê màn hình đã liên kết với trạm đang hoạt động tại chi nhánh này.</p>}
        </div>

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
