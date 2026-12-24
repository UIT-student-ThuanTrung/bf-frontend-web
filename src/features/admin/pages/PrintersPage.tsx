import { MessageBox } from "@/shared/ui/MessageBox";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Printer, ShieldAlert, Lock, Trash2 } from "lucide-react";
import {
  createPrinter,
  deletePrinter,
  listPrintAuditLogs,
  listPrintJobs,
  listPrinters,
  openCashDrawer,
  testPrinter,
  type PaperWidth,
  type PrinterConnectionType,
  type PrinterProtocol,
  type PrinterRole,
} from "@/features/kds/api/kds-api";
import { ApiError } from "@/shared/api/client";
import { getSessionEpoch } from "@/shared/auth/session";
import { formatDateTime } from "@/shared/lib/date-time";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { ModalShell } from "@/shared/ui/ModalShell";
import { ReadError } from "@/shared/ui/ReadFeedback";

const documentLabels: Record<string, string> = {
  KITCHEN_TICKET: "Phiếu bếp", CUP_LABEL: "Tem ly", PRE_BILL: "Phiếu tạm tính",
  RECEIPT: "Hóa đơn", CASH_DRAWER: "Mở két tiền", TEST_PAGE: "In thử",
};

const actionLabels: Record<string, string> = {
  QUEUED: "Đang chờ in", DISPATCHING: "Đang chuyển tới máy in", PRINTED: "Đã in",
  FAILED: "In thất bại", REROUTED: "Đã chuyển máy dự phòng", CANCELLED: "Đã hủy",
  CREATED: "Đã tạo lệnh", CLAIMED: "Thiết bị đã nhận lệnh", REPRINTED: "Đã in lại",
  RETRIED: "Đã thử lại", DRAWER_OPENED: "Đã mở két tiền",
};

const printerRoles: Record<PrinterRole, string> = {
  CASHIER_RECEIPT: "Hóa đơn thu ngân", KITCHEN: "Bếp", BAR: "Quầy pha chế", CUP_LABEL: "Tem ly",
};

/**
 * Figma WEB-02 — Quản lý Máy in (LAN/USB/BT), Failover & Két tiền, nối trực tiếp kitchen-service /api/v1/print.
 */
export function PrintersPage() {
  const queryClient = useQueryClient();
  const { branch } = useActiveBranch();

  const [showModal, setShowModal] = useState(false);
  const [pageNotice, setPageNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Add printer form
  const [name, setName] = useState("");
  const [role, setRole] = useState<PrinterRole>("KITCHEN");
  const [connectionType, setConnectionType] = useState<PrinterConnectionType>("LAN");
  const [paperWidth, setPaperWidth] = useState<PaperWidth>("MM_80");
  const [commandProtocol, setCommandProtocol] = useState<PrinterProtocol>("ESC_POS");
  const [ipAddress, setIpAddress] = useState("192.168.1.101");
  const [port, setPort] = useState("9100");
  const [cashDrawerEnabled, setCashDrawerEnabled] = useState(false);
  const [autoFailover, setAutoFailover] = useState(true);
  const [printerFieldErrors, setPrinterFieldErrors] = useState<{
    name?: string;
    ipAddress?: string;
    port?: string;
  }>({});

  // Cash drawer manual open
  const [drawerPrinterId, setDrawerPrinterId] = useState("");
  const [drawerReason, setDrawerReason] = useState("");
  const [drawerError, setDrawerError] = useState<string | null>(null);

  const printersQuery = useQuery({
    queryKey: ["print", "printers", branch?.branchId],
    queryFn: () => listPrinters(branch?.branchId),
  });

  const auditsQuery = useQuery({
    queryKey: ["print", "audit-logs", branch?.branchId],
    queryFn: () => listPrintAuditLogs(branch?.branchId),
  });
  const queueKey = ["print", "jobs", getSessionEpoch(), branch?.branchId];
  const queue = useQuery({
    queryKey: queueKey,
    enabled: !!branch,
    queryFn: ({ signal }) => listPrintJobs(branch!.branchId, signal),
    refetchInterval: 8_000,
  });

  const printers = printersQuery.data ?? [];
  const audits = auditsQuery.data ?? [];

  const createPrinterMut = useMutation({
    mutationFn: () =>
      createPrinter(
        {
          name: name.trim(),
          role,
          connectionType,
          ipAddress: connectionType === "LAN" ? ipAddress.trim() : undefined,
          port: connectionType === "LAN" ? Number(port) || 9100 : undefined,
          paperWidth,
          commandProtocol,
          cashDrawerEnabled,
          defaultCopies: 1,
          autoFailover,
        },
        branch?.branchId,
      ),
    onSuccess: () => {
      setShowModal(false);
      setName("");
      setPageNotice({ type: "ok", text: "Đã thêm cấu hình máy in thành công." });
      void queryClient.invalidateQueries({ queryKey: ["print", "printers"] });
    },
    onError: (err) =>
      setPageNotice({ type: "err", text: err instanceof ApiError ? err.message : "Không thể thêm máy in." }),
  });

  const deletePrinterMut = useMutation({
    mutationFn: (id: string) => deletePrinter(id, branch?.branchId),
    onSuccess: () => {
      setPageNotice({ type: "ok", text: "Đã vô hiệu hóa máy in." });
      void queryClient.invalidateQueries({ queryKey: ["print", "printers"] });
    },
    onError: (err) =>
      setPageNotice({ type: "err", text: err instanceof ApiError ? err.message : "Không thể xóa máy in." }),
  });

  const testPrintMut = useMutation({
    mutationFn: (id: string) => testPrinter(id, branch?.branchId),
    onSuccess: () => {
      setPageNotice({ type: "ok", text: "Đã đưa lệnh in thử vào hàng đợi in." });
      void queryClient.invalidateQueries({ queryKey: queueKey });
      void queryClient.invalidateQueries({ queryKey: ["print", "audit-logs"] });
    },
    onError: (err) =>
      setPageNotice({ type: "err", text: err instanceof ApiError ? err.message : "Không thể gửi lệnh in thử." }),
  });

  const openDrawerMut = useMutation({
    mutationFn: () => {
      const targetId = drawerPrinterId || printers.find((p) => p.cashDrawerEnabled)?.id || printers[0]?.id;
      if (!targetId) throw new Error("Chưa có máy in nào được cấu hình để mở két tiền.");
      return openCashDrawer(targetId, drawerReason.trim());
    },
    onSuccess: () => {
      setDrawerReason("");
      setDrawerError(null);
      setPageNotice({ type: "ok", text: "Đã gửi lệnh mở két tiền và ghi Audit Log." });
      void queryClient.invalidateQueries({ queryKey: ["print", "audit-logs"] });
    },
    onError: (err) => setDrawerError(err instanceof Error ? err.message : "Không thể mở két tiền."),
  });

  function handleAddPrinter(e: FormEvent) {
    e.preventDefault();
    const errors: { name?: string; ipAddress?: string; port?: string } = {};
    if (!name.trim()) {
      errors.name = "Vui lòng nhập tên máy in.";
    }
    if (connectionType === "LAN") {
      if (!ipAddress.trim()) {
        errors.ipAddress = "Máy in kết nối LAN bắt buộc nhập địa chỉ IP.";
      }
      const parsedPort = Number(port);
      if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
        errors.port = "Cổng phải là số nguyên từ 1 đến 65535.";
      }
    }
    if (Object.keys(errors).length > 0) {
      setPrinterFieldErrors(errors);
      return;
    }
    setPrinterFieldErrors({});
    createPrinterMut.mutate();
  }

  function handleManualOpenDrawer(e: FormEvent) {
    e.preventDefault();
    setDrawerError(null);
    if (drawerReason.trim().length < 5) {
      setDrawerError("Nhập lý do mở két tiền thủ công, tối thiểu 5 ký tự.");
      return;
    }
    openDrawerMut.mutate();
  }

  return (
    <div className="space-y-6">
      {pageNotice && <MessageBox tone={pageNotice.type === "ok" ? "success" : "error"}>{pageNotice.text}</MessageBox>}

      {/* Printers Table */}
      <div className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Cấu hình Máy in {branch?.branchName ?? "Cửa hàng"} và máy in dự phòng
            </h2>
            <p className="text-xs text-slate-500">
              Cấu hình máy in nhiệt LAN/USB/Bluetooth và cơ chế tự động chuyển máy in dự phòng
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a href="#print-queue" className="text-sm font-semibold text-blue-700 hover:underline">Xem hàng đợi in</a>
            <Button onClick={() => setShowModal(true)}>+ Thêm máy in</Button>
          </div>
        </div>

        {printersQuery.isLoading ? (
          <p className="text-sm text-slate-500 py-8 text-center">Đang tải danh sách máy in...</p>
        ) : printers.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
            Chưa có máy in nào được cấu hình. Bấm &ldquo;+ Thêm máy in&rdquo; để khai báo máy in LAN/USB/Bluetooth.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[var(--color-bg-subtle,#f1f5f9)] text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-3 rounded-l-lg">Tên máy in</th>
                  <th className="py-2.5 px-3">Vai trò / Giao thức</th>
                  <th className="py-2.5 px-3">Địa chỉ / Khổ giấy</th>
                  <th className="py-2.5 px-3">Két tiền</th>
                  <th className="py-2.5 px-3">Trạng thái</th>
                  <th className="py-2.5 px-3 rounded-r-lg text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {printers.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3 font-semibold text-slate-900 flex items-center gap-2">
                      <Printer className="w-4 h-4 text-slate-500" />
                      {p.name}
                    </td>
                    <td className="py-3 px-3">
                      <Badge status="info">
                        {printerRoles[p.role]} • {p.connectionType} • {p.commandProtocol ?? "ESC_POS"}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-700">
                      {p.ipAddress ? `${p.ipAddress}:${p.port ?? 9100}` : "—"} ({p.paperWidth === "MM_58" ? "58 mm" : "80 mm"})
                    </td>
                    <td className="py-3 px-3">
                      <Badge status={p.cashDrawerEnabled ? "success" : "neutral"}>
                        {p.cashDrawerEnabled ? "Có liên kết" : "Không"}
                      </Badge>
                    </td>
                    <td className="py-3 px-3">
                      <Badge status={p.healthStatus === "OFFLINE" ? "danger" : "success"}>
                        {p.healthStatus ?? (p.active ? "ONLINE" : "INACTIVE")}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-right space-x-2">
                      <Button size="sm" variant="secondary" onClick={() => testPrintMut.mutate(p.id)}>
                        In thử
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => deletePrinterMut.mutate(p.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Cash Drawer Guard & Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleManualOpenDrawer}
          noValidate
          className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-600" /> Bảo vệ Két tiền
            </h3>
            <Badge status="neutral">Phiếu tạm tính không mở két</Badge>
          </div>
          {printers.length > 0 && (
            <div className="space-y-1">
              <label htmlFor="drawer-pr" className="text-xs font-semibold text-slate-700">
                Chọn máy in liên kết két tiền
              </label>
              <select
                id="drawer-pr"
                value={drawerPrinterId}
                onChange={(e) => setDrawerPrinterId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {printers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <Input
            id="drawer-reason"
            label="Lý do mở két tiền thủ công (bắt buộc)"
            placeholder="Ví dụ: Đổi tiền lẻ cho khách..."
            value={drawerReason}
            onChange={(e) => setDrawerReason(e.target.value)}
            error={drawerError ?? undefined}
          />
          <Button type="submit" variant="secondary" disabled={openDrawerMut.isPending || printers.length === 0}>
            {openDrawerMut.isPending ? "Đang gửi..." : "Mở két và ghi nhật ký"}
          </Button>
        </form>

        <div className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-3">
          <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-blue-600" /> Nhật ký In &amp; Mở két tiền
          </h3>
          {audits.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">Chưa có bản ghi nhật ký in hoặc mở két nào.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {audits.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{a.reason ?? documentLabels[a.documentType ?? ""] ?? "Lệnh in"}</p>
                    <p className="text-slate-500">
                      {printers.find(p => p.id === a.printerId)?.name ?? "Máy in chưa xác định"}
                      {a.createdAt && <> · <time dateTime={a.createdAt}>{formatDateTime(a.createdAt)}</time></>}
                    </p>
                  </div>
                  <Badge status="warning">{actionLabels[a.action] ?? "Đã ghi nhật ký"}</Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <section id="print-queue" className="scroll-mt-24 space-y-4 rounded-2xl border border-slate-200 bg-white p-6" aria-labelledby="print-queue-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="print-queue-title" className="text-base font-semibold">Hàng đợi in</h2>
          <Button variant="secondary" disabled={!branch || queue.isFetching} onClick={() => void queue.refetch()}>Làm mới hàng đợi</Button>
        </div>
        {!branch ? <p>Chọn chi nhánh để xem hàng đợi in.</p> :
          queue.isError ? <ReadError error={queue.error} retry={() => void queue.refetch()} /> :
          queue.isPending ? <p role="status">Đang tải lệnh in…</p> :
          queue.data.length === 0 ? <p>Chi nhánh chưa có lệnh in.</p> :
          <div className="max-h-96 overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-50">
                <tr>{["Lệnh in", "Máy in", "Thời gian gửi", "Trạng thái"].map(label => <th className="px-3 py-2" key={label}>{label}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {queue.data.map(job => <tr key={job.id}>
                  <td className="p-3">{documentLabels[job.documentType] ?? "Lệnh in"}</td>
                  <td className="p-3">{job.printerName ?? (job.printerId ? "Máy in hiện không khả dụng" : "Chưa có máy in đích")}</td>
                  <td className="p-3"><time dateTime={job.createdAt}>{formatDateTime(job.createdAt)}</time></td>
                  <td className="p-3">
                    <Badge status={job.status === "PRINTED" ? "success" : job.status === "FAILED" ? "danger" : "warning"}>
                      {actionLabels[job.status] ?? "Chưa rõ trạng thái"}
                    </Badge>
                  </td>
                </tr>)}
              </tbody>
            </table>
          </div>}
      </section>

      {/* Add Printer Modal */}
      {showModal && (
        <ModalShell
          title="Thêm máy in mới"
          size="md"
          busy={createPrinterMut.isPending}
          onClose={() => {
            setPrinterFieldErrors({});
            setShowModal(false);
          }}
        >
          <form onSubmit={handleAddPrinter} noValidate className="space-y-4">
            <Input
              id="pr-name"
              label="Tên máy in"
              placeholder="Epson TM-T82 Bếp Nóng"
              value={name}
              error={printerFieldErrors.name}
              onChange={(e) => {
                setName(e.target.value);
                if (printerFieldErrors.name) setPrinterFieldErrors((prev) => ({ ...prev, name: undefined }));
              }}
              required
            />
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="pr-role" className="text-xs font-semibold text-slate-700">
                  Vai trò
                </label>
                <select
                  id="pr-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as PrinterRole)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="KITCHEN">KITCHEN (Bếp)</option>
                  <option value="BAR">BAR (Quầy Bar)</option>
                  <option value="CUP_LABEL">CUP_LABEL (Tem ly)</option>
                  <option value="CASHIER_RECEIPT">CASHIER_RECEIPT (Thu ngân)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="pr-conn" className="text-xs font-semibold text-slate-700">
                  Kết nối
                </label>
                <select
                  id="pr-conn"
                  value={connectionType}
                  onChange={(e) => setConnectionType(e.target.value as PrinterConnectionType)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="LAN">LAN (TCP)</option>
                  <option value="USB">USB</option>
                  <option value="BLUETOOTH">BLUETOOTH</option>
                </select>
              </div>
            </div>
            {connectionType === "LAN" && (
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <Input
                    id="pr-ip"
                    label="Địa chỉ IP"
                    value={ipAddress}
                    error={printerFieldErrors.ipAddress}
                    onChange={(e) => {
                      setIpAddress(e.target.value);
                      if (printerFieldErrors.ipAddress) {
                        setPrinterFieldErrors((prev) => ({ ...prev, ipAddress: undefined }));
                      }
                    }}
                  />
                </div>
                <Input
                  id="pr-port"
                  label="Cổng"
                  type="number"
                  value={port}
                  error={printerFieldErrors.port}
                  onChange={(e) => {
                    setPort(e.target.value);
                    if (printerFieldErrors.port) {
                      setPrinterFieldErrors((prev) => ({ ...prev, port: undefined }));
                    }
                  }}
                />
              </div>
            )}
            <details className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <summary className="cursor-pointer select-none text-sm font-semibold text-slate-800">
                Khổ giấy, giao thức &amp; tùy chọn nâng cao (Tùy chọn)
              </summary>
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="pr-paper" className="text-xs font-semibold text-slate-700">
                      Khổ giấy
                    </label>
                    <select
                      id="pr-paper"
                      value={paperWidth}
                      onChange={(e) => setPaperWidth(e.target.value as PaperWidth)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="MM_80">80mm (MM_80)</option>
                      <option value="MM_58">58mm (MM_58)</option>
                      <option value="LABEL_50X30">Tem 50x30mm</option>
                      <option value="LABEL_40X30">Tem 40x30mm</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="pr-proto" className="text-xs font-semibold text-slate-700">
                      Giao thức
                    </label>
                    <select
                      id="pr-proto"
                      value={commandProtocol}
                      onChange={(e) => setCommandProtocol(e.target.value as PrinterProtocol)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="ESC_POS">ESC_POS</option>
                      <option value="TSPL">TSPL</option>
                      <option value="ZPL">ZPL</option>
                      <option value="HTML">HTML</option>
                    </select>
                  </div>
                </div>
                <div className="space-y-2 text-sm text-slate-700">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cashDrawerEnabled}
                      onChange={(e) => setCashDrawerEnabled(e.target.checked)}
                    />
                    Liên kết két tiền
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={autoFailover} onChange={(e) => setAutoFailover(e.target.checked)} />
                    Bật tự động chuyển hướng máy in dự phòng
                  </label>
                </div>
              </div>
            </details>
            <div className="sticky bottom-0 z-10 flex justify-end gap-2 border-t border-slate-100 bg-white/95 pt-3 pb-1">
              <Button
                variant="secondary"
                onClick={() => {
                  setPrinterFieldErrors({});
                  setShowModal(false);
                }}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={createPrinterMut.isPending}>
                {createPrinterMut.isPending ? "Đang lưu..." : "Lưu máy in"}
              </Button>
            </div>
          </form>
        </ModalShell>
      )}
    </div>
  );
}
