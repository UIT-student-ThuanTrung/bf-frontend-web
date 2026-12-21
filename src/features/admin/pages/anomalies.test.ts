import { expect, it } from "vitest";
import type { BranchShift } from "@/features/pos/api/shift";
import { assess, cancellationStats, comparisonDays, peakStatement } from "./anomalies";

it("compares yesterday only with the previous eight matching weekdays across years", () => {
  const days = comparisonDays("2027-01-01");
  expect(days).toHaveLength(9);
  expect(days[0]).toBe("2026-12-31");
  expect(days[8]).toBe("2026-11-05");
});

it("uses a robust threshold, excludes the target and requires a strict excess", () => {
  const history = [1, 2, 3, 4, 5, 6, 7, 500];
  expect(assess([10.5, ...history])).toMatchObject({ center: 4.5, limit: 10.5, high: false });
  expect(assess([11, ...history]).high).toBe(true);
});

it("withholds alerts for missing observations and zero dispersion", () => {
  expect(assess([100, ...Array(8).fill(0)]).high).toBe(false);
  expect(assess([100, undefined, 0, 1, 2, 3, 4, 5, 6])).toMatchObject({ high: false, count: 7 });
  expect(assess([undefined, 0, 1, 2, 3, 4, 5, 6, 7]).high).toBe(false);
});

it("counts cancellation events per 100 sold units without double counting categories", () => {
  const item = { label: "", detail: "", units: 40, amount: 100, dimension: "ITEM" } as const;
  expect(cancellationStats([]).rate).toBeUndefined();
  expect(cancellationStats([item]).rate).toBe(0);
  expect(cancellationStats([item, { ...item, dimension: "CATEGORY" }, { ...item, dimension: "CANCEL", units: 2 }])).toEqual({ sold: 40, events: 2, rate: 5 });
});

it("uses the maximum magnitude on the local count date only for final shifts", () => {
  const shift = (status: string, variance: string, countedAt = "2026-12-20T17:00:00Z") =>
    ({ status, statement: { variance, countedAt } }) as BranchShift;
  expect(peakStatement("2026-12-21", [shift("CLOSED", "10"), shift("LOCKED", "-70"),
    shift("VARIANCE_REVIEW", "101"), shift("CLOSED", "90", "2026-12-20T16:59:59Z")])?.variance).toBe("-70");
  expect(peakStatement("2026-12-21", [])).toBeUndefined();
});
