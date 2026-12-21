import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export const COOKIE = "pager_counter";

function secret() {
  return process.env.SUPABASE_SERVICE_ROLE_KEY || "dev-secret";
}

export function tokenFor(pin: string) {
  return createHmac("sha256", secret()).update(`counter:${pin}`).digest("hex");
}

export function pinMatches(pin: string) {
  const expected = process.env.COUNTER_PIN;
  if (!expected) return false;
  const a = Buffer.from(pin);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function isCounter() {
  const pin = process.env.COUNTER_PIN;
  if (!pin) return false;
  const jar = await cookies();
  return jar.get(COOKIE)?.value === tokenFor(pin);
}
