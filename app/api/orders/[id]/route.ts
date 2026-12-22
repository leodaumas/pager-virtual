import { after, NextResponse } from "next/server";
import { isCounter } from "@/lib/auth";
import { notifyOrder } from "@/lib/notify";
import { serverSupabase } from "@/lib/supabase-server";
import { UUID, type Order } from "@/lib/types";

const STATUSES = ["preparing", "ready", "delivered"] as const;

// Muda o status (pronto, entregue ou de volta para preparo) ou chama o cliente de novo
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isCounter())) return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "pedido inválido" }, { status: 400 });
  const { status, call } = await req.json().catch(() => ({}));

  const now = new Date().toISOString();
  const patch: Partial<Order> = {};
  if (call === true) {
    patch.called_at = now;
  } else {
    if (!STATUSES.includes(status)) return NextResponse.json({ error: "status inválido" }, { status: 400 });
    patch.status = status;
    if (status === "ready") Object.assign(patch, { ready_at: now, called_at: now });
    if (status === "delivered") patch.delivered_at = now;
    if (status === "preparing") Object.assign(patch, { ready_at: null, delivered_at: null, called_at: null });
  }

  const db = serverSupabase();
  let query = db.from("orders").update(patch).eq("id", id);
  if (call === true) query = query.eq("status", "ready");
  const { data, error } = await query.select("*").maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) {
    return call === true
      ? NextResponse.json({ error: "Este pedido não está mais aguardando retirada" }, { status: 409 })
      : NextResponse.json({ error: "Pedido não encontrado" }, { status: 404 });
  }

  const order = data as Order;
  // O balcão recebe a resposta na hora; os avisos saem em seguida
  after(async () => {
    await notifyOrder(order, call === true || status === "ready");
    if (order.status === "delivered") await db.from("push_subscriptions").delete().eq("order_id", id);
  });
  return NextResponse.json({ order });
}
