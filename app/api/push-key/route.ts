import { NextResponse } from "next/server";
import { pushKeys } from "@/lib/push";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ key: (await pushKeys()).public_key });
  } catch (e) {
    console.error("[push]", e);
    return NextResponse.json({ error: "indisponível" }, { status: 503 });
  }
}
