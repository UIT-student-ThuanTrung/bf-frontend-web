// MOCK: thay bằng API báo cáo tổng hợp khi report-service/order-service sẵn sàng.
export const dashboardStats = {
  revenueToday: 12450000,
  revenueChangePct: 15.3,
  posOrders: 84,
  tablesServing: 12,
  staffOnShift: 6,
  cashiersOnShift: 4,
  kitchenOnShift: 2,
  lowStockItems: ["Sữa tươi", "Trà đen"],
} as const;
