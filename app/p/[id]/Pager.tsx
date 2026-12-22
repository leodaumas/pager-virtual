"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { browserSupabase } from "@/lib/supabase-browser";
import type { PublicOrder } from "@/lib/types";

// "ask": dá para pedir; "install": iPhone fora da tela de início; "none": navegador sem suporte
type PushState = "checking" | "ask" | "on" | "install" | "denied" | "failed" | "none";

function pushSupport(): PushState {
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) {
    return Notification.permission === "denied" ? "denied" : "ask";
  }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios ? "install" : "none";
}

function keyBytes(base64url: string) {
  const raw = atob(base64url.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function subscribePush(id: string) {
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const res = await fetch("/api/push-key");
  if (!res.ok) throw new Error("chave indisponível");
  const key = keyBytes((await res.json()).key);
  let sub = await reg.pushManager.getSubscription();
  // Inscrição feita com outra chave nunca receberia nossos avisos
  const old = sub?.options.applicationServerKey;
  if (sub && old && new Uint8Array(old).join() !== key.join()) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const saved = await fetch(`/api/pager/${id}/subscribe`, { method: "POST", body: JSON.stringify(sub) });
  if (!saved.ok) throw new Error("inscrição recusada");
}

const VIBRATION = [400, 150, 400, 150, 800];

type WakeLockSentinelLike = { release: () => Promise<void> };

export default function Pager({ initial, storeName }: { initial: PublicOrder; storeName: string }) {
  const [order, setOrder] = useState<PublicOrder>(initial);
  const [armed, setArmed] = useState(false);
  const [alerting, setAlerting] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const wakeLock = useRef<WakeLockSentinelLike | null>(null);
  const loop = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastCall = useRef(initial.called_at);
  const [push, setPush] = useState<PushState>("checking");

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
    // O pedido de permissão precisa sair direto do toque, antes de qualquer espera
    const permission = push === "ask" ? Notification.requestPermission() : null;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audio.current = audio.current ?? new Ctx();
    await audio.current.resume();
    // Toque curto para confirmar que o som funciona
    beep();
    if ("vibrate" in navigator) navigator.vibrate(150);
    setArmed(true);
    requestWakeLock();
    const answer = await permission;
    if (answer === "granted") await enablePush();
    else if (answer === "denied") setPush("denied");
  }

  const enablePush = useCallback(async () => {
    try {
      await subscribePush(initial.id);
      setPush("on");
    } catch (e) {
      console.error("push", e);
      setPush("failed");
    }
  }, [initial.id]);

  // Quem já permitiu em um pedido anterior não precisa permitir de novo
  useEffect(() => {
    const support = pushSupport();
    setPush(support);
    if (support === "ask" && Notification.permission === "granted" && initial.status !== "delivered") enablePush();
  }, [enablePush, initial.status]);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/pager/${initial.id}`, { cache: "no-store" });
      if (res.ok) setOrder((await res.json()).order);
    } catch {
      // sem internet: tenta de novo na próxima checagem
    }
  }, [initial.id]);

  // Tempo real + checagem a cada 5 s, caso a conexão em tempo real caia
  useEffect(() => {
    const channel = browserSupabase()
      .channel(`order-${initial.id}`)
      .on("broadcast", { event: "changed" }, refresh)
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

  // Dispara o aviso quando o pedido fica pronto e a cada "Chamar de novo"
  useEffect(() => {
    const called = order.called_at !== lastCall.current;
    lastCall.current = order.called_at;
    if (order.status === "ready" && called) startAlert();
    if (order.status !== "ready") stopAlert();
  }, [order.status, order.called_at, startAlert, stopAlert]);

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
                {push === "on"
                  ? "Aviso ativado. Pode bloquear a tela: a notificação chega quando o pedido ficar pronto."
                  : "Aviso ativado. Deixe esta página aberta e o volume ligado."}
              </p>
            )}
            {armed && push === "denied" && (
              <p className="tip muted">
                As notificações estão bloqueadas neste navegador. Para ser avisado com a tela bloqueada, libere nas
                configurações dele.
              </p>
            )}
            {armed && push === "failed" && (
              <p className="tip muted">
                Não foi possível ativar a notificação.{" "}
                <button className="secondary" onClick={enablePush}>Tentar de novo</button>
              </p>
            )}
            {push === "install" && (
              <p className="tip muted">
                No iPhone, para ser avisado com a tela bloqueada: toque em Compartilhar, depois em “Adicionar à Tela de
                Início”. Abra “Meu pedido” pelo ícone novo e toque em “Ativar aviso”.
              </p>
            )}
          </>
        )}
      </div>
    </main>
  );
}
