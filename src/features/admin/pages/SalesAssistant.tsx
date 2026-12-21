import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { ApiError, apiClient } from "@/shared/api/client";
import type { components } from "@/shared/api/generated/schema";
import { useActiveBranch } from "@/shared/auth/branch-context";

const endpoint = "/api/v1/ai/sales/questions";
const answer = z.object({
  question: z.string(), askedAt: z.iso.datetime({ offset: true }),
  status: z.enum(["ANSWER", "REFUSE", "CLARIFY", "EMPTY"]),
  from: z.iso.date().nullish().transform(v => v ?? undefined),
  to: z.iso.date().nullish().transform(v => v ?? undefined),
  message: z.string(),
  results: z.array(z.object({
    criterion: z.string(), unit: z.string(), answer: z.string(),
    points: z.array(z.object({ label: z.string(), value: z.int() })),
  })),
}) satisfies z.ZodType<components["schemas"]["Ai_Answer"]>;
type Answer = z.infer<typeof answer>;
const examples = [
  "Hôm nay món nào bán chạy nhất và tổng doanh thu tiền mặt là bao nhiêu?",
  "7 ngày qua doanh thu, giảm giá và hoàn tiền là bao nhiêu?",
  "30 ngày qua bán được bao nhiêu món? Top 5 món bán chạy?",
];
const day = (date: string) => date.split("-").reverse().join("/");

function ResponseCard({ data }: { data: Answer }) {
  const totals = data.results.filter(r => r.unit === "đ").flatMap(r => r.points);
  const maxMoney = Math.max(1, ...totals.map(p => Math.abs(p.value)));
  return <div className="space-y-3 rounded-xl border border-blue-100 bg-blue-50/50 p-4">
    {data.from && data.to && <p className="font-semibold">Kỳ báo cáo · {day(data.from)} – {day(data.to)}</p>}
    <p>{data.message}</p>
    {data.results.map(r => {
      const max = r.unit === "đ" ? maxMoney : Math.max(1, ...r.points.map(p => p.value));
      return <div key={r.criterion} className="space-y-2">
        <p className="break-words">{r.criterion} · <strong>{r.answer}</strong></p>
        {r.points.map((p, i) => <div key={i}>
          {r.points.length > 1 && <p className="flex justify-between gap-2">
            <span className="break-words">{p.label}</span>
            <span className="shrink-0">{p.value.toLocaleString("vi-VN")} {r.unit}</span>
          </p>}
          <div className="h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
            <div className={p.value < 0 ? "h-full bg-amber-600" : "h-full bg-blue-600"}
              style={{ width: Math.abs(p.value) * 100 / max + "%" }} />
          </div>
        </div>)}
      </div>;
    })}
  </div>;
}

function explain(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 429) return "Đã đạt giới hạn hỏi đáp. Hãy đợi một phút rồi thử lại.";
    if (error.status === 403 || error.status === 401) return "Kiểm tra tài khoản chủ cửa hàng và chi nhánh đang chọn.";
    if (error.status === 504) return "Trợ lý chưa phản hồi kịp. Bạn có thể xem báo cáo bên dưới.";
  }
  return "Chưa thể trả lời. Bạn vẫn có thể dùng báo cáo bán hàng bên dưới.";
}

export function SalesAssistant({ scope }: { scope: string }) {
  const { branch } = useActiveBranch();
  const [text, setText] = useState("");
  const history = useQuery({
    queryKey: ["sales-questions", scope], gcTime: 0, retry: false,
    queryFn: async ({ signal }) => answer.array().parse(await apiClient(endpoint, { signal })),
  });
  const ask = useMutation({
    retry: false, gcTime: 0,
    mutationFn: async (question: string) => answer.parse(await apiClient(endpoint, { method: "POST", body: { question } })),
    onSuccess: data => { if (data.status !== "REFUSE") void history.refetch(); },
  });
  return <section className="space-y-4 rounded-xl border bg-white p-4 sm:p-6" aria-label="Trợ lý bán hàng">
    <h2 className="text-lg font-semibold">Hỏi trợ lý bán hàng · {branch?.branchName ?? "Chi nhánh đang chọn"}</h2>
    <p className="text-sm text-slate-600">Gemini phân tích câu hỏi. Số liệu lấy từ báo cáo của chi nhánh. Không nhập thông tin cá nhân hoặc bí mật.</p>
    <div className="flex flex-wrap gap-2">
      {examples.map(q => <button type="button" key={q} disabled={ask.isPending}
        className="rounded-xl border px-3 py-2 text-left text-sm text-blue-800 hover:bg-blue-50"
        onClick={() => { ask.reset(); setText(q); }}>{q}</button>)}
    </div>
    <form className="space-y-2" onSubmit={event => {
      event.preventDefault();
      if (text.trim() && !ask.isPending) ask.mutate(text.trim());
    }}>
      <label className="block font-medium" htmlFor="sales-question">Câu hỏi của bạn</label>
      <textarea id="sales-question" maxLength={300} rows={2} disabled={ask.isPending} value={text}
        className="w-full rounded-lg border border-slate-300 p-3" placeholder="Ví dụ, hôm qua thu được bao nhiêu tiền mặt?"
        onChange={e => { ask.reset(); setText(e.target.value); }} />
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-slate-500">{text.length}/300</span>
        <button className="rounded-lg bg-blue-700 px-5 py-2 font-medium text-white disabled:opacity-50"
          disabled={!text.trim() || ask.isPending}>{ask.isPending ? "Đang phân tích…" : "Hỏi trợ lý"}</button>
      </div>
    </form>
    <div aria-live="polite">
      {ask.isError && <p role="alert">{explain(ask.error)}</p>}
      {ask.data && <ResponseCard data={ask.data} />}
    </div>
    <details>
      <summary className="cursor-pointer font-medium">Lịch sử hỏi đáp gần đây</summary>
      {history.isPending ? <p>Đang tải lịch sử…</p> : history.isError ?
        <button onClick={() => void history.refetch()}>Chưa tải được lịch sử. Thử lại</button> :
        !history.data.length ? <p>Chưa có câu hỏi được lưu ở chi nhánh này.</p> :
        history.data.map(item => <details className="my-3" key={item.askedAt}>
          <summary className="cursor-pointer break-words py-2">{item.question} · {new Date(item.askedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</summary>
          <ResponseCard data={item} />
        </details>)}
    </details>
  </section>;
}
