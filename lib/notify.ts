import "server-only";
import { pushOrder } from "./push";
import { serverSupabase } from "./supabase-server";
import type { Order } from "./types";

// Diz à página aberta do cliente para buscar o pedido de novo. Não leva dados do pedido.
async function pingPage(id: string) {
  const db = serverSupabase();
  const channel = db.channel(`order-${id}`);
  try {
    await channel.httpSend("changed", {}, { timeout: 5000 });
  } finally {
    await db.removeChannel(channel);
  }
}

export async function notifyOrder(order: Order, call: boolean) {
  const results = await Promise.allSettled([pingPage(order.id), call ? pushOrder(order) : null]);
  for (const r of results) if (r.status === "rejected") console.error("[aviso]", r.reason);
}
