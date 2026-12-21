import { useEffect, useRef, useState } from "react";
import { formatVnd } from "@/shared/lib/format";
import { names, previous, type Period, type Row } from "./sales";
import { dateLabel, type Dimension, type View } from "./salesLabels";

const options = { overview: "Tổng quan", DAY: names.DAY, HOUR: names.HOUR, SHIFT: names.SHIFT,
  STAFF: names.STAFF, METHOD: names.METHOD, TYPE: names.TYPE, ITEM: names.ITEM,
  CATEGORY: names.CATEGORY, CANCEL: names.CANCEL, DISCOUNT: names.DISCOUNT,
  REFUND: names.REFUND, FEE: names.FEE, all: "Xem tất cả" };

export function ReportPicker({ view, choose }: { view: View; choose: (v: View) => void }) {
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    const header = document.querySelector("header");
    if (!header || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (bar.current) bar.current.style.top = header.offsetHeight + "px";
    });
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  function change(value: View) {
    const element = bar.current;
    if (element?.parentElement) {
      const delta = element.parentElement.getBoundingClientRect().top - (parseFloat(element.style.top) || 0);
      if (delta < 0) window.scrollBy(0, delta);
    }
    choose(value);
  }
  return <nav ref={bar} aria-label="Nhóm báo cáo" className="sticky top-14 z-20 rounded-xl border border-slate-200 bg-white p-2 shadow-sm print:hidden">
    <div className="hidden flex-wrap gap-1 lg:flex">
      {Object.entries(options).map(([key, title]) => <button type="button" key={key} aria-pressed={view === key}
        onClick={() => change(key as View)}
        className="rounded-lg px-2 py-2 text-sm font-medium text-slate-700 hover:bg-blue-50 aria-pressed:bg-blue-700 aria-pressed:text-white">{title}</button>)}
    </div>
    <select aria-label="Chọn nhóm báo cáo" className="w-full rounded-lg border border-slate-300 bg-white p-2 lg:hidden"
      value={view} onChange={e => change(e.target.value as View)}>
      {Object.entries(options).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
    </select>
  </nav>;
}

export function timeline(rows: Row[], period: Period) {
  const start = Date.parse(period.from);
  const values = new Map(rows.filter(r => r.dimension === "DAY").map(r => [r.label, r.amount]));
  return Array.from({ length: (Date.parse(period.to) - start) / 86400000 + 1 }, (_, i) => {
    const date = new Date(start + i * 86400000).toISOString().slice(0, 10);
    return { date, amount: values.get(date) ?? 0 };
  });
}

export function Trend({ rows, before, period }: { rows: Row[]; before: Row[]; period: Period }) {
  const now = timeline(rows, period), prior = timeline(before, previous(period));
  const max = Math.max(1, ...now.concat(prior).map(x => x.amount));
  const [focus, setFocus] = useState<number>();
  const last = now.length - 1;
  const index = Math.min(focus ?? last, last);
  const x = (i: number) => last ? 10 + 780 * i / last : 400;
  const y = (amount: number) => 192 - 180 * amount / max;
  return <section aria-label="Xu hướng tiền thu" className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
    <h3 className="font-semibold">Tiền thu theo ngày trước hoàn</h3>
    <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm tabular-nums">
      <span className="font-medium text-blue-700">● {dateLabel(now[index].date)} · {formatVnd(now[index].amount)}</span>
      <span className="text-slate-600">┄ Kỳ trước · {dateLabel(prior[index].date)} · {formatVnd(prior[index].amount)}</span>
    </div>
    <div className="flex items-stretch gap-2">
      <div className="flex flex-col justify-between py-1.5 text-right text-xs tabular-nums text-slate-500" aria-hidden="true">
        {[max, max / 2, 0].map(n => <span key={n}>{Math.round(n).toLocaleString("vi-VN")}</span>)}
      </div>
      <svg viewBox="0 0 800 204" preserveAspectRatio="none" className="h-48 min-w-0 flex-1" aria-hidden="true"
      onPointerMove={e => {
        const rect = e.currentTarget.getBoundingClientRect();
        setFocus(Math.max(0, Math.min(last, Math.round(((e.clientX - rect.left) * 800 / rect.width - 10) * last / 780))));
      }}>
      {[12, 57, 102, 147, 192].map(h => <path key={h} d={`M10 ${h} H790`} stroke="#e2e8f0" />)}
      {[prior, now].map((series, i) => <g key={i}>
        <polyline fill="none" stroke={i ? "#1d4ed8" : "#64748b"} strokeWidth="3" strokeDasharray={i ? undefined : "7 5"}
          points={series.map((v, n) => x(n) + "," + y(v.amount)).join(" ")} />
        <circle cx={x(index)} cy={y(series[index].amount)} r="5" fill={i ? "#1d4ed8" : "#64748b"} />
      </g>)}
      </svg>
    </div>
    {last > 0 && <div className="flex items-center gap-3 text-xs text-slate-600">
      {dateLabel(period.from)}
      <input type="range" min={0} max={last} value={index} aria-label="Xem ngày" aria-valuetext={dateLabel(now[index].date)}
        onChange={e => setFocus(Number(e.target.value))} className="min-w-0 flex-1" />
      {dateLabel(period.to)}
    </div>}
  </section>;
}

const colors = ["#1d4ed8", "#047857", "#b45309", "#7e22ce", "#be123c", "#0369a1"];
export function Breakdown({ dimension, group, label }: {
  dimension: Dimension; group: Row[]; label: (row: Row) => string;
}) {
  const units = dimension === "ITEM" || dimension === "CANCEL";
  const value = (r: Row) => units ? r.units : r.amount;
  const display = (v: number) => units ? v.toLocaleString("vi-VN") + (dimension === "ITEM" ? " món" : " lượt") : formatVnd(v);
  const total = group.reduce((n, r) => n + value(r), 0);
  if (!total) return null;
  const share = ["METHOD", "TYPE", "CATEGORY"].includes(dimension);
  const points = group.map(r => ({ name: label(r), amount: value(r) })).sort((a, b) => b.amount - a.amount);
  if (share) {
    const slices = points.slice(0, 5);
    if (points.length > 5) slices.push({ name: "Các nhóm còn lại", amount: total - slices.reduce((n, p) => n + p.amount, 0) });
    const stops = slices.map((s, i) => {
      const start = slices.slice(0, i).reduce((v, p) => v + p.amount, 0);
      return colors[i] + " " + start / total * 100 + "% " + (start + s.amount) / total * 100 + "%";
    });
    return <div className="flex flex-wrap items-center justify-around gap-5">
      <div aria-hidden="true" className="grid size-44 place-items-center rounded-full" style={{ background: "conic-gradient(" + stops.join(",") + ")" }}>
        <div className="size-28 rounded-full bg-white" />
      </div>
      <ul className="min-w-0 flex-1 space-y-2">{slices.map((s, i) => <li key={i} className="flex flex-wrap items-center gap-2">
        <span className="size-3 rounded-full" style={{ backgroundColor: colors[i] }} />
        {s.name} <strong>{(s.amount / total).toLocaleString("vi-VN", { style: "percent", maximumFractionDigits: 1 })}</strong>
      </li>)}</ul>
    </div>;
  }
  if (dimension === "HOUR" || dimension === "SHIFT") {
    const hourly = dimension === "HOUR";
    const bars = hourly ? Array.from({ length: 24 }, (_, i) => ({
      name: String(i).padStart(2, "0"), amount: group.find(r => Number(r.label) === i)?.amount ?? 0,
    })) : points.slice(0, 10);
    return <div>
      <p className="text-sm text-slate-600">{hourly ? "Tiền thu theo giờ" : "Tối đa 10 ca có tiền thu cao nhất"} · Cao nhất {formatVnd(points[0].amount)}</p>
      <div className="overflow-x-auto"><ol className="mt-3 flex h-48 min-w-[580px] gap-1">
        {bars.map((p, i) => <li key={i} className="flex min-w-0 flex-1 flex-col justify-end text-center text-xs"
          title={p.name + " · " + display(p.amount)} aria-label={p.name + " · " + display(p.amount)}>
          <div className="mx-auto mb-1 w-full max-w-12 rounded-t bg-blue-600" style={{height: p.amount / points[0].amount * 86 + "%"}} />
          {hourly ? p.name : "Ca " + (i + 1)}
        </li>)}
      </ol></div>
    </div>;
  }
  return <ol className="space-y-3">{points.slice(0, 10).map((p, i) => <li key={i}>
    <div className="flex flex-wrap justify-between gap-1 text-sm"><span>{p.name}</span><strong>{display(p.amount)}</strong></div>
    <div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600" style={{width: p.amount / points[0].amount * 100 + "%"}} /></div>
  </li>)}</ol>;
}
