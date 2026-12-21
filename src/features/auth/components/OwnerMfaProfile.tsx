import { MessageBox } from "@/shared/ui/MessageBox";
import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { beginOwnerEnrollment, confirmOwnerEnrollment, type OwnerMfaEnrollment } from "../api/owner-mfa-api";
import { OwnerMfaCodes, OwnerMfaTotpInput } from "./OwnerMfaFields";
import { endSession, setBootstrapBlocked, setSessionNotice } from "@/shared/auth/session";
import { useAction } from "@/shared/lib/use-action";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

export function OwnerMfaProfile() {
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [enrollment, setEnrollment] = useState<OwnerMfaEnrollment | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const { busy, message, run, setMessage } = useAction();
  const navigate = useNavigate();

  useEffect(() => {
    if (!enrollment) return;
    const timeout = window.setTimeout(() => {
      setEnrollment(null);
      setCode("");
      setMessage("Bước thiết lập đã hết hạn. Vui lòng nhập lại mật khẩu.");
    }, Math.max(0, Date.parse(enrollment.expiresAt) - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [enrollment, setMessage]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(async signal => {
      try {
        if (!enrollment) {
          setEnrollment(await beginOwnerEnrollment(password, signal));
        } else {
          if (Date.parse(enrollment.expiresAt) <= Date.now()) {
            throw new Error("Bước thiết lập đã hết hạn. Vui lòng nhập lại mật khẩu.");
          }
          const result = await confirmOwnerEnrollment(enrollment.enrollmentToken, code, signal);
          setEnrollment(null);
          setBackupCodes(result.backupCodes);
        }
      } finally {
        setPassword("");
        setCode("");
      }
    });
  }

  function close() {
    setBackupCodes([]);
    setBootstrapBlocked(true);
    endSession();
    setSessionNotice("Đã thiết lập xác thực hai bước. Vui lòng đăng nhập lại.");
    navigate("/login", { replace: true });
  }

  if (backupCodes.length > 0) {
    return <section className="rounded-xl border bg-white p-6">
      <h2 className="mb-3 text-base font-semibold">Xác thực hai bước đã bật</h2>
      <OwnerMfaCodes codes={backupCodes} onDone={close} />
    </section>;
  }

  return <form onSubmit={submit} className="space-y-4 rounded-xl border bg-white p-6">
    <h2 className="text-base font-semibold">Thiết lập xác thực hai bước</h2>
    {enrollment ? <>
      <p className="break-all">Nhập khóa thiết lập vào ứng dụng xác thực: <strong>{enrollment.secret}</strong></p>
      <OwnerMfaTotpInput code={code} onChange={setCode} pending={busy} />
    </> : <Input id="owner-mfa-password" type="password" autoComplete="current-password" label="Mật khẩu hiện tại"
      required disabled={busy} value={password} onChange={event => setPassword(event.target.value)} />}
    {message && <MessageBox tone="error">{message}</MessageBox>}
    <Button type="submit" disabled={busy}>
      {busy ? "Đang xác thực…" : enrollment ? "Bật xác thực hai bước" : "Tiếp tục"}
    </Button>
    {enrollment && <Button type="button" variant="secondary" disabled={busy} onClick={() => {
      setEnrollment(null);
      setCode("");
      setMessage("");
    }}>Hủy thiết lập</Button>}
  </form>;
}
