import { useState } from "react";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";

export interface PosPinLockModalProps {
  open: boolean;
  branchLabel: string;
  onUnlock: (pin: string) => Promise<boolean> | boolean;
  onLogout: () => void;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "Xóa", "0", "✓"] as const;

/**
 * Figma AUTH-03 — Khóa màn hình POS bằng mã PIN (US-21 • Chuyển nhân viên nhanh).
 */
export function PosPinLockModal({ open, branchLabel, onUnlock, onLogout }: PosPinLockModalProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleKey(key: (typeof KEYS)[number]) {
    setError(null);
    if (key === "Xóa") {
      setPin((prev) => prev.slice(0, -1));
      return;
    }
    if (key === "✓") {
      if (pin.length < 4) {
        setError("Vui lòng nhập đủ 4–6 chữ số PIN.");
        return;
      }
      const ok = await onUnlock(pin);
      if (ok) {
        setPin("");
      } else {
        setError("Mã PIN không hợp lệ.");
        setPin("");
      }
      return;
    }
    if (pin.length < 6) {
      setPin((prev) => prev + key);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-[390px] bg-white border-2 border-[var(--color-border-strong,#cbd5e1)] rounded-[var(--radius-xl,16px)] px-6 pt-10 pb-8 flex flex-col items-center gap-5 shadow-2xl">
        <Badge status="info">US-21 • Chuyển nhân viên nhanh</Badge>
        <div className="text-center space-y-1">
          <h2 className="text-xl font-semibold text-slate-900">Nhập mã PIN nhân viên</h2>
          <p className="text-sm text-slate-500">{branchLabel}</p>
        </div>

        {/* 6 PIN dots */}
        <div className="flex items-center gap-3 py-1" aria-label={`Đã nhập ${pin.length} ký tự`}>
          {Array.from({ length: 6 }).map((_, idx) => (
            <span
              key={idx}
              className={`h-4 w-4 rounded-full border transition-colors ${
                idx < pin.length
                  ? "bg-[var(--color-bg-primary,#0070f4)] border-[var(--color-bg-primary,#0070f4)]"
                  : "bg-slate-100 border-slate-300"
              }`}
            />
          ))}
        </div>

        {error && <p className="text-xs text-red-600">{error}</p>}

        {/* Numeric keypad */}
        <div className="grid grid-cols-3 gap-3.5 w-[290px]">
          {KEYS.map((key) => {
            const isSubmit = key === "✓";
            return (
              <button
                key={key}
                type="button"
                onClick={() => void handleKey(key)}
                className={`h-[68px] rounded-[var(--radius-lg,12px)] text-xl font-semibold transition-colors ${
                  isSubmit
                    ? "bg-[var(--color-bg-primary,#0070f4)] text-white hover:bg-[var(--color-bg-primary-hover,#005cd1)]"
                    : "bg-[var(--color-bg-canvas,#f8fafc)] border border-[var(--color-border-default,#e2e8f0)] text-slate-900 hover:bg-slate-100"
                }`}
              >
                {key}
              </button>
            );
          })}
        </div>

        <Button variant="ghost" onClick={onLogout} className="w-full">
          Đăng xuất tài khoản chi nhánh
        </Button>
      </div>
    </div>
  );
}
