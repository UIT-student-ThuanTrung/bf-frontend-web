import { useState, type FormEvent } from "react";
import { apiClient } from "@/shared/api/client";
import type { KitchenStation } from "@/features/kds/api/kds-api";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

const INITIAL_STATIONS: KitchenStation[] = [
  {
    id: "st-hot",
    code: "BEP-NONG",
    name: "Bếp Nóng",
    printerName: "Epson TM-T82 Bếp Nóng (ESC/POS 80mm)",
    fallbackPrinter: "Xprinter Thu ngân #1",
    mappedCategories: ["Món nước", "Cơm & Món mặn"],
    assignedStaff: ["Lê Hoàng Hùng (hung.bep)"],
    online: true,
  },
  {
    id: "st-bar",
    code: "QUAY-BAR",
    name: "Quầy Bar",
    printerName: "Xprinter XP-365B Tem Quầy Bar (TSPL)",
    fallbackPrinter: "Epson TM-T82 Bếp Nóng",
    mappedCategories: ["Cà phê", "Trà trái cây", "Trà sữa"],
    assignedStaff: ["Phạm Thu Trang (trang.bar)"],
    online: true,
  },
];

/**
 * Figma WEB-06 — Cấu hình Khu vực Chế biến, Ánh xạ Món & Phân công Trạm KDS (US-39 / QĐ-11).
 */
export function KitchenStationsPage() {
  const [stations, setStations] = useState<KitchenStation[]>(INITIAL_STATIONS);
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [categoriesText, setCategoriesText] = useState("Bánh ngọt, Salad");
  const [staffText, setStaffText] = useState("Nguyễn Minh Khôi (khoi.bep)");

  async function handleCreateStation(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const created: KitchenStation = {
      id: `st-${Date.now()}`,
      code: (code.trim() || name.trim().toUpperCase().replace(/\s+/g, "-")),
      name: name.trim(),
      printerName: "Epson TM-T82 Dự phòng",
      fallbackPrinter: "Xprinter Thu ngân #1",
      mappedCategories: categoriesText.split(",").map((s) => s.trim()).filter(Boolean),
      assignedStaff: staffText.split(",").map((s) => s.trim()).filter(Boolean),
      online: true,
    };
    setStations((prev) => [...prev, created]);
    setShowModal(false);
    setName("");
    setCode("");
    try {
      await apiClient("/api/v1/kitchen/stations", { method: "POST", body: created });
    } catch {
      // Optimistic
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Cấu hình Khu vực Chế biến &amp; Định tuyến Món Bếp/Bar (US-39)
          </h1>
          <p className="text-sm text-slate-600">
            Tách phiếu đa khu vực, ánh xạ nhóm món và cách ly nhân viên theo trạm bếp (Quy định QĐ-11)
          </p>
        </div>
        <Button onClick={() => setShowModal(true)}>+ Thêm trạm chế biến</Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {stations.map((st) => (
          <div
            key={st.id}
            className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{st.name}</h2>
                <p className="text-xs font-mono text-slate-500">{st.code}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge status="info">QĐ-11 Cách ly trạm</Badge>
                <Badge status={st.online ? "success" : "warning"}>{st.online ? "Heartbeat OK" : "Offline"}</Badge>
              </div>
            </div>

            <div className="space-y-2 text-sm">
              <div>
                <p className="text-xs font-semibold text-slate-500 mb-1">Nhóm món định tuyến (Routing)</p>
                <div className="flex flex-wrap gap-1.5">
                  {st.mappedCategories.map((cat) => (
                    <Badge key={cat} status="neutral">
                      {cat}
                    </Badge>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-500 mb-1">Nhân viên phân công (QĐ-11)</p>
                <div className="flex flex-wrap gap-1.5">
                  {st.assignedStaff.map((staff) => (
                    <Badge key={staff} status="info">
                      {staff}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 text-xs text-slate-600 space-y-1">
                <p>
                  Máy in chính: <strong className="text-slate-900">{st.printerName}</strong>
                </p>
                <p>
                  Máy in dự phòng (Fallback khi KDS mất mạng):{" "}
                  <strong className="text-slate-900">{st.fallbackPrinter}</strong>
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateStation} className="w-full max-w-md bg-white rounded-2xl p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">Thêm trạm chế biến mới (US-39)</h3>
            <Input
              id="st-name"
              label="Tên khu vực chế biến"
              placeholder="Bếp Lạnh / Salad"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Input
              id="st-code"
              label="Mã trạm"
              placeholder="BEP-LANH"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <Input
              id="st-cats"
              label="Nhóm món định tuyến (phân cách dấu phẩy)"
              value={categoriesText}
              onChange={(e) => setCategoriesText(e.target.value)}
            />
            <Input
              id="st-staff"
              label="Nhân viên bếp phân công (QĐ-11)"
              value={staffText}
              onChange={(e) => setStaffText(e.target.value)}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setShowModal(false)}>
                Hủy
              </Button>
              <Button type="submit">Lưu trạm</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
