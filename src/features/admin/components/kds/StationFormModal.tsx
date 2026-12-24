import { apiClient, ApiError } from "@/shared/api/client";
import { getSessionEpoch } from "@/shared/auth/session";
import { useAction } from "@/shared/lib/use-action";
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

import { directoryPath, type Screen, useScreens } from "./screen-directory";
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
  const session = useSession();
  const tenantId = session?.claims.tenantId;
  const owner = session?.claims.role === "OWNER";
  const [serviceMode, setServiceMode] = useState(initial?.serviceMode ?? "KDS");
  const epoch = getSessionEpoch();
  const registration = useAction();
  const [screenName, setScreenName] = useState("");
  const { directory, registered } = useScreens(branchId);
  function register() {
    const displayName = screenName.trim();
    if (!displayName || !branchId || !tenantId) return;
    void registration.run(async signal => {
      try {
        const created = await apiClient<Screen>(directoryPath, { method: "POST", signal, noRefresh: true,
          body: { displayName, branchId } });
        if (signal.aborted || epoch !== getSessionEpoch()) return;
        if (created.tenantId !== tenantId || created.branchId !== branchId || !UUID_REGEX.test(created.id)) throw new Error();
        setScreenName("");
        const result = await directory.refetch();
        if (signal.aborted || epoch !== getSessionEpoch()) return;
        if (result.isError || !result.data?.some(row => row.id === created.id)) {
          registration.setMessage("Đã đăng ký. Tải lại danh bạ để chọn màn hình.");
          return;
        }
        setChoice(created.id);
        setFormError(null);
      } catch (error) {
        registration.setMessage(error instanceof ApiError && error.status === 409 ?
          "Tên màn hình đã tồn tại. Chọn trong danh bạ hoặc dùng tên khác." :
          "Chưa xác nhận được đăng ký. Tải lại danh bạ trước khi thử lại.");
      }
    });
  }
  const screens = new Map<string, string[]>();
  for (const station of stations) {
    const id = station.kdsDeviceId;
    if (id && tenantId && branchId && station.tenantId === tenantId && station.branchId === branchId &&
        station.isActive !== false && UUID_REGEX.test(id)) {
      screens.set(id, [...(screens.get(id) ?? []), station.areaName + " (" + station.areaCode + ")"]);
    }
  }
  const [choice, setChoice] = useState("");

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

    if (registration.busy) return;
    const trimmedDevice = choice;
    if (choice && !screens.has(choice) && !registered.some(row => row.id === choice)) {
      setFormError("Chọn màn hình trong danh bạ của chi nhánh.");
      return;
    }
    if (trimmedDevice && !UUID_REGEX.test(trimmedDevice)) {
      setFormError("Hãy sao chép đầy đủ mã liên kết của màn hình bếp.");
      return;
    }

    if (serviceMode === "PRINTER" && (!printerChoice || printerChoice === LEGACY_PRINTER)) {
      setFormError("Chọn máy in bếp hoặc bar đã đăng ký cho trạm này.");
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
        ...(owner && serviceMode !== (initial.serviceMode ?? "KDS") ? { serviceMode } : {}),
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
        ...(owner && serviceMode !== "KDS" ? { serviceMode } : {}),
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

        {owner && <fieldset className="grid gap-2 rounded-lg border p-3">
          <legend className="px-1 font-semibold">Cách nhận món mới</legend>
          {(["KDS", "PRINTER", "MANUAL"] as const).map(value => (
            <label key={value} className="flex min-h-10 items-center gap-2">
              <input type="radio" name="serviceMode" checked={serviceMode === value}
                disabled={isSubmitting} onChange={() => setServiceMode(value)} />
              {{ KDS: "KDS · Theo dõi trên màn hình", PRINTER: "Máy in bếp · xác nhận trên POS", MANUAL: "Thủ công · xác nhận trên POS" }[value]}
            </label>
          ))}
          {serviceMode !== "KDS" && <p className="text-sm text-amber-900">
            Khi bếp nhận phiếu, hệ thống yêu cầu trừ kho. Không thể hủy món sau khi gửi.
            {serviceMode === "PRINTER" ? " Cần bật in tự động cho máy đã chọn." : " Báo món cho bếp trực tiếp."}
          </p>}
        </fieldset>}

        <details
          className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
          open={mode === "edit" || Boolean(printerChoice || choice)}
        >
          <summary className="cursor-pointer select-none text-sm font-semibold text-slate-800">
            Máy in, màn hình bếp &amp; cài đặt nâng cao (Tùy chọn)
          </summary>
          <div className="mt-3 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="st-printer" className="mb-1 block text-sm text-slate-700">Máy in (tùy chọn)</label>
                <select id="st-printer" value={printerChoice} onChange={(event) => setPrinterChoice(event.target.value)}
                  disabled={printersQuery.isPending || printersQuery.isError || isSubmitting}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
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
              <select id="st-device" className="w-full rounded-lg border border-slate-300 bg-white p-2" value={choice}
                onChange={e => { setChoice(e.target.value); setFormError(null); }}>
                <option value="">{initial?.kdsDeviceId ? "Giữ màn hình hiện tại · " + initial.areaName : "Chưa gán màn hình"}</option>
                {registered.filter(row => row.id !== initial?.kdsDeviceId).map(row =>
                  <option key={row.id} value={row.id}>{row.displayName}{screens.has(row.id) ? " · " + screens.get(row.id)?.join(", ") : ""}</option>)}
                {[...screens].filter(([id]) => id !== initial?.kdsDeviceId && !registered.some(row => row.id === id)).map(([id, names]) =>
                  <option key={id} value={id}>Dùng chung với {names.join(", ")}</option>)}
              </select>
              {directory.isError && <p role="alert">Không tải được danh bạ màn hình.</p>}
              <button type="button" disabled={directory.isFetching || registration.busy}
                className="justify-self-start text-sm text-blue-700" onClick={() => void directory.refetch()}>Tải lại danh bạ</button>
              <details className="mt-1 rounded-lg border border-slate-200 bg-white p-2.5">
                <summary className="cursor-pointer text-sm font-semibold">Đăng ký màn hình bếp</summary>
                <p className="mt-1 text-xs text-slate-600">Màn hình được lưu riêng tại chi nhánh này, kể cả khi hủy tạo trạm. Đăng ký tên không cấp quyền đăng nhập.</p>
                <Input id="st-screen-name" label="Tên màn hình" maxLength={80} value={screenName}
                  onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); register(); } }}
                  onChange={e => setScreenName(e.target.value)} />
                <button type="button" className="mt-2 text-sm font-semibold text-blue-700"
                  disabled={!screenName.trim() || registration.busy || isSubmitting} onClick={register}>Đăng ký và chọn</button>
                {registration.message && <p role="alert">{registration.message}</p>}
              </details>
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
          </div>
        </details>

        <div className="sticky bottom-0 z-10 flex justify-end gap-2 border-t border-slate-100 bg-white/95 pt-3 pb-1">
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
