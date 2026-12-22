import "server-only";
import { generateVAPIDKeys, sendNotification } from "web-push";
import { serverSupabase } from "./supabase-server";
import type { Order } from "./types";

type Keys = { public_key: string; private_key: string };
let cached: Keys | null = null;

// As chaves ficam no banco para não exigir configuração na hospedagem.
export async function pushKeys(): Promise<Keys> {
  if (cached) return cached;
  const db = serverSupabase();
  const read = async () => {
    const { data, error } = await db.from("push_keys").select("public_key, private_key").maybeSingle();
    if (error) throw new Error(error.message);
    return data as Keys | null;
  };
  let keys = await read();
  if (!keys) {
    const k = generateVAPIDKeys();
    // Se dois servidores criarem ao mesmo tempo, vale a primeira linha gravada
    const { error } = await db
      .from("push_keys")
      .upsert({ id: true, public_key: k.publicKey, private_key: k.privateKey }, { onConflict: "id", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
    keys = await read();
  }
  if (!keys) throw new Error("chaves de push indisponíveis");
  return (cached = keys);
}

// O servidor faz uma requisição para este endereço, então só aceita os serviços de push conhecidos.
export function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1000) return false;
  try {
    const u = new URL(value);
    return (
      u.protocol === "https:" &&
      !u.port &&
      !u.username &&
      (u.hostname === "fcm.googleapis.com" ||
        [".push.services.mozilla.com", ".notify.windows.com", ".push.apple.com"].some((d) => u.hostname.endsWith(d)))
    );
  } catch {
    return false;
  }
}

function subject() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}` : "https://github.com/leodaumas/pager-virtual";
}

// Avisa os celulares do pedido. Falha de push não impede o balcão de seguir.
export async function pushOrder(order: Order) {
  const db = serverSupabase();
  const { data: subs, error } = await db.from("push_subscriptions").select("*").eq("order_id", order.id);
  if (error) return console.error("[push]", error.message);
  if (!subs?.length) return;
  const keys = await pushKeys();
  const store = process.env.NEXT_PUBLIC_STORE_NAME;
  const body = JSON.stringify({
    title: `Pedido ${order.number} pronto!`,
    body: store ? `Pode retirar no balcão. ${store}` : "Pode retirar no balcão.",
    id: order.id,
  });
  await Promise.all(
    subs.map(async (s) => {
      try {
        await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, {
          TTL: 3600,
          urgency: "high",
          timeout: 8000,
          vapidDetails: { subject: subject(), publicKey: keys.public_key, privateKey: keys.private_key },
        });
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        console.error("[push] falhou", new URL(s.endpoint).hostname, status ?? (e as Error).message);
        // 404/410: o cliente tirou a permissão ou a inscrição venceu
        if (status === 404 || status === 410) {
          await db.from("push_subscriptions").delete().eq("order_id", order.id).eq("endpoint", s.endpoint);
        }
      }
    })
  );
}
