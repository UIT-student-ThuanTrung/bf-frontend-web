import type { Material, Owner, Policy, Publish } from "@/features/recipes/api/recipe-api";

export interface LineDraft { key: string; ingredientId: string; quantity: string; unit: string; wastePct: string; customFactor: string }
export interface RuleDraft { action: "" | "NO_CHANGE" | "SET_QUANTITIES"; replacements: { key: string; ingredientId: string; quantity: string; unit: string }[] }
export interface PolicyDraft { impact: "" | "DISPLAY_ONLY" | "ADJUSTS_BASE"; rules: Record<string, RuleDraft> }
export const blankLine = (): LineDraft => ({ key: crypto.randomUUID(), ingredientId: "", quantity: "", unit: "", wastePct: "", customFactor: "" });
export function decimal(value: string, label: string, fraction: number, digits: number, zero = false) {
  if (!new RegExp(`^(?:0|[1-9]\\d{0,${digits - 1}})(?:\\.\\d{1,${fraction}})?$`).test(value)) throw new Error(`${label}: nhập số với tối đa ${fraction} chữ số thập phân.`);
  const number = Number(value);
  if (!Number.isFinite(number) || (zero ? number < 0 : number <= 0)) throw new Error(`${label}: giá trị ${zero ? "không âm" : "phải lớn hơn0"}.`);
  return number;
}
export function effectiveAt(local: string): string | undefined {
  if (!local) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) throw new Error("Ngày hiệu lực không hợp lệ.");
  const iso = new Date(local + ":00+07:00");
  if (!Number.isFinite(iso.getTime()) || new Date(iso.getTime() + 7 * 3600000).toISOString().slice(0, 16) !== local) throw new Error("Ngày hiệu lực không hợp lệ.");
  return iso.toISOString();
}
export function buildPublish(lines: LineDraft[], policies: Record<string, PolicyDraft>, owner: Owner, materials: Material[], effective: string): Publish {
  if (!lines.length) throw new Error("Cần ít nhất một nguyên liệu.");
  const seen = new Set<string>();
  const entries = lines.map(line => {
    const material = materials.find(item => item.ingredientId === line.ingredientId && item.isActive && item.kind === "RAW");
    if (!material || seen.has(line.ingredientId)) throw new Error("Chọn nguyên liệu RAW đang hoạt động, không trùng lặp.");
    seen.add(line.ingredientId);
    const quantity = decimal(line.quantity, "Định lượng", 3, 9); const wastePct = decimal(line.wastePct, "Hao hụt", 2, 3, true);
    if (wastePct > 100 || !line.unit.trim() || line.unit.trim().length > 30) throw new Error("Kiểm tra đơn vị và hao hụt0–100%.");
    return { ingredientId: line.ingredientId, quantity, unit: line.unit.trim(), wastePct, ...(line.customFactor ? { customFactor: decimal(line.customFactor, "Hệ số quy đổi", 4, 8) } : {}) };
  });
  const optionPolicies: Policy[] = owner.optionGroups.filter(group => group.options.some(item => !item.topping)).map(group => {
    const policy = policies[group.optionGroupId];
    if (!policy?.impact) throw new Error(`Xác nhận ảnh hưởng của nhóm ${group.groupName}.`);
    if (policy.impact === "DISPLAY_ONLY") return { optionGroupId: group.optionGroupId, impact: policy.impact, options: [] };
    const options = group.options.filter(item => !item.topping).map(item => {
      const rule = policy.rules[item.optionItemId];
      if (!rule?.action) throw new Error(`Xác nhận định lượng của ${item.itemName}.`);
      const targets = new Set<string>();
      if (rule.action === "SET_QUANTITIES" && !rule.replacements.length) throw new Error(`Nhập lượng cuối cùng cho ${item.itemName}.`);
      const replacements = rule.action === "NO_CHANGE" ? [] : rule.replacements.map(value => {
        if (!seen.has(value.ingredientId) || targets.has(value.ingredientId) || !value.unit.trim() || value.unit.trim().length > 30) throw new Error("Lượng thay thế phải trỏ vào nguyên liệu nền, không trùng lặp.");
        targets.add(value.ingredientId); return { ingredientId: value.ingredientId, quantity: decimal(value.quantity, "Lượng cuối cùng", 3, 9, true), unit: value.unit.trim() };
      });
      return { optionItemId: item.optionItemId, action: rule.action, replacements };
    });
    return { optionGroupId: group.optionGroupId, impact: policy.impact, options };
  });
  return { lines: entries, optionPolicies, effectiveFrom: effectiveAt(effective) };
}
