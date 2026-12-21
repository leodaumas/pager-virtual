import Link from "next/link";

export default function Home() {
  return (
    <main className="wrap">
      <div className="card">
        <h1>Pager virtual</h1>
        <p className="muted">
          O atendente cria o pedido e mostra o QR code. O cliente lê com a câmera e o celular dele vibra e
          toca quando o pedido fica pronto.
        </p>
        <Link href="/balcao"><button>Abrir tela do balcão</button></Link>
      </div>
    </main>
  );
}
