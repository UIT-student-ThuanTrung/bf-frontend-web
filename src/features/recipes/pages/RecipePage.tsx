import { IngredientSearch, useIngredientMatches, useIngredientSearch } from "@/features/inventory/components/IngredientSearch";
import { MessageBox } from "@/shared/ui/MessageBox";
import { shortCode } from "@/shared/auth/useStaffNames";
import { businessLabel } from "@/shared/lib/business-labels";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/shared/auth/useSession";
import { getSessionEpoch } from "@/shared/auth/session";
import { ApiError } from "@/shared/api/client";
import { useAction } from "@/shared/lib/use-action";
import { Dialog } from "@/shared/ui/Dialog";
import { ReadError, Pagination } from "@/shared/ui/ReadFeedback";
import * as api from "@/features/recipes/api/recipe-api";
import { blankLine, buildPublish, effectiveAt, type LineDraft, type PolicyDraft } from "@/features/recipes/lib/recipe-form";
import { beginPublish, definiteRejection, finishPublish, pendingPublish } from "@/features/recipes/lib/publish-attempts";
import { OptionPolicies } from "@/features/recipes/components/OptionPolicies";
import "@/features/recipes/recipes.css";

export function RecipePage() {
  const session = useSession(); const epoch = getSessionEpoch();
  const key = ["recipes", session?.claims.tenantId ?? "", session?.claims.branchId ?? "", session?.claims.subject ?? "", epoch];
  if (!session) return null;
  return <div className="cp4-screen recipe-screen">
    <div className="recipe-header">
      <div>
        <h1>Định lượng Size/Topping</h1>
        <p style={{ color: "#64748b", fontSize: 13, marginTop: 4 }}>Công thức dùng chung trong gian hàng; dự toán không giữ hoặc ghi tồn kho.</p>
      </div>
      <span className="recipe-store-pill">Gian hàng: {session.tenantName ?? session.profile?.tenantName ?? "Gian hàng hiện tại"}</span>
    </div>
    <RecipeWorkspace key={epoch} scope={key} />
  </div>;
}
function RecipeWorkspace({ scope }: { scope: (string | number)[] }) {
  const [productId, setProductId] = useState(""); const [variantId, setVariantId] = useState(""); const [toppingId, setToppingId] = useState("");
  const [search, setSearch] = useState(""); const [page, setPage] = useState(0);
  const products = useQuery({ queryKey: [...scope, "products"], queryFn: ({ signal }) => api.products(signal), retry: false });
  const materials = useQuery({ queryKey: [...scope, "materials"], queryFn: ({ signal }) => api.materials(signal), retry: false });
  const graph = useQuery({ queryKey: [...scope, "owner", variantId], enabled: !!variantId, queryFn: ({ signal }) => api.owner({ ownerType: "PRODUCT_VARIANT", ownerId: variantId }, signal), retry: false });
  const visible = (products.data ?? []).filter(row => !row.isTopping && row.status === "ACTIVE" && `${row.productName} ${row.productCode}`.toLocaleLowerCase("vi").includes(search.toLocaleLowerCase("vi")));
  const selected = products.data?.find(row => row.id === productId);
  const toppings = graph.data?.optionGroups.flatMap(group => group.options.filter(item => item.topping)) ?? [];
  const target: api.Target = toppingId ? { ownerType: "OPTION_ITEM", ownerId: toppingId } : { ownerType: "PRODUCT_VARIANT", ownerId: variantId };
  return <main className="recipe-layout">
    <aside className="recipe-sidebar-card" aria-label="Chọn món và kích cỡ">
      <h2 style={{ margin: 0, fontSize: 16 }}>Chọn đối tượng định lượng</h2>
      <label>Tìm món<input placeholder="Nhập tên hoặc mã món…" value={search} onChange={e => { setSearch(e.target.value); setPage(0); setProductId(""); setVariantId(""); setToppingId(""); }} /></label>
      {products.isPending && <p role="status">Đang tải danh mục…</p>}{products.isError && <ReadError error={products.error} retry={() => void products.refetch()} busy={products.isFetching} />}
      {products.data && <>
        <label>Món<select value={productId} onChange={e => { setProductId(e.target.value); setVariantId(""); setToppingId(""); }}><option value="">Chọn món</option>{visible.slice(page * 20, (page + 1) * 20).map(row => <option key={row.id} value={row.id}>{row.productName} · {row.productCode}</option>)}</select></label>
        <Pagination page={page} total={visible.length} totalPages={Math.max(1, Math.ceil(visible.length / 20))} last={(page + 1) * 20 >= visible.length} busy={false} change={next => { setPage(next); setProductId(""); setVariantId(""); setToppingId(""); }} />
        {!visible.length && <p style={{ color: "#64748b", fontSize: 13 }}>Chưa có món đang hoạt động phù hợp.</p>}
      </>}
      {selected && <label>Size<select value={variantId} onChange={e => { setVariantId(e.target.value); setToppingId(""); }}><option value="">Chọn Size</option>{selected.variants.filter(row => row.isActive).map(row => <option key={row.id} value={row.id}>{row.sizeName} · {row.sizeCode}</option>)}</select></label>}
      {graph.isFetching && <p role="status">Đang tải nhóm tùy chọn…</p>}{graph.isError && <ReadError error={graph.error} retry={() => void graph.refetch()} />}
      {graph.data && <label>Công thức cần xem<select value={toppingId} onChange={e => setToppingId(e.target.value)}><option value="">Công thức nền của Size</option>{toppings.map(row => <option key={row.optionItemId} value={row.optionItemId}>Topping · {row.itemName}</option>)}</select></label>}
      {materials.isError && <ReadError error={materials.error} retry={() => void materials.refetch()} />}
    </aside>
    <div className="recipe-main-col">
      {target.ownerId && graph.data && materials.data ? (
        <RecipeDetail key={target.ownerType + target.ownerId} scope={scope} target={target} variantId={variantId} graph={graph.data} materials={materials.data} />
      ) : (
        <div className="recipe-empty-state">
          <h3 style={{ margin: "0 0 6px", color: "#0f172a" }}>Chọn món và Size để xem định lượng</h3>
          <p style={{ fontSize: 14 }}>Chọn món đang hoạt động ở cột bên trái, sau đó chọn Size hoặc Topping để thiết lập công thức nguyên liệu và chạy dự toán tiêu hao.</p>
        </div>
      )}
    </div>
  </main>;
}
function RecipeDetail({ scope, target, variantId, graph, materials }: { scope: (string | number)[]; target: api.Target; variantId: string; graph: api.Owner; materials: api.Material[] }) {
  const client = useQueryClient(); const action = useAction(); const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => { const update = () => setOnline(navigator.onLine); window.addEventListener("online", update); window.addEventListener("offline", update); return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); }; }, []); const attemptKey = JSON.stringify([...scope, target.ownerType, target.ownerId]);
  const [unknown, setUnknown] = useState(!!pendingPublish(attemptKey)); const [checked, setChecked] = useState(false); const [ack, setAck] = useState(false);
  const [editor, setEditor] = useState(false); const [historyOpen, setHistoryOpen] = useState(false); const [lines, setLines] = useState<LineDraft[]>([]); const [policies, setPolicies] = useState<Record<string, PolicyDraft>>({}); const [effective, setEffective] = useState(""); const [validation, setValidation] = useState(""); const [success, setSuccess] = useState("");
  const [previewQuantity, setPreviewQuantity] = useState(""); const [previewAt, setPreviewAt] = useState(""); const [selectedOptions, setSelectedOptions] = useState<string[]>([]); const [previewInput, setPreviewInput] = useState<{ quantity: string; options: string[]; at?: string } | null>(null);
  const owner = useQuery({ queryKey: [...scope, "target", target], queryFn: ({ signal }) => api.owner(target, signal), retry: false });
  const current = useQuery({ queryKey: [...scope, "current", target], enabled: !!owner.data, queryFn: ({ signal }) => api.current(target, signal), retry: false, refetchOnMount: "always" });
  const history = useQuery({ queryKey: [...scope, "history", target], enabled: !!owner.data, queryFn: ({ signal }) => api.history(target, signal), retry: false, refetchOnMount: "always" });
  const preview = useQuery({ queryKey: [...scope, "preview", variantId, previewInput], enabled: !!previewInput, queryFn: ({ signal }) => {
    if (!previewInput) throw new Error("Chưa chọn dự toán.");
    return api.preview(variantId, previewInput.quantity, previewInput.options, previewInput.at, signal);
  }, retry: false });
  const labels = new Map(materials.map(row => [row.ingredientId, `${row.name} · ${row.ingredientCode}`]));
  function updateLine(key: string, patch: Partial<LineDraft>) { setLines(rows => rows.map(row => row.key === key ? { ...row, ...patch } : row)); }
  function newVersion() { setLines([blankLine()]); setPolicies({}); setEffective(""); setValidation(""); setSuccess(""); setEditor(true); }
  function submit() {
    setValidation(""); if (!owner.data || !navigator.onLine) return;
    let body: api.Publish;
    try { body = buildPublish(lines, policies, owner.data, materials, effective); } catch (error) { setValidation(error instanceof Error ? error.message : "Kiểm tra dữ liệu."); return; }
    void action.run(async signal => {
      beginPublish(attemptKey, body); setUnknown(true); setChecked(false); setAck(false);
      try {
        const result = await api.publish(target, body, signal); finishPublish(attemptKey); setUnknown(false); setEditor(false); setSuccess(`Đã công bố phiên bản${result.version}.`);
        await client.invalidateQueries({ queryKey: scope });
      } catch (error) { if (definiteRejection(error)) { finishPublish(attemptKey); setUnknown(false); } throw error; }
    });
  }
  const blocked = action.busy || unknown || !online;
  return <section aria-label="Công thức đã chọn" className="recipe-card">
    <div className="recipe-version-head">
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>{target.ownerType === "OPTION_ITEM" ? "Công thức topping" : "Công thức Size"}</h2>
        {current.data && <span className="recipe-pill is-active">v{current.data.version} · {businessLabel(current.data.status)}</span>}
      </div>
      <div className="cp4-actions" style={{ margin: 0 }}>
        <button className="primary" disabled={!owner.data || !current.isSuccess || !history.isSuccess || blocked} onClick={newVersion}>Tạo phiên bản mới</button>
        <button data-dialog-return-focus disabled={action.busy || !history.data} onClick={() => setHistoryOpen(true)}>Xem lịch sử</button>
      </div>
    </div>
    {!online && <p role="alert" className="recipe-alert-box">Mất kết nối. Không gửi hoặc tự phát lại thao tác công bố; tải lại khi kết nối ổn định.</p>}
    {(owner.isPending || (!!owner.data && current.isPending)) && <p role="status">Đang tải công thức…</p>}
    {owner.isError && <ReadError error={owner.error} retry={() => void owner.refetch()} />}{current.isError && <ReadError error={current.error} retry={() => void current.refetch()} />}
    {current.data === null && <p role="alert" className="recipe-alert-box">Thiếu công thức hiệu lực. Bán hàng vẫn được phép; nguyên liệu chưa có công thức bị loại khỏi dự toán và được cảnh báo.</p>}
    {current.data && <RecipeRead graph={graph} recipe={current.data} labels={labels} />}
    {history.isError && <ReadError error={history.error} retry={() => void history.refetch()} />}
    {unknown && <div role="alert" className="recipe-alert-box"><p>Chưa xác định kết quả công bố. Không tự gửi lại. Hãy đọc lịch sử máy chủ; một phiên bản giống nội dung chưa chứng minh là lần gửi này.</p><button disabled={action.busy || history.isFetching} onClick={() => { void history.refetch().then(result => { setChecked(result.isSuccess); setHistoryOpen(result.isSuccess); }); }}>Kiểm tra lịch sử máy chủ</button>{checked && <><label><input type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)} />Tôi đã đối chiếu lịch sử; lần tiếp theo là thao tác tạo mới có chủ ý, có thể tạo thêm phiên bản.</label><button disabled={!ack || action.busy} onClick={() => { finishPublish(attemptKey); setUnknown(false); setChecked(false); setAck(false); }}>Cho phép thao tác mới</button></>}</div>}
    {action.message && <MessageBox tone="error">{action.message}</MessageBox>}{validation && <p role="alert" id="recipe-validation" className="cp4-error">{validation}</p>}{success && <MessageBox tone="success">{success}</MessageBox>}
    {editor && owner.data && <form aria-label="Phiên bản công thức mới" onSubmit={e => { e.preventDefault(); submit(); }} aria-describedby={validation ? "recipe-validation" : undefined}><fieldset disabled={blocked}><legend>Phiên bản mới — nhập và xác nhận lại toàn bộ</legend><p style={{ color: "#64748b", fontSize: 13 }}>Không sao chép xác nhận tùy chọn từ phiên bản cũ. Công bố thành công không sửa lịch sử đơn hàng.</p><label>Hiệu lực từ (giờ Việt Nam; trống = thời điểm máy chủ)<input type="datetime-local" value={effective} onChange={e => setEffective(e.target.value)} /></label>
      {lines.map((line, index) => <fieldset key={line.key} style={{ background: "#ffffff" }}><legend>Nguyên liệu {index + 1}</legend><div className="recipe-row"><MaterialPicker materials={materials} index={index} value={line.ingredientId} change={ingredientId => updateLine(line.key, { ingredientId })} /><label>Định lượng {index + 1}<input required inputMode="decimal" value={line.quantity} onChange={e => updateLine(line.key, { quantity: e.target.value })} /></label><label>Đơn vị {index + 1}<input required maxLength={30} value={line.unit} onChange={e => updateLine(line.key, { unit: e.target.value })} /></label><label>Hao hụt % {index + 1}<input required inputMode="decimal" value={line.wastePct} onChange={e => updateLine(line.key, { wastePct: e.target.value })} /></label><label>Hệ số tùy chỉnh {index + 1}<input inputMode="decimal" value={line.customFactor} onChange={e => updateLine(line.key, { customFactor: e.target.value })} /></label></div><p style={{ color: "#64748b", fontSize: 12 }}>Hệ số: số đơn vị công thức trong1 đơn vị kho; trống dùng quy đổi chuẩn của máy chủ.</p><div><button type="button" onClick={() => setLines(rows => rows.filter(row => row.key !== line.key))}>Xóa nguyên liệu {index + 1}</button></div></fieldset>)}
      <div><button type="button" onClick={() => setLines(rows => [...rows, blankLine()])}>Thêm nguyên liệu</button></div><OptionPolicies owner={owner.data} lines={lines} labels={labels} value={policies} change={setPolicies} /><div className="cp4-actions"><button className="primary" type="submit">Công bố phiên bản</button><button type="button" onClick={() => setEditor(false)}>Hủy bản nhập</button></div></fieldset></form>}
    <section aria-label="Dự toán tiêu hao" className="recipe-version" style={{ background: "#ffffff" }}>
      <details open={Boolean(preview.data || preview.isFetching || preview.isError)}>
        <summary className="cursor-pointer select-none text-base font-semibold text-slate-900">
          Dự toán Size và tùy chọn đã chọn (Tùy chọn)
        </summary>
        <div className="mt-3 space-y-3">
          <p style={{ color: "#64748b", fontSize: 13 }}>Chỉ đọc; không giữ tồn kho. Không tự chọn tùy chọn bắt buộc.</p>
          <form onSubmit={e => { e.preventDefault(); try { setValidation(""); setPreviewInput({ quantity: api.previewQuantity(previewQuantity), options: [...selectedOptions], at: effectiveAt(previewAt) }); } catch (error) { setValidation(error instanceof Error ? error.message : "Kiểm tra dự toán."); } }}><fieldset disabled={action.busy}><div className="recipe-row"><label>Số lượng bán<input required inputMode="decimal" value={previewQuantity} onChange={e => { setPreviewQuantity(e.target.value); setPreviewInput(null); }} /></label><label>Thời điểm dự toán (giờ Việt Nam)<input type="datetime-local" value={previewAt} onChange={e => { setPreviewAt(e.target.value); setPreviewInput(null); }} /></label></div>{graph.optionGroups.map(group => <fieldset key={group.optionGroupId}><legend>{group.groupName} · chọn {group.minSelect}–{group.maxSelect}{group.required ? " · bắt buộc" : ""}</legend><div style={{ display: "flex", flexWrap: "wrap", gap: "8px 16px" }}>{group.options.map(item => <label key={item.optionItemId} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><input type="checkbox" checked={selectedOptions.includes(item.optionItemId)} onChange={e => { setSelectedOptions(ids => e.target.checked ? [...ids, item.optionItemId] : ids.filter(id => id !== item.optionItemId)); setPreviewInput(null); }} />{item.itemName}{item.topping ? " · topping" : ""}</label>)}</div></fieldset>)}<div><button className="primary" disabled={preview.isFetching}>Xem dự toán</button></div></fieldset></form>
          {preview.isFetching && <p role="status">Đang tính dự toán…</p>}{preview.isError && <ReadError error={preview.error instanceof ApiError ? preview.error : new Error("Dữ liệu dự toán không hợp lệ.")} retry={() => void preview.refetch()} />}{preview.data && <div aria-live="polite" style={{ display: "grid", gap: 8 }}><p style={{ fontSize: 13, color: "#64748b" }}>Máy chủ tính tại {date(preview.data.at)}</p>{preview.data.warnings.map((warning, i) => <p role="alert" className="recipe-alert-box" key={i}>{warning.message} · {warning.ownerId === variantId ? "Công thức nền" : graph.optionGroups.flatMap(group => group.options).find(item => item.optionItemId === warning.ownerId)?.itemName ?? shortCode(warning.ownerId)}</p>)}{!preview.data.deductions.length && <p>Không có lượng tiêu hao có thể tính từ công thức hiệu lực.</p>}<ul>{preview.data.deductions.map(row => <li key={row.ingredientId}>{labels.get(row.ingredientId) ?? shortCode(row.ingredientId)}: {row.totalStockDeduction} {row.stockUnit}</li>)}</ul><p style={{ fontSize: 13, color: "#64748b" }}>Phiên bản đã dùng: {preview.data.recipes.map(row => `${businessLabel(row.ownerType)} v${row.version}`).join(", ") || "Chưa có"}</p></div>}
        </div>
      </details>
    </section>
    {historyOpen && <Dialog title="Lịch sử công thức — chỉ đọc" busy={action.busy} onClose={() => setHistoryOpen(false)}>{history.data?.length ? history.data.map(recipe => <RecipeRead graph={graph} key={recipe.recipeId} recipe={recipe} labels={labels} />) : <p>Chưa có phiên bản.</p>}</Dialog>}
  </section>;
}
function date(value: string) { return new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "medium", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(value)); }
function RecipeRead({ recipe, labels, graph }: { graph: api.Owner; recipe: api.Recipe; labels: Map<string, string> }) {
  return <article className="recipe-version">
    <div className="recipe-version-head">
      <h3>Phiên bản {recipe.version} · {businessLabel(recipe.status)}</h3>
      <span style={{ fontSize: 12, color: "#64748b" }}>Hiệu lực {date(recipe.effectiveFrom)}</span>
    </div>
    <div className="recipe-table-wrap max-h-[52vh] overflow-auto">
      <table>
        <thead className="sticky top-0 z-10 bg-slate-50"><tr><th>Nguyên liệu</th><th>Định lượng</th><th>Hao hụt</th><th>Quy đổi kho</th></tr></thead>
        <tbody>
          {recipe.lines.map(row => <tr key={row.ingredientId}>
            <td><strong>{labels.get(row.ingredientId) ?? "Nguyên liệu chưa có tên"}</strong></td>
            <td>{row.quantity} {row.unit}</td>
            <td>hao hụt {row.wastePct}%</td>
            <td>quy đổi {row.conversionFactor} ({row.stockUnit})</td>
          </tr>)}
        </tbody>
      </table>
    </div>
    {recipe.optionPolicies.map((policy, index) => {
      const group = graph.optionGroups.find(item => item.optionGroupId === policy.optionGroupId);
      return <details key={policy.optionGroupId}>
        <summary>{group?.groupName ?? `Nhóm tùy chọn ${index + 1}`} · {policy.impact === "DISPLAY_ONLY" ? "Chỉ hiển thị" : "Thay định lượng"}</summary>
        {policy.options.map((option, optionIndex) => <p key={option.optionItemId}>
          {group?.options.find(item => item.optionItemId === option.optionItemId)?.itemName ?? `Tùy chọn ${optionIndex + 1}`} ·{" "}
          {option.action === "NO_CHANGE" ? "Không đổi" : option.replacements.map(row =>
            `${labels.get(row.ingredientId) ?? "Nguyên liệu chưa có tên"} · ${row.quantity} ${row.unit}`).join(", ")}
        </p>)}
      </details>;
    })}
  </article>;
}

function MaterialPicker({ materials, index, value, change }: {
  materials: api.Material[]; index: number; value: string; change: (id: string) => void;
}) {
  const search = useIngredientSearch();
  const matches = useIngredientMatches(search.q, true);
  const eligible = materials.filter(item => item.kind === "RAW" && item.isActive);
  const allowed = new Set(eligible.map(item => item.ingredientId));
  const rows = search.waiting ? [] : search.q ? (matches.data ?? []).filter(item => allowed.has(item.ingredientId)) : eligible;
  const selected = eligible.find(item => item.ingredientId === value);
  const options = selected && !rows.some(item => item.ingredientId === value) ? [selected, ...rows] : rows;
  return <>
    <IngredientSearch label={"Tìm nguyên liệu " + (index + 1)} search={search} />
    {search.waiting || (search.q && matches.isPending) ? <p role="status">Đang tìm nguyên liệu…</p> :
      search.q && matches.isError ? <ReadError error={matches.error} retry={() => void matches.refetch()} /> :
      search.q && !rows.length && <p role="status">Không tìm thấy nguyên liệu thô đang dùng.</p>}
    <label>Nguyên liệu {index + 1}<select required value={value} onChange={e => { change(e.target.value); search.change(""); }}>
      <option value="">Chọn nguyên liệu thô đang sử dụng</option>
      {options.map(item => <option key={item.ingredientId} value={item.ingredientId}>{item.name} · {item.ingredientCode} · đơn vị kho {item.baseUnit}</option>)}
    </select></label>
  </>;
}
