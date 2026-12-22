export type OrderStatus = "preparing" | "ready" | "delivered";

export type Order = {
  id: string;
  number: number;
  label: string | null;
  status: OrderStatus;
  created_at: string;
  ready_at: string | null;
  delivered_at: string | null;
  called_at: string | null;
};

// O que a página do cliente recebe
export type PublicOrder = Pick<Order, "id" | "number" | "label" | "status" | "called_at">;

export const PUBLIC_COLUMNS = "id, number, label, status, called_at";

export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
