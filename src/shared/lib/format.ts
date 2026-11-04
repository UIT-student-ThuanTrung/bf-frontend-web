/** Định dạng tiền VND: số nguyên, dấu chấm phân cách hàng nghìn, hậu tố "đ". */
export function formatVnd(amount: number): string {
  return `${amount.toLocaleString("vi-VN")} đ`;
}
