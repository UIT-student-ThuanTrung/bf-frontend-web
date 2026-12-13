export interface PosTable {
  id: string;
  orderId?: string;
  locked?: boolean;
  name: string;
  area: string;
  status: "AVAILABLE" | "SERVING" | "RESERVED";
  guestCount?: number;
  totalAmount?: number;
}
