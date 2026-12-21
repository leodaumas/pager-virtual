import { isCounter } from "@/lib/auth";
import Counter from "./Counter";
import Login from "./Login";

export const dynamic = "force-dynamic";

export default async function BalcaoPage() {
  return (await isCounter()) ? <Counter /> : <Login />;
}
