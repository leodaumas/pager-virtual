import { NextResponse } from "next/server";
import { COOKIE, pinMatches, tokenFor } from "@/lib/auth";
import { serverSupabase } from "@/lib/supabase-server";

const MAX_ATTEMPTS = 10;
const WINDOW_SECONDS = 15 * 60;

export async function POST(req: Request) {
  const { pin } = await req.json().catch(() => ({ pin: "" }));

  // A Vercel define este cabeçalho; o visitante não consegue trocar
  const ip = req.headers.get("x-real-ip") ?? "local";
  const db = serverSupabase();
  const { data: attempts, error } = await db.rpc("register_pin_attempt", { p_ip: ip, p_window_seconds: WINDOW_SECONDS });
  if (error) {
    console.error("[pin]", error.message);
    return NextResponse.json({ error: "Não foi possível conferir o PIN. Tente de novo." }, { status: 503 });
  }
  if (attempts > MAX_ATTEMPTS) {
    return NextResponse.json({ error: "Muitas tentativas. Espere 15 minutos e tente de novo." }, { status: 429 });
  }
  if (typeof pin !== "string" || !pinMatches(pin)) {
    return NextResponse.json({ error: "PIN incorreto" }, { status: 401 });
  }
  await db.from("pin_attempts").delete().eq("ip", ip);

  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, tokenFor(pin), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE);
  return res;
}
