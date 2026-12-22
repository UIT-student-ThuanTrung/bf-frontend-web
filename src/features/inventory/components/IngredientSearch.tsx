import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { listIngredients } from "../api/inventory-api";
import { useInventoryScope } from "../api/use-inventory";
import { getSessionEpoch } from "@/shared/auth/session";
import { ApiError } from "@/shared/api/client";
import type { Ingredient } from "../api/schemas";

export function useIngredientSearch(onChange?: () => void) {
  const [text, setText] = useState("");
  const [q, setQuery] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  function apply(value = text) {
    clearTimeout(timer.current);
    setQuery(value.trim());
    onChange?.();
  }
  function change(value: string) {
    clearTimeout(timer.current);
    setText(value);
    if (!value.trim()) apply("");
    else timer.current = setTimeout(() => apply(value), 300);
  }
  return { text, q, apply, change, waiting: text.trim() !== q };
}

export function IngredientSearch({ search, disabled, label = "Tìm nguyên liệu" }: {
  search: ReturnType<typeof useIngredientSearch>; disabled?: boolean; label?: string;
}) {
  return <label style={{ flex: "2 1 18rem", minWidth: 0 }}>{label}
    <input type="search" maxLength={120} placeholder="Nhập tên, mã hoặc quét mã vạch…" autoComplete="off"
      disabled={disabled} value={search.text} onChange={e => search.change(e.target.value)}
      onKeyDown={e => {
        if (e.key === "Enter") {
          e.preventDefault();
          if (!e.nativeEvent.isComposing) search.apply();
        }
      }} />
  </label>;
}

// Restrict matches to the existing selection context in the caller.
export function useIngredientMatches(q: string, activeOnly: boolean) {
  const scope = useInventoryScope();
  return useQuery({
    queryKey: [...scope.key, "ingredients", "matches", q, activeOnly],
    enabled: !!scope.session && !!q, retry: false, gcTime: 0,
    queryFn: async ({ signal }) => {
      const rows: Ingredient[] = [];
      for (let page = 0; ; page++) {
        if (signal.aborted || scope.epoch !== getSessionEpoch()) throw new ApiError("Phiên đã thay đổi.", 403);
        const result = await listIngredients(q, activeOnly ? true : undefined, page, 100, signal);
        if (result.page !== page) throw new ApiError("Không đọc được trang nguyên liệu.", 502);
        rows.push(...result.content);
        if (page + 1 >= result.totalPages) return rows;
      }
    },
  });
}
