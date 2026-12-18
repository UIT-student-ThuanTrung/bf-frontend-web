import { Button } from "@/shared/ui/Button";

export function OwnerMfaTotpInput({ code, onChange, pending }: {
  code: string;
  onChange: (code: string) => void;
  pending: boolean;
}) {
  return <label className="block">Mã xác thực
    <input type="password" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6}
      required disabled={pending} className="mt-1 block w-full rounded border p-2"
      value={code} onChange={event => onChange(event.target.value.replace(/[^0-9]/g, ""))} />
  </label>;
}

export function OwnerMfaCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  return <div className="space-y-3">
    <p>Lưu các mã dự phòng ở nơi an toàn. Mỗi mã chỉ dùng được một lần.</p>
    <ul aria-label="Mã dự phòng" className="grid grid-cols-2 gap-2 font-mono">
      {codes.map(code => <li key={code}>{code}</li>)}
    </ul>
    <Button type="button" onClick={onDone}>Đã lưu, về đăng nhập</Button>
  </div>;
}
