import { NextResponse } from "next/server";
import { isCounter } from "@/lib/auth";
import { serverSupabase } from "@/lib/supabase-server";

function startOfToday() {
  // Dia no fuso de Brasília (UTC-3, sem horário de verão)
  const now = new Date(Date.now() - 3 * 3600_000);
  now.setUTCHours(0, 0, 0, 0);
  return new Date(now.getTime() + 3 * 3600_000).toISOString();
}

// Um pedido aberto continua no balcão por até 24 h, mesmo depois da meia-noite
const OPEN_HOURS = 24;

// Pedidos de hoje e os que ainda estão abertos, para a tela do balcão
export async function GET() {
  if (!(await isCounter())) return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  const today = startOfToday();
  const openSince = new Date(Date.now() - OPEN_HOURS * 3600_000).toISOString();
  const { data, error } = await serverSupabase()
    .from("orders")
    .select("*")
    .or(`created_at.gte."${today}",and(status.neq.delivered,created_at.gte."${openSince}")`)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ orders: data, today });
}

// Cria um pedido. Sem número, usa o próximo do dia.
export async function POST(req: Request) {
  if (!(await isCounter())) return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const db = serverSupabase();

  let number = Number.parseInt(String(body.number ?? ""), 10);
  if (!Number.isFinite(number) || number <= 0) {
    const { data } = await db
      .from("orders")
      .select("number")
      .gte("created_at", startOfToday())
      .order("number", { ascending: false })
      .limit(1);
    number = (data?.[0]?.number ?? 0) + 1;
  }
  const label = typeof body.label === "string" && body.label.trim() ? body.label.trim().slice(0, 60) : null;

  const { data, error } = await db.from("orders").insert({ number, label }).select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ order: data });
}
