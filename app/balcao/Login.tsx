"use client";
import { useState } from "react";

export default function Login() {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/login", { method: "POST", body: JSON.stringify({ pin }) });
    setBusy(false);
    if (res.ok) location.reload();
    else setError((await res.json().catch(() => null))?.error ?? "Não foi possível entrar. Tente de novo.");
  }

  return (
    <main className="wrap" style={{ maxWidth: 380 }}>
      <form className="card" onSubmit={submit}>
        <h1>Balcão</h1>
        <p className="muted">Digite o PIN da loja.</p>
        <div className="row">
          <input type="password" inputMode="numeric" autoFocus value={pin} onChange={(e) => setPin(e.target.value)} placeholder="PIN" />
          <button disabled={busy || !pin}>Entrar</button>
        </div>
        {error && <p style={{ color: "#c92a2a" }}>{error}</p>}
      </form>
    </main>
  );
}
