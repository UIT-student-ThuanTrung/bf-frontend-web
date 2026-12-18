import { describe, expect, it } from "vitest";
import { previous, sum, workbook } from "./sales";

describe("owner sales", () => {
  it("compares adjacent periods of equal length across leap day", () => {
    expect(previous({ from: "2024-03-01", to: "2024-03-02" }))
      .toEqual({ from: "2024-02-28", to: "2024-02-29" });
  });
  it("does not add payment and day totals twice", () => {
    const row = { label: "cash", detail: "", amount: 100, units: 1 };
    expect(sum([{ ...row, dimension: "DAY" }, { ...row, dimension: "METHOD" }], "DAY")).toBe(100);
  });
  it("keeps text as data and preserves numeric amounts", () => {
    const xml = workbook([["=1+1<&>", 15000]]);
    expect(xml).toContain('ss:Type="String">=1+1&lt;&amp;&gt;</Data>');
    expect(xml).toContain('ss:Type="Number">15000</Data>');
  });
});
