"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { browserSupabase } from "@/lib/supabase-browser";
import type { Order } from "@/lib/types";

const VIBRATION = [400, 150, 400, 150, 800];

type WakeLockSentinelLike = { release: () => Promise<void> };

export default function Pager({ initial, storeName }: { initial: Order; storeName: string }) {
  const [order, setOrder] = useState<Order>(initial);
  const [armed, setArmed] = useState(false);
  const [alerting, setAlerting] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const wakeLock = useRef<WakeLockSentinelLike | null>(null);
  const loop = useRef<ReturnType<typeof setInterval> | null>(null);
  const prevStatus = useRef(initial.status);

  const beep = useCallback(() => {
    const ctx = audio.current;
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume();
    [0, 0.22, 0.44].forEach((t, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.value = i === 2 ? 1320 : 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      gain.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + t);
      osc.stop(ctx.currentTime + t + 0.2);
    });
  }, []);

  const startAlert = useCallback(() => {
    if (loop.current) return;
    setAlerting(true);
    const ring = () => {
      beep();
      if ("vibrate" in navigator) navigator.vibrate(VIBRATION);
    };
    ring();
    loop.current = setInterval(ring, 2500);
  }, [beep]);

  const stopAlert = useCallback(() => {
    if (loop.current) clearInterval(loop.current);
    loop.current = null;
    setAlerting(false);
    if ("vibrate" in navigator) navigator.vibrate(0);
    document.title = "Pager virtual";
  }, []);

  const requestWakeLock = useCallback(async () => {
    try {
      const wl = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<WakeLockSentinelLike> } }).wakeLock;
      if (wl) wakeLock.current = await wl.request("screen");
    } catch {
      // sem suporte ou negado: segue sem manter a tela acesa
    }
  }, []);

  // Ativar aviso: o toque do cliente libera som e vibração no navegador
  async function arm() {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audio.current = audio.current ?? new Ctx();
    await audio.current.resume();
    // Toque curto para confirmar que o som funciona
    beep();
    if ("vibrate" in navigator) navigator.vibrate(150);
    await requestWakeLock();
    setArmed(true);
  }

  const refresh = useCallback(async () => {
    const { data } = await browserSupabase().from("orders").select("*").eq("id", initial.id).maybeSingle();
    if (data) setOrder(data as Order);
  }, [initial.id]);

  // Tempo real + checagem a cada 5 s, caso a conexão em tempo real caia
  useEffect(() => {
    const channel = browserSupabase()
      .channel(`order-${initial.id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "orders", filter: `id=eq.${initial.id}` },
        (payload) => setOrder(payload.new as Order)
      )
      .subscribe();
    const poll = setInterval(refresh, 5000);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        refresh();
        if (armed) requestWakeLock();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      browserSupabase().removeChannel(channel);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [initial.id, refresh, armed, requestWakeLock]);

  // Dispara o aviso quando o pedido passa para "pronto"
  useEffect(() => {
    const was = prevStatus.current;
    prevStatus.current = order.status;
    if (order.status === "ready" && was !== "ready") startAlert();
    if (order.status !== "ready") stopAlert();
  }, [order.status, startAlert, stopAlert]);

  // Pisca o título da aba enquanto toca
  useEffect(() => {
    if (!alerting) return;
    let on = false;
    const t = setInterval(() => {
      on = !on;
      document.title = on ? "🔔 PEDIDO PRONTO!" : `Pedido ${order.number}`;
    }, 800);
    return () => clearInterval(t);
  }, [alerting, order.number]);

  useEffect(() => () => {
    stopAlert();
    wakeLock.current?.release().catch(() => {});
  }, [stopAlert]);

  const ready = order.status === "ready";
  const delivered = order.status === "delivered";

  return (
    <main className={`client ${ready ? "ready" : ""} ${alerting ? "flash" : ""}`}>
      <div>
        {storeName && <div className="muted" style={{ marginBottom: 12 }}>{storeName}</div>}
        <div className="muted">Pedido</div>
        <div className="bignum">{order.number}</div>
        {order.label && <div className="muted">{order.label}</div>}

        {delivered ? (
          <h2 style={{ marginTop: 24 }}>Pedido entregue. Bom apetite!</h2>
        ) : ready ? (
          <>
            <h1 style={{ marginTop: 24, fontSize: "2.2rem" }}>Seu pedido está pronto!</h1>
            <p>Pode retirar no balcão.</p>
            {alerting && <button className="secondary" style={{ background: "#fff" }} onClick={stopAlert}>Ok, estou indo</button>}
          </>
        ) : (
          <>
            <h2 style={{ marginTop: 24 }} className="dots">Em preparo</h2>
            {!armed ? (
              <>
                <button className="accent" style={{ fontSize: "1.2rem", padding: "16px 28px" }} onClick={arm}>
                  Ativar aviso
                </button>
                <p className="tip muted">Toque para liberar som e vibração. Avisaremos aqui quando o pedido ficar pronto.</p>
              </>
            ) : (
              <p className="tip muted">
                Aviso ativado. Deixe esta página aberta e o volume ligado. No iPhone o celular não vibra pela página, então
                o aviso é por som e pela tela piscando.
              </p>
            )}
          </>
        )}
      </div>
    </main>
  );
}
