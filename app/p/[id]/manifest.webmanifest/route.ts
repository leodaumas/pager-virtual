import { NextResponse } from "next/server";
import { UUID } from "@/lib/types";

// No iPhone, o ícone da tela de início abre direto neste pedido
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return new NextResponse(null, { status: 404 });
  return new NextResponse(
    JSON.stringify({
      name: process.env.NEXT_PUBLIC_STORE_NAME || "Pager virtual",
      short_name: "Meu pedido",
      start_url: `/p/${id}`,
      scope: "/",
      display: "standalone",
      background_color: "#f6f5f2",
      theme_color: "#111827",
      icons: [192, 512].map((s) => ({ src: `/icon-${s}.png`, sizes: `${s}x${s}`, type: "image/png" })),
    }),
    { headers: { "Content-Type": "application/manifest+json" } }
  );
}
