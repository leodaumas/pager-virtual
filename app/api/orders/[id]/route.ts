import { NextResponse } from "next/server";
import { isCounter } from "@/lib/auth";
import { serverSupabase } from "@/lib/supabase-server";

const STATUSES = ["preparing", "ready", "delivered"] as const;

// Muda o status: pronto, entregue ou de volta para preparo
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isCounter())) return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  const { id } = await ctx.params;
  const { status } = await req.json().catch(() => ({}));
  if (!STATUSES.includes(status)) return NextResponse.json({ error: "status inválido" }, { status: 400 });

  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { status };
  if (status === "ready") patch.ready_at = now;
  if (status === "delivered") patch.delivered_at = now;
  if (status === "preparing") Object.assign(patch, { ready_at: null, delivered_at: null });

  const { data, error } = await serverSupabase().from("orders").update(patch).eq("id", id).select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ order: data });
}
