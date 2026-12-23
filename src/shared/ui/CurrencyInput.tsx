import type { InputHTMLAttributes } from "react";

export function formatCurrencyInput(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "";
  const numeric = typeof value === "number" ? value : parseCurrencyInput(value);
  if (!Number.isFinite(numeric)) return "";
  const rounded = Math.max(0, Math.trunc(numeric));
  return rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function parseCurrencyInput(raw: string): number {
  const digits = raw.replace(/[^0-9]/g, "");
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export interface CurrencyInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange"> {
  value: number | string | null | undefined;
  onValueChange: (value: number) => void;
  onTextChange?: (rawDigits: string) => void;
  allowEmpty?: boolean;
  suffix?: string;
  hideSuffix?: boolean;
  maxValue?: number;
  wrapperClassName?: string;
}

export function CurrencyInput({
  value,
  onValueChange,
  onTextChange,
  allowEmpty = false,
  suffix = "đ",
  hideSuffix = false,
  maxValue = 99999999999999,
  className = "",
  wrapperClassName = "",
  placeholder = "0",
  ...rest
}: CurrencyInputProps) {
  const isBlank =
    value === "" || value === null || value === undefined || (typeof value === "number" && Number.isNaN(value));
  const formatted = isBlank ? "" : formatCurrencyInput(value);

  return (
    <div className={`relative flex items-center ${wrapperClassName}`.trim()}>
      <input
        {...rest}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={placeholder}
        value={formatted}
        onChange={(event) => {
          const digits = event.target.value.replace(/[^0-9]/g, "");
          if (onTextChange) {
            onTextChange(digits);
          }
          if (!digits) {
            onValueChange(allowEmpty ? Number.NaN : 0);
            return;
          }
          const parsed = Number.parseInt(digits, 10);
          if (!Number.isFinite(parsed)) return;
          onValueChange(Math.min(parsed, maxValue));
        }}
        className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-right font-medium tabular-nums text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100 disabled:text-slate-500 ${
          !hideSuffix && suffix ? "pr-8" : ""
        } ${className}`.trim()}
      />
      {!hideSuffix && suffix && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-3 select-none text-xs font-semibold text-slate-400"
        >
          {suffix}
        </span>
      )}
    </div>
  );
}
