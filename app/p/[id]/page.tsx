import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { serverSupabase } from "@/lib/supabase-server";
import { PUBLIC_COLUMNS, UUID, type PublicOrder } from "@/lib/types";
import Pager from "./Pager";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return {
    manifest: `/p/${id}/manifest.webmanifest`,
    icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
    appleWebApp: { capable: true, title: "Meu pedido" },
  };
}

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { data } = await serverSupabase().from("orders").select(PUBLIC_COLUMNS).eq("id", id).maybeSingle();
  if (!data) notFound();
  return <Pager initial={data as PublicOrder} storeName={process.env.NEXT_PUBLIC_STORE_NAME ?? ""} />;
}
