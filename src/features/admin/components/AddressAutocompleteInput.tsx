import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Input } from "@/shared/ui/Input";

interface NominatimItem {
  place_id: number;
  display_name: string;
}

interface AddressAutocompleteInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  maxLength?: number;
  placeholder?: string;
}

const NOMINATIM_SEARCH_URL = "https://nominatim.openstreetmap.org/search";

/**
 * Ô nhập địa chỉ hỗ trợ gợi ý tự động theo đường/phường/quận tại Việt Nam (không cần hiển thị bản đồ).
 */
export function AddressAutocompleteInput({
  id,
  label,
  value,
  onChange,
  disabled,
  maxLength = 255,
  placeholder = "Nhập số nhà, tên đường, phường, quận để tìm gợi ý...",
}: AddressAutocompleteInputProps) {
  const [suggestions, setSuggestions] = useState<NominatimItem[]>([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const skipNextFetchRef = useRef(false);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }
    const query = value.trim();
    if (disabled || query.length < 3) {
      setSuggestions([]);
      setSearching(false);
      setOpen(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      const params = new URLSearchParams({
        format: "json",
        addressdetails: "1",
        countrycodes: "vn",
        "accept-language": "vi",
        limit: "6",
        q: query,
      });
      void fetch(`${NOMINATIM_SEARCH_URL}?${params.toString()}`, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      })
        .then(res => (res.ok ? res.json() : []))
        .then((items: unknown) => {
          if (controller.signal.aborted) return;
          const valid = Array.isArray(items)
            ? items.filter(
                (item): item is NominatimItem =>
                  typeof item === "object" &&
                  item !== null &&
                  "place_id" in item &&
                  "display_name" in item &&
                  typeof item.display_name === "string",
              )
            : [];
          setSuggestions(valid);
          setActiveIndex(-1);
          setOpen(valid.length > 0);
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setSuggestions([]);
            setOpen(false);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, disabled]);

  function selectSuggestion(item: NominatimItem) {
    skipNextFetchRef.current = true;
    onChange(item.display_name.slice(0, maxLength));
    setSuggestions([]);
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!open || suggestions.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex(prev => (prev + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(prev => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (event.key === "Enter" && activeIndex >= 0) {
      event.preventDefault();
      selectSuggestion(suggestions[activeIndex]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <Input
        id={id}
        label={label}
        maxLength={maxLength}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-listbox`}
        aria-autocomplete="list"
        onFocus={() => {
          if (suggestions.length > 0) setOpen(true);
        }}
        onChange={event => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        disabled={disabled}
      />
      {searching && (
        <p className="mt-1 text-xs text-slate-500">Đang tìm gợi ý địa chỉ…</p>
      )}
      {open && suggestions.length > 0 && (
        <ul
          id={`${id}-listbox`}
          role="listbox"
          aria-label="Gợi ý địa chỉ"
          className="absolute z-50 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
        >
          {suggestions.map((item, idx) => (
            <li key={item.place_id} role="option" aria-selected={idx === activeIndex}>
              <button
                type="button"
                onMouseDown={event => {
                  event.preventDefault();
                  selectSuggestion(item);
                }}
                className={`w-full px-3 py-2 text-left text-xs leading-relaxed transition-colors ${
                  idx === activeIndex
                    ? "bg-blue-50 text-blue-700 font-medium"
                    : "text-slate-700 hover:bg-slate-50"
                }`}
              >
                {item.display_name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
