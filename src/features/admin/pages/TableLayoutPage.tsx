import { useState, type FormEvent } from "react";
import { QrCode, RefreshCw } from "lucide-react";
import { createTable, createZone, regenerateTableQr, type ManagedTable, type TableZone } from "@/features/tables/api/table-api";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

const INITIAL_ZONES: TableZone[] = [
  { id: "z-1", name: "Tầng 1", sortOrder: 1 },
  { id: "z-2", name: "Tầng 2", sortOrder: 2 },
  { id: "z-3", name: "Sân vườn", sortOrder: 3 },
];

const INITIAL_TABLES: ManagedTable[] = [
  { id: "tb-1", zoneId: "z-1", zoneName: "Tầng 1", name: "Bàn 01", capacity: 4, status: "AVAILABLE", qrToken: "QR-T1-B01-A91" },
  { id: "tb-2", zoneId: "z-1", zoneName: "Tầng 1", name: "Bàn 02", capacity: 4, status: "OCCUPIED", qrToken: "QR-T1-B02-B84" },
  { id: "tb-3", zoneId: "z-1", zoneName: "Tầng 1", name: "Bàn 03", capacity: 2, status: "AVAILABLE", qrToken: "QR-T1-B03-C12" },
  { id: "tb-4", zoneId: "z-1", zoneName: "Tầng 1", name: "Bàn 04", capacity: 6, status: "AVAILABLE", qrToken: "QR-T1-B04-D77" },
  { id: "tb-5", zoneId: "z-1", zoneName: "Tầng 1", name: "Bàn 05", capacity: 4, status: "LOCKED", qrToken: "QR-T1-B05-E05", lockedBy: "Lan (PV)" },
  { id: "tb-6", zoneId: "z-2", zoneName: "Tầng 2", name: "Bàn 06", capacity: 6, status: "RESERVED", qrToken: "QR-T2-B06-F19" },
  { id: "tb-7", zoneId: "z-3", zoneName: "Sân vườn", name: "Sân 01", capacity: 4, status: "AVAILABLE", qrToken: "QR-SV-S01-G42" },
];

/**
 * Figma WEB-05 — Quản lý Khu vực, Sơ đồ Bàn & Mã QR từng bàn (table-service US-26).
 */
export function TableLayoutPage() {
  const { branch } = useActiveBranch();
  const [zones, setZones] = useState<TableZone[]>(INITIAL_ZONES);
  const [tables, setTables] = useState<ManagedTable[]>(INITIAL_TABLES);
  const [activeZoneId, setActiveZoneId] = useState<string>(INITIAL_ZONES[0].id);
  const [selectedTableId, setSelectedTableId] = useState<string>(INITIAL_TABLES[4].id);

  const [showZoneModal, setShowZoneModal] = useState(false);
  const [newZoneName, setNewZoneName] = useState("");
  const [showTableModal, setShowTableModal] = useState(false);
  const [newTableName, setNewTableName] = useState("");
  const [newTableCapacity, setNewTableCapacity] = useState("4");

  const activeZone = zones.find((z) => z.id === activeZoneId) ?? zones[0];
  const zoneTables = tables.filter((t) => t.zoneId === activeZoneId);
  const selectedTable = tables.find((t) => t.id === selectedTableId) ?? zoneTables[0] ?? null;

  async function handleAddZone(e: FormEvent) {
    e.preventDefault();
    if (!newZoneName.trim()) return;
    const created: TableZone = { id: `z-${Date.now()}`, name: newZoneName.trim(), sortOrder: zones.length + 1 };
    setZones((prev) => [...prev, created]);
    setActiveZoneId(created.id);
    setNewZoneName("");
    setShowZoneModal(false);
    try {
      await createZone(created.name);
    } catch {
      // Optimistic
    }
  }

  async function handleAddTable(e: FormEvent) {
    e.preventDefault();
    if (!newTableName.trim()) return;
    const capacity = Math.max(1, Number(newTableCapacity) || 4);
    const created: ManagedTable = {
      id: `tb-${Date.now()}`,
      zoneId: activeZone.id,
      zoneName: activeZone.name,
      name: newTableName.trim(),
      capacity,
      status: "AVAILABLE",
      qrToken: `QR-${branch.branchCode}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
    };
    setTables((prev) => [...prev, created]);
    setSelectedTableId(created.id);
    setNewTableName("");
    setShowTableModal(false);
    try {
      await createTable({ zoneId: activeZone.id, name: created.name, capacity });
    } catch {
      // Optimistic
    }
  }

  async function handleRegenerateQr(table: ManagedTable) {
    const fallbackToken = `QR-${branch.branchCode}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    try {
      const res = await regenerateTableQr(table.id);
      setTables((prev) => prev.map((t) => (t.id === table.id ? { ...t, qrToken: res.qrToken } : t)));
    } catch {
      setTables((prev) => prev.map((t) => (t.id === table.id ? { ...t, qrToken: fallbackToken } : t)));
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Left 2/3: Zone Tabs & Table Grid */}
      <div className="lg:col-span-2 bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Sơ đồ Bố trí Bàn — {activeZone.name} ({zoneTables.length} bàn)
            </h2>
            <p className="text-xs text-slate-500">
              Đồng bộ Realtime qua STOMP <code>/ws/tables</code> &amp; Redis Soft-Lock theo {branch.branchName}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setShowZoneModal(true)}>
              + Thêm khu vực
            </Button>
            <Button size="sm" onClick={() => setShowTableModal(true)}>
              + Thêm bàn mới
            </Button>
          </div>
        </div>

        {/* Zone tabs */}
        <div className="flex flex-wrap gap-2">
          {zones.map((z) => (
            <button
              key={z.id}
              type="button"
              onClick={() => setActiveZoneId(z.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                z.id === activeZoneId
                  ? "bg-[var(--color-bg-primary,#0070f4)] text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {z.name}
            </button>
          ))}
        </div>

        {/* Table cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {zoneTables.map((tb) => {
            const isSelected = selectedTable?.id === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => setSelectedTableId(tb.id)}
                className={`p-4 rounded-[var(--radius-lg,12px)] text-left transition-all flex flex-col gap-2 ${
                  isSelected
                    ? "bg-[var(--color-bg-primary-soft,#eff6ff)] border-2 border-[var(--color-bg-primary,#0070f4)]"
                    : "bg-[var(--color-bg-canvas,#f8fafc)] border border-[var(--color-border-default,#e2e8f0)] hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="font-semibold text-base text-slate-900">{tb.name}</span>
                  <Badge
                    status={
                      isSelected
                        ? "info"
                        : tb.status === "OCCUPIED"
                          ? "success"
                          : tb.status === "LOCKED"
                            ? "warning"
                            : "neutral"
                    }
                  >
                    {isSelected
                      ? "Đang sửa"
                      : tb.status === "OCCUPIED"
                        ? "Đang dùng"
                        : tb.status === "LOCKED"
                          ? "Đang khóa"
                          : "Trống"}
                  </Badge>
                </div>
                <p className="text-xs text-slate-600">
                  {tb.capacity} chỗ • QR OK ({tb.qrToken})
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right 1/3: Table QR Inspector */}
      <div className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-5 h-fit">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">Chi tiết &amp; Mã QR Bàn (US-26)</h3>
          {selectedTable && <Badge status="info">{selectedTable.zoneName}</Badge>}
        </div>

        {selectedTable ? (
          <>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 flex flex-col items-center gap-3 text-center">
              <div className="h-36 w-36 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-inner">
                <QrCode className="w-24 h-24 text-slate-800" />
              </div>
              <div>
                <p className="font-semibold text-slate-900">{selectedTable.name}</p>
                <p className="text-xs font-mono text-slate-500">{selectedTable.qrToken}</p>
              </div>
              <p className="text-xs text-slate-500">
                URL gọi món: <code className="text-blue-600">bfpos.vn/q/{selectedTable.qrToken}</code>
              </p>
            </div>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Sức chứa</span>
                <span className="font-semibold text-slate-900">{selectedTable.capacity} khách</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Soft-Lock Redis</span>
                <span className="font-semibold text-slate-900">
                  {selectedTable.lockedBy ? `Đang giữ bởi ${selectedTable.lockedBy}` : "Không khóa"}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Button variant="secondary" onClick={() => void handleRegenerateQr(selectedTable)} className="w-full">
                <RefreshCw className="w-4 h-4" /> Tạo lại mã QR bảo mật
              </Button>
              <Button variant="ghost" onClick={() => window.print()} className="w-full">
                In tem QR dán bàn
              </Button>
            </div>
          </>
        ) : (
          <p className="text-sm text-slate-500">Chọn một bàn để xem chi tiết và mã QR.</p>
        )}
      </div>

      {/* Add Zone Modal */}
      {showZoneModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleAddZone} className="w-full max-w-sm bg-white rounded-2xl p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">Thêm khu vực mới</h3>
            <Input
              id="zone-name"
              label="Tên khu vực"
              placeholder="Ví dụ: Phòng VIP"
              value={newZoneName}
              onChange={(e) => setNewZoneName(e.target.value)}
              required
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setShowZoneModal(false)}>
                Hủy
              </Button>
              <Button type="submit">Lưu khu vực</Button>
            </div>
          </form>
        </div>
      )}

      {/* Add Table Modal */}
      {showTableModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleAddTable} className="w-full max-w-sm bg-white rounded-2xl p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">Thêm bàn vào {activeZone.name}</h3>
            <Input
              id="tb-name"
              label="Tên bàn"
              placeholder="Ví dụ: Bàn 08"
              value={newTableName}
              onChange={(e) => setNewTableName(e.target.value)}
              required
            />
            <Input
              id="tb-cap"
              label="Số chỗ ngồi"
              type="number"
              min={1}
              value={newTableCapacity}
              onChange={(e) => setNewTableCapacity(e.target.value)}
              required
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setShowTableModal(false)}>
                Hủy
              </Button>
              <Button type="submit">Tạo bàn &amp; Sinh QR</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
