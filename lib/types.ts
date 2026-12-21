export type OrderStatus = "preparing" | "ready" | "delivered";

export type Order = {
  id: string;
  number: number;
  label: string | null;
  status: OrderStatus;
  created_at: string;
  ready_at: string | null;
  delivered_at: string | null;
};
