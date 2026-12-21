import { useState } from "react";

export function CopyReference({ value, label = "Sao chép mã tra cứu" }: { value: string; label?: string }) {
  const [feedback, setFeedback] = useState("");
  return <div>
    <button type="button" onClick={async () => {
      try {
        await navigator.clipboard.writeText(value);
        setFeedback("Đã sao chép.");
      } catch {
        setFeedback("Trình duyệt chưa cho phép sao chép.");
      }
    }}>{label}</button>
    {feedback && <span role="status" className="ml-2 text-sm">{feedback}</span>}
  </div>;
}
