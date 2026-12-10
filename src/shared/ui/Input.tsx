import type { InputHTMLAttributes } from "react";
import { cn } from "@/shared/lib/utils";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export function Input({ label, error, hint, className, id, ...props }: InputProps) {
  return (
    <div className="space-y-1.5 w-full">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-[var(--color-text-primary,#0f172a)]">
          {label}
        </label>
      )}
      <input
        id={id}
        className={cn(
          "w-full px-3.5 py-2.5 text-sm bg-[var(--color-bg-surface,#ffffff)] rounded-[var(--radius-md,8px)] border transition-colors outline-none",
          error
            ? "border-[var(--color-status-danger,#ef4444)] focus:ring-2 focus:ring-red-200"
            : "border-[var(--color-border-strong,#cbd5e1)] focus:border-[var(--color-bg-primary,#0070f4)] focus:ring-2 focus:ring-blue-100",
          className,
        )}
        {...props}
      />
      {error && <p className="text-xs text-[var(--color-status-danger,#ef4444)]">{error}</p>}
      {!error && hint && <p className="text-xs text-[var(--color-text-muted,#64748b)]">{hint}</p>}
    </div>
  );
}
