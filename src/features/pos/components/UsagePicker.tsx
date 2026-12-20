import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiClient } from "@/shared/api/client";
import { getSessionEpoch } from "@/shared/auth/session";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { Button } from "@/shared/ui/Button";

const ingredient = z.object({
  ingredientId: z.uuid(), ingredientCode: z.string(), name: z.string(), baseUnit: z.string(),
});
type Entry = z.infer<typeof ingredient> & { amount: string };
export type ActualUsage = { none: boolean; entries: Entry[] };

export function usagePayload(value?: ActualUsage) {
  if (!value) return null;
  if (value.none) return [];
  if (!value.entries.length) return null;
  const result = [];
  for (const row of value.entries) {
    const quantity = Number(row.amount.replace(",", "."));
    if (!/^\d{1,9}(?:[.,]\d{1,3})?$/.test(row.amount) || !(quantity > 0)) return null;
    result.push({ ingredientId: row.ingredientId, quantity });
  }
  return result;
}

export function UsagePicker({ value, change }: {
  value?: ActualUsage; change: (value: ActualUsage) => void;
}) {
  const [term, setTerm] = useState("");
  const [query, search] = useState("");
  const entries = value?.entries ?? [];
  const found = useQuery({
    queryKey: ["pos-usage", getSessionEpoch(), query],
    enabled: !!query && !value?.none, gcTime: 0, retry: false,
    queryFn: async ({ signal }) => ingredient.array().parse(await apiClient(
      "/api/v1/ingredients/pos-usage?" + new URLSearchParams({ q: query }), { signal, cache: "no-store" })),
  });
  function find() {
    if (!term.trim()) return;
    if (query === term.trim()) void found.refetch();
    else search(term.trim());
  }
  return <fieldset className="grid gap-2 rounded-lg border p-3">
    <legend>Nguyên liệu thực dùng</legend>
    <label><input type="checkbox" checked={value?.none ?? false} disabled={entries.length > 0}
      onChange={e => change({ none: e.target.checked, entries: [] })} /> Chưa dùng nguyên liệu</label>
    {!value?.none && <>
      <div className="flex flex-wrap gap-2">
        <input aria-label="Tên hoặc mã nguyên liệu" placeholder="Tên hoặc mã nguyên liệu"
          value={term} maxLength={120} onChange={e => { setTerm(e.target.value); search(""); }}
          onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); find(); } }} />
        <Button type="button" variant="secondary" disabled={!term.trim() || found.isFetching} onClick={find}>Tìm nguyên liệu</Button>
      </div>
      {query && (found.isError ? <ReadError error={found.error} retry={() => void found.refetch()} /> :
        found.isPending ? <p role="status">Đang tìm nguyên liệu…</p> :
        !found.data.length ? <p role="status">Không tìm thấy nguyên liệu đang sử dụng.</p> :
        <ul>{found.data.map(item => <li key={item.ingredientId}>
          <Button type="button" variant="secondary" disabled={entries.some(e => e.ingredientId === item.ingredientId)}
            onClick={() => {
              change({ none: false, entries: [...entries, { ...item, amount: "" }] });
              search(""); setTerm("");
            }}>{item.name} · {item.ingredientCode} ({item.baseUnit})</Button>
        </li>)}</ul>)}
      {entries.map(row => <div key={row.ingredientId} className="flex flex-wrap items-center gap-2">
        <label>{row.name} · {row.ingredientCode} ({row.baseUnit})
          <input inputMode="decimal" value={row.amount} placeholder="Lượng thực dùng"
            onChange={e => change({ none: false, entries: entries.map(entry =>
              entry === row ? { ...entry, amount: e.target.value } : entry) })} /></label>
        <Button type="button" variant="secondary" onClick={() => change({
          none: false, entries: entries.filter(e => e !== row),
        })}>Bỏ {row.name}</Button>
      </div>)}
    </>}
  </fieldset>;
}
