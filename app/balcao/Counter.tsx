"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import type { Order, OrderStatus } from "@/lib/types";

const STATUS_LABEL: Record<OrderStatus, string> = {
  preparing: "Em preparo",
  ready: "Pronto, aguardando retirada",
  delivered: "Entregue",
};

function minutes(from: string, to: string) {
  return (new Date(to).getTime() - new Date(from).getTime()) / 60000;
}

function time(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export default function Counter() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [today, setToday] = useState("");
  const [number, setNumber] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [qrFor, setQrFor] = useState<Order | null>(null);
  const [qrImg, setQrImg] = useState("");
  const [showDelivered, setShowDelivered] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/orders", { cache: "no-store" });
    if (res.status === 401) return location.reload();
    const json = await res.json();
    if (res.ok) {
      setOrders(json.orders);
      setToday(json.today);
    } else setError(json.error ?? "Erro ao carregar pedidos");
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!qrFor) return;
    const url = `${location.origin}/p/${qrFor.id}`;
    QRCode.toDataURL(url, { width: 640, margin: 1 }).then(setQrImg);
  }, [qrFor]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/orders", { method: "POST", body: JSON.stringify({ number, label }) });
    const json = await res.json();
    setBusy(false);
    if (!res.ok) return setError(json.error ?? "Erro ao criar pedido");
    setNumber("");
    setLabel("");
    setOrders((o) => [json.order, ...o]);
    setQrImg("");
    setQrFor(json.order);
  }

  async function update(order: Order, change: { status: OrderStatus } | { call: true }) {
    setError("");
    const res = await fetch(`/api/orders/${order.id}`, { method: "PATCH", body: JSON.stringify(change) });
    const json = await res.json();
    if (!res.ok) return setError(json.error ?? "Erro ao atualizar");
    setOrders((list) => list.map((o) => (o.id === order.id ? json.order : o)));
  }

  async function logout() {
    await fetch("/api/login", { method: "DELETE" });
    location.reload();
  }

  const stats = useMemo(() => {
    const start = today ? new Date(today).getTime() : 0;
    const fromToday = orders.filter((o) => new Date(o.created_at).getTime() >= start);
    const done = fromToday.filter((o) => o.ready_at);
    const avg = done.length ? done.reduce((s, o) => s + minutes(o.created_at, o.ready_at!), 0) / done.length : null;
    return {
      total: fromToday.length,
      waiting: orders.filter((o) => o.status !== "delivered").length,
      avg,
    };
  }, [orders, today]);

  const visible = orders.filter((o) => showDelivered || o.status !== "delivered");

  return (
    <main className="wrap">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <h1>Balcão</h1>
          <span className="muted">{process.env.NEXT_PUBLIC_STORE_NAME}</span>
        </div>
        <button className="secondary" onClick={logout}>Sair</button>
      </div>

      <div className="stats">
        <div className="card stat"><span className="muted">Pedidos hoje</span><b>{stats.total}</b></div>
        <div className="card stat"><span className="muted">Na fila</span><b>{stats.waiting}</b></div>
        <div className="card stat">
          <span className="muted">Tempo médio de preparo</span>
          <b>{stats.avg === null ? "–" : `${Math.round(stats.avg)} min`}</b>
        </div>
      </div>

      <form className="card" onSubmit={create} style={{ marginBottom: 16 }}>
        <h2>Novo pedido</h2>
        <div className="row">
          <input style={{ width: 120 }} inputMode="numeric" placeholder="Nº (auto)" value={number} onChange={(e) => setNumber(e.target.value)} />
          <input style={{ flex: 1 }} placeholder="Nome ou observação (opcional)" value={label} onChange={(e) => setLabel(e.target.value)} />
          <button className="accent" disabled={busy}>Criar e mostrar QR</button>
        </div>
        {error && <p style={{ color: "#c92a2a", marginBottom: 0 }}>{error}</p>}
      </form>

      <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>Pedidos</h2>
        <label className="muted">
          <input type="checkbox" checked={showDelivered} onChange={(e) => setShowDelivered(e.target.checked)} /> mostrar entregues
        </label>
      </div>
      <div className="orders">
        {visible.length === 0 && <p className="muted">Nenhum pedido na fila.</p>}
        {visible.map((o) => (
          <div className="order" key={o.id}>
            <div className="num">{o.number}</div>
            <div className="info">
              <span className={`badge ${o.status}`}>{STATUS_LABEL[o.status]}</span>
              <div className="muted" style={{ fontSize: ".9rem", marginTop: 4 }}>
                {o.label ? `${o.label} · ` : ""}criado às {time(o.created_at)}
                {o.ready_at ? ` · pronto às ${time(o.ready_at)}` : ""}
                {o.ready_at && o.called_at && o.called_at !== o.ready_at ? ` · chamado de novo às ${time(o.called_at)}` : ""}
              </div>
            </div>
            <div className="row">
              {o.status === "preparing" && (
                <>
                  <button className="secondary" onClick={() => { setQrImg(""); setQrFor(o); }}>QR</button>
                  <button className="ready" onClick={() => update(o, { status: "ready" })}>Pronto</button>
                </>
              )}
              {o.status === "ready" && (
                <>
                  <button className="secondary" onClick={() => update(o, { status: "preparing" })}>Desfazer</button>
                  <button className="ready" onClick={() => update(o, { call: true })}>Chamar de novo</button>
                  <button onClick={() => update(o, { status: "delivered" })}>Entregue</button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      {qrFor && (
        <div className="modal" onClick={() => setQrFor(null)}>
          <div className="card" onClick={(e) => e.stopPropagation()}>
            <span className="muted">Pedido</span>
            <div className="bignum">{qrFor.number}</div>
            {qrImg ? <img src={qrImg} alt="QR code do pedido" /> : <div style={{ height: 320 }} />}
            <p className="muted">Peça ao cliente para apontar a câmera do celular e tocar em “Ativar aviso”.</p>
            <button onClick={() => setQrFor(null)}>Fechar</button>
          </div>
        </div>
      )}
    </main>
  );
}
