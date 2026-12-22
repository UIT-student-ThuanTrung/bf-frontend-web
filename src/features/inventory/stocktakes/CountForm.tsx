import { useState } from "react";
import { reason, type Count, type Line } from "./api";

function localTime(value?: string) {
  if (!value) return "";
  const time = new Date(value);
  return new Date(time.getTime() - time.getTimezoneOffset() * 60000).toISOString().slice(0, 23);
}
export function CountForm({ line, save }: { line: Line; save: (count: Count) => void }) {
  const [places, setPlaces] = useState(() => Array.from({ length: line.parts.length || 1 }, (_, i) => i));
  const [next, increment] = useState(places.length);
  return <form className="space-y-3" onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parts = places.map(i => {
      const field = (name: string) => String(data.get(name + i) ?? "").trim();
      return { locationKey: field("location"), unitName: field("unit"), quantity: Number(field("quantity")),
        observedAt: new Date(field("time")).toISOString(), netPhysicalChange: Number(field("change")),
        reconciliationReference: field("proof") };
    });
    const selected = reason.safeParse(data.get("reason"));
    save({ parts, reasonCode: parts.length && selected.success ? selected.data : undefined });
  }}>
    {places.map((i, index) => {
      const p = line.parts[i];
      return <fieldset className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2" key={i}>
        <legend>Vị trí {index + 1}</legend>
        <label>Khu vực kiểm kê<input required pattern=".*\S.*" maxLength={120} name={"location"+i} defaultValue={p?.locationKey} /></label>
        <label>Số lượng thực tế<input required type="number" min="0" max="999999999.999" step="0.001" name={"quantity"+i} defaultValue={p?.quantity} /></label>
        <label>Đơn vị<select required name={"unit"+i} defaultValue={p?.unitName ?? ""}>
          <option value="">Chọn đơn vị</option>
          {Object.entries(line.snapshotUnits).map(([unit, factor]) =>
            <option key={unit} value={unit}>{unit} × {factor} {line.baseUnit}</option>)}
        </select></label>
        <label>Thời điểm đếm<input required type="datetime-local" step="0.001" name={"time"+i} defaultValue={localTime(p?.observedAt)} /></label>
        <p className="inventory-meta">Tính từ lúc bắt đầu kiểm kê đến lúc đếm tại vị trí này. Nhập thêm 2, xuất 5 thì ghi -3. Nếu tăng 2 thì ghi 2. Không thay đổi thì ghi 0.</p>
        <label>Số lượng tăng hoặc giảm từ đầu đợt kiểm kê ({line.baseUnit}, có dấu)<input required type="number" min="-999999999.999" max="999999999.999" step="0.001" name={"change"+i} defaultValue={p?.netPhysicalChange} /></label>
        <label>Mã phiếu hoặc thông tin đối chiếu<input required pattern=".*\S.*" maxLength={500} name={"proof"+i} defaultValue={p?.reconciliationReference} /></label>
        <button type="button" onClick={() => setPlaces(places.filter(value => value !== i))}>Bỏ vị trí</button>
      </fieldset>;
    })}
    <button type="button" disabled={places.length >= 1000} onClick={() => { setPlaces([...places, next]); increment(next + 1); }}>Thêm vị trí</button>
    {places.length ? <label>Lý do chênh lệch<select name="reason" defaultValue={line.reasonCode ?? ""}>
      <option value="">Không lệch</option><option value="PREP_LOSS">Hao hụt chế biến</option>
      <option value="SPOILAGE">Hư hỏng</option><option value="COUNT_ERROR">Đếm sai</option>
      <option value="UNKNOWN">Chưa rõ</option>
    </select></label> : <p role="alert">Lưu khi không có vị trí sẽ đưa dòng về chưa đếm.</p>}
    <button className="primary">{places.length ? "Lưu kết quả kiểm kê" : "Xác nhận bỏ số đếm"}</button>
  </form>;
}
