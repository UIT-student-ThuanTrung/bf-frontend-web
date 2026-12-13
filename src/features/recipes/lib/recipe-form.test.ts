import { describe, expect, it } from "vitest";
import { ownerSchema } from "@/features/recipes/api/recipe-api";
import { blankLine, buildPublish, decimal, effectiveAt } from "@/features/recipes/lib/recipe-form";
import { graph, material, groupId, lessId } from "@/test/recipe-fixtures";
const owner = ownerSchema.parse(graph);
const line = () => ({ ...blankLine(), ingredientId: material.ingredientId, quantity: "30", unit: "g", wastePct: "10" });
describe("US06 final-quantity draft validation", () => {
  it("blank draft has no invented quantity/waste/unit or confirmation", () => { expect(blankLine()).toMatchObject({ quantity: "", unit: "", wastePct: "", customFactor: "" }); expect(() => buildPublish([line()], {}, owner, [material], "")).toThrow(/Xác nhận/); });
  it.each(["", "-1", "0", "0.0001", "1e3", "1,5", "9999999999", "Infinity", " 2 "])("rejects invalid base quantity %s", value => { expect(() => decimal(value, "Lượng", 3, 9)).toThrow(); });
  it("preserves explicit zero final replacement and independent waste; no delta/percentage inferred", () => {
    const body = buildPublish([line()], { [groupId]: { impact: "ADJUSTS_BASE", rules: { [lessId]: { action: "SET_QUANTITIES", replacements: [{ key: "r", ingredientId: material.ingredientId, quantity: "0", unit: "g" }] } } } }, owner, [material], "");
    expect(body.optionPolicies?.[0]?.options?.[0]?.replacements?.[0]?.quantity).toBe(0); expect(body.lines?.[0]).toMatchObject({ quantity: 30, wastePct: 10 }); expect(body.effectiveFrom).toBeUndefined();
  });
  it("DISPLAY_ONLY is explicit and does not fabricate normal-option or topping recipes", () => { expect(buildPublish([line()], { [groupId]: { impact: "DISPLAY_ONLY", rules: {} } }, owner, [material], "").optionPolicies).toEqual([{ optionGroupId: groupId, impact: "DISPLAY_ONLY", options: [] }]); });
  it("ADJUSTS_BASE requires every normal option, ignores topping rules", () => { expect(() => buildPublish([line()], { [groupId]: { impact: "ADJUSTS_BASE", rules: {} } }, owner, [material], "")).toThrow(/Ít đường/); });
  it("rejects duplicate/inactive/non-RAW materials, bad waste and tiny custom factor", () => {
    const policies = { [groupId]: { impact: "DISPLAY_ONLY" as const, rules: {} } };
    for (const lines of [[line(), line()], [{ ...line(), wastePct: "100.01" }], [{ ...line(), customFactor: "0.00001" }]]) expect(() => buildPublish(lines, policies, owner, [material], "")).toThrow();
    expect(() => buildPublish([line()], policies, owner, [{ ...material, isActive: false }], "")).toThrow();
    expect(() => buildPublish([line()], policies, owner, [{ ...material, kind: "SEMI_FINISHED" }], "")).toThrow();
  });
  it("uses explicit Vietnam time and rejects impossible calendar dates", () => { expect(effectiveAt("2026-12-13T08:30")).toBe("2026-12-13T01:30:00.000Z"); expect(() => effectiveAt("2026-02-30T08:30")).toThrow(); });
});
