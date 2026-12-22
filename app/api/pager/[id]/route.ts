import { NextResponse } from "next/server";
import { serverSupabase } from "@/lib/supabase-server";
import { PUBLIC_COLUMNS, UUID } from "@/lib/types";

// Um pedido, para quem tem o link do QR. Não existe listagem pública.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "não encontrado" }, { status: 404 });
  const { data, error } = await serverSupabase().from("orders").select(PUBLIC_COLUMNS).eq("id", id).maybeSingle();
  if (error) return NextResponse.json({ error: "erro ao buscar" }, { status: 500 });
  if (!data) return NextResponse.json({ error: "não encontrado" }, { status: 404 });
  return NextResponse.json({ order: data }, { headers: { "Cache-Control": "no-store" } });
}
