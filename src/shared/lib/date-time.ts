export function formatDateTime(value?: string | null, includeSeconds = false): string {
  if (!value || !Number.isFinite(Date.parse(value))) return "—";
  const parts = new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit", second: includeSeconds ? "2-digit" : undefined, hour12: false,
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(p => p.type === type)?.value ?? "";
  const seconds = includeSeconds ? `:${part("second")}` : "";
  return `${part("day")}/${part("month")}/${part("year")} ${part("hour")}:${part("minute")}${seconds}`;
}

export function vietnamLocalTimeToIso(value?: string): string | undefined {
  return value ? new Date(value + "+07:00").toISOString() : undefined;
}
