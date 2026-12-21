const labels: Record<string, string> = {
  ACTIVE: "Đang hoạt động", INACTIVE: "Ngừng hoạt động", SUSPENDED: "Tạm ngưng", LOCKED: "Đã khóa",
  CLOSED: "Đã đóng", EXPIRED: "Đã hết hạn", REVOKED: "Đã thu hồi", PENDING: "Chờ xử lý",
  AVAILABLE: "trống", OCCUPIED: "đang phục vụ", BILLING: "chờ thanh toán", RESERVED: "đã đặt trước",
  OUT_OF_SERVICE: "tạm ngừng phục vụ", CLEANING: "đang dọn", DRAFT: "Bản nháp", PUBLISHED: "Đã công bố",
  ARCHIVED: "Đã lưu trữ", PRODUCT_VARIANT: "Phiên bản món", OPTION_ITEM: "Tùy chọn",
  RAW: "Nguyên liệu thô", SEMI_FINISHED: "Bán thành phẩm", PROCESSED: "Bán thành phẩm",
  ACKNOWLEDGED: "Đã ghi nhận", FAILED: "Chưa thành công", RETRY: "Đang thử lại", SENT: "Đã gửi",
  SUPPORT_START: "Bắt đầu hỗ trợ", SUPPORT_END: "Kết thúc hỗ trợ", SUPPORT_REVOKE: "Thu hồi quyền hỗ trợ",
};
export function businessLabel(value?: string | null) {
  return value ? labels[value] ?? value : "Chưa có thông tin";
}
