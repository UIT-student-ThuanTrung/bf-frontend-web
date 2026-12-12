import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { QrCode, RefreshCw, Trash2 } from "lucide-react";
import {
  createArea,
  createTable,
  deleteTable,
  getTableOverview,
  getTableQr,
  type DiningTableResponse,
} from "@/features/tables/api/table-api";
import { ApiError } from "@/shared/api/client";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

function makeCode(name: string, prefix: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toUpperCase();
  return `${prefix}-${slug || Date.now().toString().slice(-4)}`.slice(0, 30);
}

/**
 * Figma WEB-05 — Quản lý Khu vực, Sơ đồ Bàn & Mã QR từng bàn (US-26), nối trực tiếp table-service.
 */
export function TableLayoutPage() {
  const queryClient = useQueryClient();
  const { branch } = useActiveBranch();

  const [activeAreaId, setActiveAreaId] = useState<string>("");
  const [selectedTableId, setSelectedTableId] = useState<string>("");
  const [pageError, setPageError] = useState<string | null>(null);

  const [showAreaModal, setShowAreaModal] = useState(false);
  const [newAreaCode, setNewAreaCode] = useState("");
  const [newAreaName, setNewAreaName] = useState("");

  const [showTableModal, setShowTableModal] = useState(false);
  const [newTableCode, setNewTableCode] = useState("");
  const [newTableName, setNewTableName] = useState("");
  const [newTableCapacity, setNewTableCapacity] = useState("4");

  const overviewQuery = useQuery({
    queryKey: ["tables", "overview", branch?.branchId],
    queryFn: () => getTableOverview(branch?.branchId),
  });

  const areas = overviewQuery.data?.areas ?? [];
  const activeArea = areas.find((a) => a.id === activeAreaId) ?? areas[0] ?? null;
  const areaTables: DiningTableResponse[] = activeArea?.tables ?? [];
  const selectedTable = areaTables.find((t) => t.id === selectedTableId) ?? areaTables[0] ?? null;

  const qrQuery = useQuery({
    queryKey: ["tables", "qr", selectedTable?.id],
    queryFn: () => getTableQr(selectedTable!.id, branch?.branchId),
    enabled: Boolean(selectedTable?.id),
    retry: false,
  });

  const createAreaMut = useMutation({
    mutationFn: () =>
      createArea(
        {
          areaCode: (newAreaCode.trim() || makeCode(newAreaName, "KV")).toUpperCase(),
          areaName: newAreaName.trim(),
          sortOrder: areas.length + 1,
        },
        branch?.branchId,
      ),
    onSuccess: (created) => {
      setActiveAreaId(created.id);
      setNewAreaCode("");
      setNewAreaName("");
      setShowAreaModal(false);
      setPageError(null);
      void queryClient.invalidateQueries({ queryKey: ["tables", "overview"] });
    },
    onError: (err) => setPageError(err instanceof ApiError ? err.message : "Không thể tạo khu vực."),
  });

  const createTableMut = useMutation({
    mutationFn: () =>
      createTable(
        {
          areaId: activeArea!.id,
          tableCode: (newTableCode.trim() || makeCode(newTableName, "TB")).toUpperCase(),
          tableName: newTableName.trim(),
          capacity: Math.max(1, Number(newTableCapacity) || 4),
          posX: 0,
          posY: 0,
        },
        branch?.branchId,
      ),
    onSuccess: (created) => {
      setSelectedTableId(created.id);
      setNewTableCode("");
      setNewTableName("");
      setShowTableModal(false);
      setPageError(null);
      void queryClient.invalidateQueries({ queryKey: ["tables", "overview"] });
    },
    onError: (err) => setPageError(err instanceof ApiError ? err.message : "Không thể tạo bàn."),
  });

  const deleteTableMut = useMutation({
    mutationFn: (id: string) => deleteTable(id, branch?.branchId),
    onSuccess: () => {
      setSelectedTableId("");
      setPageError(null);
      void queryClient.invalidateQueries({ queryKey: ["tables", "overview"] });
    },
    onError: (err) => setPageError(err instanceof ApiError ? err.message : "Không thể xóa bàn."),
  });

  function handleAddArea(e: FormEvent) {
    e.preventDefault();
    if (!newAreaName.trim()) return;
    createAreaMut.mutate();
  }

  function handleAddTable(e: FormEvent) {
    e.preventDefault();
    if (!newTableName.trim() || !activeArea) return;
    createTableMut.mutate();
  }

  return (
    <div className="space-y-4">
      {pageError && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-medium px-4 py-3 rounded-xl">
          {pageError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2/3: Area Tabs & Table Grid */}
        <div className="lg:col-span-2 bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Sơ đồ Bố trí Bàn {activeArea ? `— ${activeArea.areaName} (${areaTables.length} bàn)` : "(Chưa có khu vực)"}
              </h2>
              <p className="text-xs text-slate-500">
                API: <code>GET /api/v1/tables/overview</code> • <code>POST /api/v1/areas</code> •{" "}
                <code>POST /api/v1/tables</code>
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setShowAreaModal(true)}>
                + Thêm khu vực
              </Button>
              <Button size="sm" onClick={() => setShowTableModal(true)} disabled={!activeArea}>
                + Thêm bàn mới
              </Button>
            </div>
          </div>

          {/* Area tabs */}
          <div className="flex flex-wrap gap-2">
            {areas.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setActiveAreaId(a.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                  a.id === activeArea?.id
                    ? "bg-[var(--color-bg-primary,#0070f4)] text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {a.areaName} ({a.tables?.length ?? a.totalCount ?? 0})
              </button>
            ))}
          </div>

          {overviewQuery.isLoading ? (
            <p className="text-sm text-slate-500 py-8 text-center">Đang tải sơ đồ khu vực &amp; bàn...</p>
          ) : areaTables.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-200 rounded-xl space-y-1">
              <p className="text-sm font-medium text-slate-700">
                {activeArea ? `Khu vực "${activeArea.areaName}" chưa có bàn nào.` : "Chưa có khu vực bàn ăn nào."}
              </p>
              <p className="text-xs text-slate-500">Hãy bấm &ldquo;+ Thêm khu vực&rdquo; rồi &ldquo;+ Thêm bàn mới&rdquo;.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {areaTables.map((tb) => {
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
                      <span className="font-semibold text-base text-slate-900">{tb.tableName}</span>
                      <Badge
                        status={
                          tb.isLocked
                            ? "warning"
                            : tb.status === "OCCUPIED"
                              ? "success"
                              : tb.status === "RESERVED"
                                ? "info"
                                : "neutral"
                        }
                      >
                        {tb.isLocked ? "Đang khóa" : tb.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-600">
                      {tb.tableCode} • {tb.capacity} chỗ
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right 1/3: Table QR Inspector */}
        <div className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-5 h-fit">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">Chi tiết &amp; Mã QR Bàn (US-26)</h3>
            {selectedTable && <Badge status="info">{selectedTable.areaName}</Badge>}
          </div>

          {selectedTable ? (
            <>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 flex flex-col items-center gap-3 text-center">
                <div className="h-36 w-36 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-inner">
                  <QrCode className="w-24 h-24 text-slate-800" />
                </div>
                <div>
                  <p className="font-semibold text-slate-900">{selectedTable.tableName}</p>
                  <p className="text-xs font-mono text-slate-500">{selectedTable.tableCode}</p>
                </div>
                {qrQuery.data ? (
                  <p className="text-xs text-slate-600 break-all">
                    QR URL: <code className="text-blue-600">{qrQuery.data.qrUrl}</code>
                  </p>
                ) : (
                  <p className="text-xs text-slate-400">
                    {qrQuery.isLoading ? "Đang tải mã QR..." : "Bấm tải lại mã QR từ table-service."}
                  </p>
                )}
              </div>

              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Sức chứa</span>
                  <span className="font-semibold text-slate-900">{selectedTable.capacity} khách</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Soft-Lock Redis</span>
                  <span className="font-semibold text-slate-900">
                    {selectedTable.isLocked ? `Đang giữ bởi ${selectedTable.lockedBy ?? "nhân viên"}` : "Không khóa"}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <Button variant="secondary" onClick={() => void qrQuery.refetch()} className="w-full">
                  <RefreshCw className="w-4 h-4" /> Tải mã QR (GET /tables/&#123;id&#125;/qr)
                </Button>
                <Button variant="ghost" onClick={() => window.print()} className="w-full">
                  In tem QR dán bàn
                </Button>
                <Button
                  variant="danger"
                  disabled={deleteTableMut.isPending}
                  onClick={() => deleteTableMut.mutate(selectedTable.id)}
                  className="w-full"
                >
                  <Trash2 className="w-4 h-4" /> Xóa bàn
                </Button>
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500">Chọn một bàn để xem chi tiết và mã QR.</p>
          )}
        </div>
      </div>

      {/* Add Area Modal */}
      {showAreaModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleAddArea} className="w-full max-w-sm bg-white rounded-2xl p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">Thêm khu vực mới (POST /api/v1/areas)</h3>
            <Input
              id="area-name"
              label="Tên khu vực"
              placeholder="Ví dụ: Tầng 1"
              value={newAreaName}
              onChange={(e) => setNewAreaName(e.target.value)}
              required
            />
            <Input
              id="area-code"
              label="Mã khu vực (tùy chọn)"
              placeholder="KV-TANG1"
              value={newAreaCode}
              onChange={(e) => setNewAreaCode(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setShowAreaModal(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={createAreaMut.isPending}>
                {createAreaMut.isPending ? "Đang lưu..." : "Lưu khu vực"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Add Table Modal */}
      {showTableModal && activeArea && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleAddTable} className="w-full max-w-sm bg-white rounded-2xl p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">Thêm bàn vào {activeArea.areaName}</h3>
            <Input
              id="tb-name"
              label="Tên bàn"
              placeholder="Ví dụ: Bàn 01"
              value={newTableName}
              onChange={(e) => setNewTableName(e.target.value)}
              required
            />
            <Input
              id="tb-code"
              label="Mã bàn (tùy chọn)"
              placeholder="TB-01"
              value={newTableCode}
              onChange={(e) => setNewTableCode(e.target.value)}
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
              <Button type="submit" disabled={createTableMut.isPending}>
                {createTableMut.isPending ? "Đang tạo..." : "Tạo bàn"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
