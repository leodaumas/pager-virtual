# Pager virtual (MVP)

O atendente cria o pedido no balcão e mostra um QR code. O cliente lê com a câmera,
toca em **Ativar aviso**, e a página dele vibra (Android), toca e pisca quando o
pedido é marcado como **Pronto**. Não precisa instalar app.

Stack: Next.js na **Vercel**, banco e tempo real no **Supabase**. O **Resend**
(e-mail) entra na próxima etapa.

## Telas

- `/balcao`: entra com PIN, cria pedido (número automático ou digitado), mostra o QR,
  marca Pronto / Entregue, e mostra pedidos do dia e tempo médio de preparo.
- `/p/<id>`: página do cliente, aberta pelo QR. Atualiza em tempo real e confere a
  cada 5 segundos caso a conexão caia.

## Colocar no ar

1. **Supabase** (supabase.com, plano grátis): crie um projeto (região São Paulo).
   Em *SQL Editor*, cole e rode `supabase/migrations/0001_orders.sql`.
   Em *Project Settings > API Keys*, copie a chave **publishable** (`sb_publishable_...`)
   e a **secret** (`sb_secret_...`). A URL do projeto fica em *Project Settings > Data API*.
   (As chaves antigas `anon` e `service_role` também funcionam.)
2. **GitHub**: suba esta pasta para um repositório privado.
3. **Vercel** (vercel.com, plano Hobby): *Add New > Project*, importe o repositório e
   preencha as variáveis de `.env.example`:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `COUNTER_PIN` (PIN do balcão) e `NEXT_PUBLIC_STORE_NAME` (nome da loja)
4. Abra `https://<seu-app>.vercel.app/balcao`, crie um pedido e leia o QR com o celular.

## Rodar no computador

```bash
npm install
cp .env.example .env.local   # preencha com as chaves do Supabase
npm run dev                  # http://localhost:3000/balcao
```

Com Docker instalado dá para usar um Supabase local: `npx supabase start` aplica a
migração e mostra as chaves.

## Limitações conhecidas

- O cliente precisa deixar a página aberta. Se bloquear a tela, o aviso aparece ao
  voltar, mas o som só toca com a página na frente.
- No iPhone o Safari não vibra pela página: o aviso é som e tela piscando.
- Um PIN por loja, uma loja por instalação. Contas de loja (login com e-mail) vêm depois.
- A leitura de pedidos é pública pelo id (UUID). Escritas só passam pelo servidor.

## Próximos passos

- Aviso por e-mail (Resend) e notificação push no Android
- WhatsApp e SMS
- Várias lojas com cadastro e login
