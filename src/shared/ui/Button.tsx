import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/shared/lib/utils";

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--color-bg-primary,#0070f4)] text-[var(--color-text-on-primary,#ffffff)] hover:bg-[var(--color-bg-primary-hover,#005cd1)] disabled:opacity-50",
  secondary:
    "bg-[var(--color-bg-surface,#ffffff)] text-[var(--color-text-primary,#0f172a)] border border-[var(--color-border-strong,#cbd5e1)] hover:bg-slate-50 disabled:opacity-50",
  danger:
    "bg-[var(--color-status-danger,#ef4444)] text-[var(--color-text-on-primary,#ffffff)] hover:bg-red-600 disabled:opacity-50",
  ghost:
    "bg-[var(--color-bg-primary-soft,#eff6ff)] text-[var(--color-bg-primary,#0070f4)] hover:bg-blue-100 disabled:opacity-50",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "px-3 py-1.5 text-xs",
  md: "px-4 py-2.5 text-sm",
  lg: "px-5 py-3 text-base",
};

export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex items-center justify-center gap-2 font-semibold rounded-[var(--radius-md,8px)] transition-colors cursor-pointer disabled:cursor-not-allowed",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    />
  );
}
