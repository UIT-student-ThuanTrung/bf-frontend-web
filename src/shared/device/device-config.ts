/**
 * Cấu hình thiết bị dùng chung (POS, KDS): mã gian hàng đã xác định ở bước thiết lập.
 * Đây không phải bí mật, nên được phép lưu trên thiết bị. Token và PIN KHÔNG được lưu ở đây.
 */
export interface DeviceConfig {
  tenantCode: string;
  tenantId: string;
  tenantName: string;
}

const STORAGE_KEY = "bf.device.v1";

export function getDeviceConfig(): DeviceConfig | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DeviceConfig>;
    if (
      typeof parsed.tenantCode === "string" &&
      typeof parsed.tenantId === "string" &&
      typeof parsed.tenantName === "string"
    ) {
      return { tenantCode: parsed.tenantCode, tenantId: parsed.tenantId, tenantName: parsed.tenantName };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveDeviceConfig(config: DeviceConfig): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

export function clearDeviceConfig(): void {
  window.localStorage.removeItem(STORAGE_KEY);
}
