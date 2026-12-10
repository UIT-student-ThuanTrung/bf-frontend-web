import type { ReactNode } from "react";
import { cn } from "@/shared/lib/utils";

export type BadgeStatus = "success" | "warning" | "danger" | "info" | "neutral";

export interface BadgeProps {
  status?: BadgeStatus;
  children: ReactNode;
  className?: string;
}

const STATUS_CLASSES: Record<BadgeStatus, string> = {
  success: "bg-[var(--color-bg-success-soft,#ecfdf5)] text-[var(--color-status-success,#10b981)]",
  warning: "bg-[var(--color-bg-warning-soft,#fffbeb)] text-[var(--color-status-warning,#f59e0b)]",
  danger: "bg-[var(--color-bg-danger-soft,#fef2f2)] text-[var(--color-status-danger,#ef4444)]",
  info: "bg-[var(--color-bg-indigo-soft,#eef2ff)] text-[var(--color-status-info,#4f46e5)]",
  neutral: "bg-[var(--color-bg-subtle,#f1f5f9)] text-[var(--color-text-secondary,#334155)]",
};

export function Badge({ status = "neutral", children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-[var(--radius-full,9999px)] text-xs font-semibold whitespace-nowrap",
        STATUS_CLASSES[status],
        className,
      )}
    >
      {children}
    </span>
  );
}
