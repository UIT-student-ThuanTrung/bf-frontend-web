import { useState, type FormEvent } from "react";
import { Printer, RefreshCw, ShieldAlert, Lock } from "lucide-react";
import { apiClient } from "@/shared/api/client";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

interface PrinterDevice {
  id: string;
  name: string;
  role: "KITCHEN" | "BAR_LABEL" | "CASHIER_BILL";
  connection: "LAN" | "USB" | "BLUETOOTH";
  protocol: "ESC_POS_80MM" | "ESC_POS_58MM" | "TSPL_LABEL";
  address: string;
  failoverPrinter: string;
  hasCashDrawer: boolean;
  status: "ONLINE" | "OFFLINE" | "FAILOVER_ACTIVE";
}

interface CashDrawerAudit {
  id: string;
  timestamp: string;
  staff: string;
  reason: string;
  type: "MANUAL_OPEN" | "BLOCKED_PRE_BILL";
}

const INITIAL_PRINTERS: PrinterDevice[] = [
  {
    id: "pr-1",
    name: "Epson TM-T82 Bếp Nóng",
    role: "KITCHEN",
    connection: "LAN",
    protocol: "ESC_POS_80MM",
    address: "192.168.1.101:9100",
    failoverPrinter: "Xprinter Thu ngân #1",
    hasCashDrawer: false,
    status: "ONLINE",
  },
  {
    id: "pr-2",
    name: "Xprinter XP-365B Tem Quầy Bar",
    role: "BAR_LABEL",
    connection: "USB",
    protocol: "TSPL_LABEL",
    address: "USB001 • 50x30mm",
    failoverPrinter: "Epson TM-T82 Bếp Nóng",
    hasCashDrawer: false,
    status: "ONLINE",
  },
  {
    id: "pr-3",
    name: "Xprinter Thu ngân #1",
    role: "CASHIER_BILL",
    connection: "LAN",
    protocol: "ESC_POS_80MM",
    address: "192.168.1.105:9100",
    failoverPrinter: "Bluetooth Dự phòng",
    hasCashDrawer: true,
    status: "ONLINE",
  },
];

/**
 * Figma WEB-02 — Quản lý Máy in (LAN/USB/BT), Failover & Két tiền (kitchen-service US-31).
 */
export function PrintersPage() {
  const { branch } = useActiveBranch();
  const [printers, setPrinters] = useState<PrinterDevice[]>(INITIAL_PRINTERS);
  const [showModal, setShowModal] = useState(false);
  const [drawerReason, setDrawerReason] = useState("");
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [audits, setAudits] = useState<CashDrawerAudit[]>([
    {
      id: "au-1",
      timestamp: "14:10",
      staff: "Nguyễn Văn Minh (CASHIER)",
      reason: "Đổi tiền lẻ cho khách bàn 03",
      type: "MANUAL_OPEN",
    },
  ]);

  // Add printer form
  const [name, setName] = useState("");
  const [connection, setConnection] = useState<"LAN" | "USB" | "BLUETOOTH">("LAN");
  const [protocol, setProtocol] = useState<"ESC_POS_80MM" | "ESC_POS_58MM" | "TSPL_LABEL">("ESC_POS_80MM");
  const [address, setAddress] = useState("192.168.1.120:9100");
  const [failover, setFailover] = useState("Xprinter Thu ngân #1");
  const [hasDrawer, setHasDrawer] = useState(false);

  async function handleAddPrinter(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const created: PrinterDevice = {
      id: `pr-${Date.now()}`,
      name: name.trim(),
      role: protocol === "TSPL_LABEL" ? "BAR_LABEL" : hasDrawer ? "CASHIER_BILL" : "KITCHEN",
      connection,
      protocol,
      address: address.trim(),
      failoverPrinter: failover,
      hasCashDrawer: hasDrawer,
      status: "ONLINE",
    };
    setPrinters((prev) => [...prev, created]);
    setShowModal(false);
    setName("");
    try {
      await apiClient("/api/v1/kitchen/printers", { method: "POST", body: created });
    } catch {
      // Optimistic
    }
  }

  function handleSimulateFailover(id: string) {
    setPrinters((prev) =>
      prev.map((p) =>
        p.id === id
          ? { ...p, status: p.status === "ONLINE" ? "FAILOVER_ACTIVE" : "ONLINE" }
          : p,
      ),
    );
  }

  async function handleManualOpenDrawer(e: FormEvent) {
    e.preventDefault();
    setDrawerError(null);
    if (drawerReason.trim().length < 5) {
      setDrawerError("Quy định US-31: Mở két tiền thủ công bắt buộc nhập lý do rõ ràng (tối thiểu 5 ký tự) để ghi Audit Log.");
      return;
    }
    const entry: CashDrawerAudit = {
      id: `au-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
      staff: "Phiên hiện tại",
      reason: drawerReason.trim(),
      type: "MANUAL_OPEN",
    };
    setAudits((prev) => [entry, ...prev]);
    setDrawerReason("");
    try {
      await apiClient("/api/v1/kitchen/cash-drawer/open", {
        method: "POST",
        body: { reason: entry.reason, triggerType: "MANUAL" },
      });
    } catch {
      // Optimistic
    }
  }

  return (
    <div className="space-y-6">
      {/* Printers Table */}
      <div className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Cấu hình Máy in {branch.branchName} &amp; Tự động Chuyển hướng Dự phòng (Auto Failover • US-31)
            </h2>
            <p className="text-xs text-slate-500">
              Hỗ trợ ESC/POS (58mm/80mm), TSPL in tem dán ly &amp; Redis Claim Lock chống in trùng (409 Conflict)
            </p>
          </div>
          <Button onClick={() => setShowModal(true)}>+ Thêm máy in</Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[var(--color-bg-subtle,#f1f5f9)] text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-3 rounded-l-lg">Tên máy in</th>
                <th className="py-2.5 px-3">Kết nối / Giao thức</th>
                <th className="py-2.5 px-3">Địa chỉ IP / Cổng</th>
                <th className="py-2.5 px-3">Máy in dự phòng (Failover)</th>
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
                      {p.connection} • {p.protocol}
                    </Badge>
                  </td>
                  <td className="py-3 px-3 font-mono text-xs text-slate-700">{p.address}</td>
                  <td className="py-3 px-3 text-slate-700">{p.failoverPrinter}</td>
                  <td className="py-3 px-3">
                    <Badge status={p.hasCashDrawer ? "success" : "neutral"}>
                      {p.hasCashDrawer ? "Có liên kết" : "Không"}
                    </Badge>
                  </td>
                  <td className="py-3 px-3">
                    <Badge status={p.status === "ONLINE" ? "success" : "warning"}>
                      {p.status === "ONLINE" ? "ONLINE" : "FAILOVER → Dự phòng"}
                    </Badge>
                  </td>
                  <td className="py-3 px-3 text-right">
                    <Button size="sm" variant="secondary" onClick={() => handleSimulateFailover(p.id)}>
                      <RefreshCw className="w-3.5 h-3.5" />
                      {p.status === "ONLINE" ? "Test Failover" : "Khôi phục"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cash Drawer Guard & Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleManualOpenDrawer}
          className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-600" /> Bảo vệ Két tiền (US-31)
            </h3>
            <Badge status="danger">PRE_BILL cấm mở két</Badge>
          </div>
          <p className="text-xs text-slate-600">
            Lệnh in tạm tính (<code>PRE_BILL</code>) luôn bị chặn xung mở két tại tầng ESC/POS. Mở két thủ công bắt buộc
            ghi rõ lý do vào Audit Log.
          </p>
          <Input
            id="drawer-reason"
            label="Lý do mở két tiền thủ công (bắt buộc)"
            placeholder="Ví dụ: Đổi tiền lẻ cho khách bàn 05..."
            value={drawerReason}
            onChange={(e) => setDrawerReason(e.target.value)}
            error={drawerError ?? undefined}
          />
          <Button type="submit" variant="secondary">
            Gửi lệnh mở két &amp; Ghi Audit Log
          </Button>
        </form>

        <div className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-3">
          <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-blue-600" /> Nhật ký Mở két tiền (Audit Log)
          </h3>
          <div className="space-y-2">
            {audits.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900">{a.reason}</p>
                  <p className="text-slate-500">
                    {a.staff} • {a.timestamp}
                  </p>
                </div>
                <Badge status="warning">{a.type}</Badge>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Add Printer Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleAddPrinter} className="w-full max-w-md bg-white rounded-2xl p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">Thêm máy in mới (US-31)</h3>
            <Input
              id="pr-name"
              label="Tên máy in"
              placeholder="Epson TM-T82 Bếp Lạnh"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="pr-conn" className="text-xs font-semibold text-slate-700">
                  Kết nối
                </label>
                <select
                  id="pr-conn"
                  value={connection}
                  onChange={(e) => setConnection(e.target.value as "LAN" | "USB" | "BLUETOOTH")}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="LAN">LAN (TCP/9100)</option>
                  <option value="USB">USB</option>
                  <option value="BLUETOOTH">BLUETOOTH</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="pr-proto" className="text-xs font-semibold text-slate-700">
                  Giao thức in
                </label>
                <select
                  id="pr-proto"
                  value={protocol}
                  onChange={(e) => setProtocol(e.target.value as "ESC_POS_80MM" | "ESC_POS_58MM" | "TSPL_LABEL")}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="ESC_POS_80MM">ESC/POS 80mm</option>
                  <option value="ESC_POS_58MM">ESC/POS 58mm</option>
                  <option value="TSPL_LABEL">TSPL Tem dán ly</option>
                </select>
              </div>
            </div>
            <Input
              id="pr-addr"
              label="Địa chỉ IP / Cổng"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
            />
            <Input
              id="pr-fail"
              label="Máy in dự phòng (Failover)"
              value={failover}
              onChange={(e) => setFailover(e.target.value)}
            />
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input type="checkbox" checked={hasDrawer} onChange={(e) => setHasDrawer(e.target.checked)} />
              Liên kết két tiền (chỉ mở khi thanh toán tiền mặt)
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setShowModal(false)}>
                Hủy
              </Button>
              <Button type="submit">Lưu máy in</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
