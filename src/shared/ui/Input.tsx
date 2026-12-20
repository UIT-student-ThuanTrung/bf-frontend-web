import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { RequiredMark } from "@/shared/ui/RequiredMark";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export function Input({ label, error, hint, className, id, type, ...props }: InputProps) {
  const isPassword = type === "password";
  const [showPassword, setShowPassword] = useState(false);
  const resolvedType = isPassword && showPassword ? "text" : type;

  return (
    <div className="space-y-1.5 w-full">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-[var(--color-text-primary,#0f172a)]">
          {label}{props.required && !props.readOnly && <RequiredMark />}
        </label>
      )}
      <div className="relative">
        <input
          id={id}
          type={resolvedType}
          className={cn(
            "w-full px-3.5 py-2.5 text-sm bg-[var(--color-bg-surface,#ffffff)] rounded-[var(--radius-md,8px)] border transition-colors outline-none",
            isPassword && "pr-10",
            error
              ? "border-[var(--color-status-danger,#ef4444)] focus:ring-2 focus:ring-red-200"
              : "border-[var(--color-border-strong,#cbd5e1)] focus:border-[var(--color-bg-primary,#0070f4)] focus:ring-2 focus:ring-blue-100",
            className,
          )}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
            className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-slate-700 transition-colors"
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        )}
      </div>
      {error && <p className="text-xs text-[var(--color-status-danger,#ef4444)]">{error}</p>}
      {!error && hint && <p className="text-xs text-[var(--color-text-muted,#64748b)]">{hint}</p>}
    </div>
  );
}
