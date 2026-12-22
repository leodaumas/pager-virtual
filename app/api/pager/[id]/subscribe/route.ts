import { NextResponse } from "next/server";
import { isPushEndpoint } from "@/lib/push";
import { serverSupabase } from "@/lib/supabase-server";
import { UUID } from "@/lib/types";

const MAX_PHONES = 5;
const KEY = /^[A-Za-z0-9_-]+={0,2}$/;

function isKey(value: unknown, bytes: number): value is string {
  return typeof value === "string" && KEY.test(value) && Buffer.from(value, "base64url").length === bytes;
}

// Guarda o celular que permitiu notificação para este pedido
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "não encontrado" }, { status: 404 });
  const sub = await req.json().catch(() => null);
  const p256dh = sub?.keys?.p256dh;
  const auth = sub?.keys?.auth;
  if (!isPushEndpoint(sub?.endpoint) || !isKey(p256dh, 65) || !isKey(auth, 16)) {
    return NextResponse.json({ error: "inscrição inválida" }, { status: 400 });
  }

  const db = serverSupabase();
  const { data: order } = await db.from("orders").select("status").eq("id", id).maybeSingle();
  if (!order || order.status === "delivered") return NextResponse.json({ error: "não encontrado" }, { status: 404 });

  const { count, error: countError } = await db
    .from("push_subscriptions")
    .select("*", { count: "exact", head: true })
    .eq("order_id", id)
    .neq("endpoint", sub.endpoint);
  if (countError) return NextResponse.json({ error: "erro ao salvar" }, { status: 500 });
  if ((count ?? 0) >= MAX_PHONES) return NextResponse.json({ error: "limite de celulares" }, { status: 409 });

  const { error } = await db.from("push_subscriptions").upsert({ order_id: id, endpoint: sub.endpoint, p256dh, auth });
  if (error) return NextResponse.json({ error: "erro ao salvar" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
