import type { BranchShift } from "@/features/pos/api/shift";
import type { Row } from "./sales";

export function comparisonDays(today: string) {
  return Array.from({ length: 9 }, (_, week) =>
    new Date(Date.parse(today) - (1 + 7 * week) * 86400000).toISOString().slice(0, 10));
}

export function cancellationStats(rows: Row[]) {
  const count = (dimension: Row["dimension"]) =>
    rows.reduce((n, row) => row.dimension === dimension ? n + row.units : n, 0);
  const sold = count("ITEM");
  const events = count("CANCEL");
  return { sold, events, rate: sold ? 100 * events / sold : undefined };
}

export function peakStatement(day: string, shifts: BranchShift[]) {
  let peak: BranchShift["statement"];
  for (const { status, statement } of shifts) {
    if (!statement || !["CLOSED", "LOCKED"].includes(status)) continue;
    const date = new Date(Date.parse(statement.countedAt) + 7 * 3600000).toISOString().slice(0, 10);
    if (date === day && (!peak || Math.abs(Number(statement.variance)) > Math.abs(Number(peak.variance)))) {
      peak = statement;
    }
  }
  return peak;
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  return (sorted[middle - 1] + sorted[middle]) / 2;
}

export function assess([current, ...history]: (number | undefined)[]) {
  const sample = history.filter((x): x is number => x !== undefined && Number.isFinite(x));
  const base = { current, count: sample.length, high: false, center: undefined, limit: undefined };
  if (current === undefined || !Number.isFinite(current)) return { ...base, message: "Hôm qua chưa có dữ liệu phù hợp." };
  if (sample.length !== 8) return { ...base, message: "Chưa đủ 8 ngày cùng thứ để so sánh." };
  const center = median(sample);
  const deviation = median(sample.map(x => Math.abs(x - center)));
  if (deviation === 0) return { ...base, center, message: "Dữ liệu cũ ít biến động, chưa thể xác định ngưỡng." };
  const limit = center + 3 * deviation;
  const high = current > limit;
  return { ...base, center, limit, high, message: high ? "Cao bất thường" : "Không vượt ngưỡng." };
}
