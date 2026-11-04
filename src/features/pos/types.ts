export interface PosTable {
  id: string;
  name: string;
  area: string;
  status: "AVAILABLE" | "SERVING" | "RESERVED";
  guestCount?: number;
  totalAmount?: number;
}
