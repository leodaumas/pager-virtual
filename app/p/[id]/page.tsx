import { notFound } from "next/navigation";
import { serverSupabase } from "@/lib/supabase-server";
import type { Order } from "@/lib/types";
import Pager from "./Pager";

export const dynamic = "force-dynamic";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data } = await serverSupabase().from("orders").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  return <Pager initial={data as Order} storeName={process.env.NEXT_PUBLIC_STORE_NAME ?? ""} />;
}
