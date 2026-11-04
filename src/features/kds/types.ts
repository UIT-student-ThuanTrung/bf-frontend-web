export interface KitchenTicketItem {
  id: string;
  name: string;
  quantity: number;
  notes?: string;
  status: "PENDING" | "COOKING" | "DONE";
}

export interface KitchenTicket {
  id: string;
  orderNumber: string;
  tableName: string;
  elapsedMinutes: number;
  items: KitchenTicketItem[];
}
