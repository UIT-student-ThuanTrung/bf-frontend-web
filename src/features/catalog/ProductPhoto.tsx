import { useEffect, useRef, useState } from "react";
import { Upload, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/shared/api/client";
import type { operations } from "@/shared/api/generated/schema";
import { getSessionEpoch } from "@/shared/auth/session";

const privatePath = /^\/api\/v1\/products\/photos\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

export async function uploadPhoto(file: File) {
  const body = new FormData();
  body.append("file", file);
  type Result = operations["uploadProductPhoto"]["responses"][201]["content"]["application/json"];
  const photo = await apiClient<NonNullable<Result["data"]>>("/api/v1/products/photos", { method: "POST", body });
  if (!privatePath.test(photo.imageUrl)) throw new Error("Invalid photo response");
  return photo.imageUrl;
}

function Preview({ blob, className = "size-14 shrink-0 rounded-xl" }: { blob: Blob; className?: string }) {
  const [source, setSource] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(blob);
    setSource(url);
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return source ? <img src={source} className={`${className} object-cover`} alt="Ảnh món" /> : null;
}

function PrivatePhoto({ path, className = "size-14 shrink-0 rounded-xl" }: { path: string; className?: string }) {
  const slot = useRef<HTMLSpanElement>(null);
  const [visible, show] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (visible || !slot.current) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) show(true);
    }, { rootMargin: "80px" });
    observer.observe(slot.current);
    return () => observer.disconnect();
  }, [visible]);
  const query = useQuery({
    enabled: visible,
    queryKey: ["menu-photo", getSessionEpoch(), path],
    queryFn: async ({ signal }) => {
      const result = await apiClient(path, { signal, responseMode: "blob", headers: { Accept: "image/jpeg, application/json" } });
      if (result.data.type.split(";")[0] !== "image/jpeg") throw new Error("Invalid photo");
      return result.data;
    },
    retry: false, staleTime: 300000, gcTime: 60000,
  });
  if (query.isError) return null;
  return <span ref={slot} className={`block overflow-hidden bg-slate-100 ${className}`}>
    {query.data && <Preview blob={query.data} className="h-full w-full" />}
  </span>;
}

export function PhotoUpload({ file, change }: { file?: File; change: (file?: File) => void }) {
  const [error, warn] = useState("");
  return (
    <div className="space-y-3 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-4 transition hover:border-blue-400 hover:bg-blue-50/30">
      <div className="flex flex-col items-center justify-center gap-1.5 text-center">
        <Upload className="h-5 w-5 text-slate-400" aria-hidden="true" />
        <label className="inline-flex cursor-pointer items-center justify-center text-sm font-semibold text-blue-700 hover:underline">
          Tải ảnh từ máy
          <input
            className="sr-only"
            type="file"
            accept="image/jpeg,image/png"
            onChange={event => {
              const selected = event.target.files?.[0];
              event.target.value = "";
              if (!selected) return;
              if (!["image/jpeg", "image/png"].includes(selected.type) || !selected.size || selected.size > 5 * 1024 * 1024) {
                warn("Chọn ảnh JPEG hoặc PNG không rỗng, tối đa 5 MB.");
                return;
              }
              warn("");
              change(selected);
            }}
          />
        </label>
        <p className="m-0 text-xs text-slate-500">JPEG hoặc PNG, tối đa 5 MB và 20 megapixel. Ảnh mới chỉ được tải lên khi lưu món.</p>
      </div>
      {error && <p role="alert" className="m-0 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{error}</p>}
      {file && (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5 text-sm shadow-sm">
          <Preview key={file.name + file.lastModified} blob={file} />
          <span className="min-w-0 flex-1 break-all text-xs font-medium text-slate-700">{file.name}</span>
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
            onClick={() => { warn(""); change(); }}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Bỏ ảnh mới
          </button>
        </div>
      )}
    </div>
  );
}


const pictures = [
  ["tiramisu", "Tiramisu"], ["flan", "Bánh flan"], ["croissant", "Croissant"],
  ["coffee", "Cà phê sữa đá"], ["latte", "Cà phê sữa nóng"], ["tea", "Trà trái cây"],
  ["milk-tea", "Trà sữa trân châu"], ["matcha", "Matcha latte"], ["cheesecake", "Bánh phô mai"],
].map(([key, label]) => ({ url: "/menu-cafe.jpg#" + key, label }));

export function ProductPhoto({ url, className = "size-14 shrink-0 rounded-xl" }: { url?: string | null; className?: string }) {
  const [failed, fail] = useState("");
  if (!url || failed === url) return null;
  if (privatePath.test(url)) return <PrivatePhoto key={url} path={url} className={className} />;
  const tile = pictures.findIndex(p => p.url === url);
  if (tile >= 0) return <span aria-hidden="true" className={`inline-block ${className}`}
    style={{ backgroundImage: "url(/menu-cafe.jpg)", backgroundSize: "303% 303%",
      backgroundPosition: (tile % 3) * 50 + "% " + Math.floor(tile / 3) * 50 + "%" }} />;
  if (!/^https:\/\//i.test(url) && !/^\/[a-z0-9_-]/i.test(url)) return null;
  return <img alt="" loading="lazy" referrerPolicy="no-referrer" className={`${className} object-cover`}
    src={url} onError={() => fail(url)} />;
}

export function PhotoPicker({ value, original, change }: {
  value: string; original?: string | null; change: (url: string) => void;
}) {
  return <div className="flex items-center gap-3">
    <ProductPhoto url={value} />
    <label className="flex-1 text-sm font-medium">Ảnh món · dùng chung các kích cỡ
      <select className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-3"
        value={value} onChange={event => change(event.target.value)}>
        <option value="">Không dùng ảnh</option>
        {privatePath.test(value) && value !== original && <option value={value}>Ảnh vừa tải lên</option>}
        {original && !pictures.some(p => p.url === original) && <option value={original}>Ảnh hiện có</option>}
        {pictures.map(p => <option key={p.url} value={p.url}>{p.label} · minh họa</option>)}
      </select>
    </label>
  </div>;
}
