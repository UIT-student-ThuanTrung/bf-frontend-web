import QRCode from "qrcode";

export async function paymentQrImage(code: string, width: number): Promise<string> {
  if (code.startsWith("https://")) {
    const url = new URL(code);
    if (url.origin !== "https://vietqr.app" || url.pathname !== "/img" || url.username || url.password) {
      throw new Error("Địa chỉ ảnh QR không hợp lệ.");
    }
    return url.href;
  }
  return QRCode.toDataURL(code, { width });
}
