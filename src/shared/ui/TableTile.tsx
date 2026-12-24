import { cn } from "@/shared/lib/utils";
import { Badge } from "@/shared/ui/Badge";

export type TableTileState = "AVAILABLE" | "OCCUPIED" | "BILLING" | "LOCKED" | "RESERVED";

export interface TableTileProps {
  name: string;
  state: TableTileState;
  subtitle: string;
  amountText?: string;
  selected?: boolean;
  onClick?: () => void;
  className?: string;
}

const STATE_CONFIG: Record<
  TableTileState,
  { container: string; badgeStatus: "neutral" | "success" | "warning" | "info"; badgeLabel: string; amountColor: string }
> = {
  AVAILABLE: {
    container: "bg-[var(--color-bg-surface,#ffffff)] border border-[var(--color-border-default,#e2e8f0)] hover:border-slate-300",
    badgeStatus: "neutral",
    badgeLabel: "Trống",
    amountColor: "text-[var(--color-text-muted,#64748b)]",
  },
  OCCUPIED: {
    container: "bg-[var(--color-bg-primary-soft,#eff6ff)] border-2 border-[var(--color-bg-primary,#0070f4)]",
    badgeStatus: "success",
    badgeLabel: "Đang dùng",
    amountColor: "text-[var(--color-bg-primary,#0070f4)]",
  },
  BILLING: {
    container: "bg-orange-50 border-2 border-orange-400",
    badgeStatus: "warning",
    badgeLabel: "Đang thanh toán",
    amountColor: "text-orange-800",
  },
  LOCKED: {
    container: "bg-[var(--color-bg-warning-soft,#fffbeb)] border-2 border-[var(--color-status-warning,#f59e0b)]",
    badgeStatus: "warning",
    badgeLabel: "Đang khóa",
    amountColor: "text-[var(--color-text-muted,#64748b)]",
  },
  RESERVED: {
    container: "bg-[var(--color-bg-indigo-soft,#eef2ff)] border-2 border-[var(--color-status-info,#4f46e5)]",
    badgeStatus: "info",
    badgeLabel: "Đặt trước",
    amountColor: "text-[var(--color-text-muted,#64748b)]",
  },
};

export function TableTile({ name, state, subtitle, amountText = "—", selected, onClick, className }: TableTileProps) {
  const cfg = STATE_CONFIG[state];
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex min-h-[120px] h-full flex-col justify-between gap-2.5 items-start px-4 py-3.5 rounded-[var(--radius-lg,14px)] shadow-sm text-left transition-all w-full",
        cfg.container,
        selected && "ring-2 ring-offset-1 ring-[var(--color-bg-primary,#0070f4)]",
        className,
      )}
    >
      <div className="flex w-full items-start justify-between gap-2">
        <span className="min-w-0 break-words text-base font-bold leading-snug text-[var(--color-text-primary,#0f172a)]">{name}</span>
        <Badge status={cfg.badgeStatus} className="shrink-0 whitespace-nowrap">{cfg.badgeLabel}</Badge>
      </div>
      <div className="w-full space-y-1">
        <p className="m-0 text-xs font-medium text-[var(--color-text-secondary,#475569)] truncate w-full">{subtitle}</p>
        <p className={cn("m-0 text-base font-bold tabular-nums", cfg.amountColor)}>{amountText}</p>
      </div>
    </button>
  );
}
