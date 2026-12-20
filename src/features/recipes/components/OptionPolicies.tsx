import { shortCode } from "@/shared/auth/useStaffNames";
import type { Owner } from "@/features/recipes/api/recipe-api";
import type { LineDraft, PolicyDraft, RuleDraft } from "@/features/recipes/lib/recipe-form";

export function OptionPolicies({ owner, lines, labels, value, change }: { owner: Owner; lines: LineDraft[]; labels: Map<string, string>; value: Record<string, PolicyDraft>; change: (value: Record<string, PolicyDraft>) => void }) {
  function policy(groupId: string, next: PolicyDraft) { change({ ...value, [groupId]: next }); }
  return <section aria-label="Xác nhận tùy chọn"><h3>Ảnh hưởng của tùy chọn</h3><p>Lượng cuối cùng thay thế định lượng nền trước hao hụt/quy đổi; không phải lượng cộng/trừ. Topping có công thức riêng.</p>
    {owner.optionGroups.filter(group => group.options.some(item => !item.topping)).map(group => {
      const draft = value[group.optionGroupId] ?? { impact: "", rules: {} };
      function setRule(itemId: string, rule: RuleDraft) { policy(group.optionGroupId, { ...draft, rules: { ...draft.rules, [itemId]: rule } }); }
      return <fieldset key={group.optionGroupId}><legend>{group.groupName} · {group.groupCode}</legend><label>Ảnh hưởng nhóm {group.groupName}<select value={draft.impact} onChange={e => {
        const impact = e.target.value;
        if (impact === "" || impact === "DISPLAY_ONLY" || impact === "ADJUSTS_BASE") policy(group.optionGroupId, { impact, rules: {} });
      }}><option value="">Chưa xác nhận</option><option value="DISPLAY_ONLY">Chỉ hiển thị, không đổi nguyên liệu</option><option value="ADJUSTS_BASE">Thay đổi định lượng nền</option></select></label>
        {draft.impact === "ADJUSTS_BASE" && group.options.filter(item => !item.topping).map(item => {
          const rule = draft.rules[item.optionItemId] ?? { action: "", replacements: [] };
          return <fieldset key={item.optionItemId}><legend>{item.itemName} · {item.itemCode}</legend><label>Quy tắc {item.itemName}<select value={rule.action} onChange={e => { const action = e.target.value; if (action === "" || action === "NO_CHANGE" || action === "SET_QUANTITIES") setRule(item.optionItemId, { action, replacements: [] }); }}><option value="">Chưa xác nhận</option><option value="NO_CHANGE">Không đổi định lượng</option><option value="SET_QUANTITIES">Nhập lượng cuối cùng</option></select></label>
            {rule.action === "SET_QUANTITIES" && <>{rule.replacements.map((replacement, index) => {
              function update(patch: Partial<typeof replacement>) { setRule(item.optionItemId, { ...rule, replacements: rule.replacements.map(row => row.key === replacement.key ? { ...row, ...patch } : row) }); }
              return <div className="recipe-row" key={replacement.key}><label>Nguyên liệu thay thế {index + 1}<select value={replacement.ingredientId} onChange={e => update({ ingredientId: e.target.value })}><option value="">Chọn từ công thức nền</option>{lines.filter(line => line.ingredientId).map(line => <option key={line.key} value={line.ingredientId}>{labels.get(line.ingredientId) ?? shortCode(line.ingredientId)}</option>)}</select></label><label>Lượng cuối cùng {index + 1}<input inputMode="decimal" value={replacement.quantity} onChange={e => update({ quantity: e.target.value })} /></label><label>Đơn vị thay thế {index + 1}<input maxLength={30} value={replacement.unit} onChange={e => update({ unit: e.target.value })} /></label><button type="button" onClick={() => setRule(item.optionItemId, { ...rule, replacements: rule.replacements.filter(row => row.key !== replacement.key) })}>Xóa lượng thay thế {index + 1}</button></div>;
            })}<button type="button" onClick={() => setRule(item.optionItemId, { ...rule, replacements: [...rule.replacements, { key: crypto.randomUUID(), ingredientId: "", quantity: "", unit: "" }] })}>Thêm lượng cuối cùng cho {item.itemName}</button></>}
          </fieldset>;
        })}
      </fieldset>;
    })}
  </section>;
}
