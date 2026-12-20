export interface PosTable {
  id: string;
  orderId?: string;
  orderCode?: string;
  billing?: boolean;
  locked?: boolean;
  name: string;
  area: string;
  status: "AVAILABLE" | "SERVING" | "RESERVED";
  guestCount?: number;
  totalAmount?: number;
}
