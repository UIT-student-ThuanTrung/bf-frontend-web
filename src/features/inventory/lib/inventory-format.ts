import { ApiError } from "@/shared/api/client";

export function decimalInput(value: string, integer: number, fraction: number, positive = false): number {
  const pattern = new RegExp(`^(?:0|[1-9]\\d{0,${integer - 1}})(?:\\.\\d{1,${fraction}})?$`);
  if (!pattern.test(value) || !Number.isFinite(Number(value)) || (positive && Number(value) <= 0)) throw new ApiError(`Nhập số ${positive ? "lớn hơn 0" : "không âm"}, tối đa ${integer} chữ số nguyên và ${fraction} chữ số thập phân.`, 400);
  return Number(value);
}
export const formatQuantity = (value: number) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 }).format(value);
export const formatFactor = (value: number) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 4 }).format(value);
export const formatCost = (value: number | null) => value === null ? "Chưa xác định" : new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value) + " đ";
export function branchDate(value: string, timezone: string): string {
  const parts = new Intl.DateTimeFormat("vi-VN", { timeZone: timezone, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(row => row.type === type)?.value ?? "";
  return `${part("day")}/${part("month")}/${part("year")} ${part("hour")}:${part("minute")}`;
}
function localParts(time: number, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date(time));
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find(p => p.type === type)?.value);
  return Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second"));
}
export function branchLocalToUtc(value: string, timezone: string): string | undefined {
  if (!value) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new ApiError("Ngày giờ không hợp lệ.", 400);
  const local = Date.parse(value + ":00Z");
  if (!Number.isFinite(local) || new Date(local).toISOString().slice(0, 16) !== value) throw new ApiError("Ngày giờ không hợp lệ.", 400);
  const candidates = new Set<number>();
  // Thời điểm DST không tồn tại hoặc mơ hồ bị từ chối, không tự chọn chính sách ngày nghiệp vụ.
  for (let hours = -36; hours <= 36; hours += 6) {
    const probe = local + hours * 3600000;
    const instant = local - (localParts(probe, timezone) - probe);
    if (localParts(instant, timezone) === local) candidates.add(instant);
  }
  if (candidates.size !== 1) throw new ApiError("Thời điểm không xác định duy nhất trong múi giờ chi nhánh. Hãy chọn thời điểm khác.", 400);
  return new Date([...candidates][0]).toISOString();
}
export function movementRange(fromValue: string, toValue: string, timezone: string) {
  const from = branchLocalToUtc(fromValue, timezone); const to = branchLocalToUtc(toValue, timezone);
  if (from && to && from >= to) throw new ApiError("Thời điểm bắt đầu phải trước thời điểm kết thúc.", 400);
  return { from, to };
}
export function safeFilename(disposition: string | null, fallback: string): string {
  let name = disposition?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if (name) { try { name = decodeURIComponent(name); } catch { name = undefined; } }
  name ??= disposition?.match(/filename="([^"]+)"/i)?.[1];
  name ??= disposition?.match(/filename=([^;]+)/i)?.[1]?.trim();
  const safe = name?.replace(/[^\p{L}\p{N} ._-]/gu, "_").replace(/^\.+/, "").slice(0, 160);
  return safe?.toLowerCase().endsWith(".xlsx") ? safe : fallback;
}
