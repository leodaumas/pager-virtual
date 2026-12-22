-- Notificação push, "chamar de novo" e limite de tentativas do PIN.
-- Só acrescenta coisas: pode ser aplicada com a versão antiga do app no ar.

-- Última vez que o cliente foi chamado (ao marcar Pronto ou em "Chamar de novo")
alter table public.orders add column if not exists called_at timestamptz;

-- Celulares que permitiram notificação, por pedido
create table if not exists public.push_subscriptions (
  order_id uuid not null references public.orders (id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  primary key (order_id, endpoint)
);

-- Par de chaves VAPID, criado pelo app na primeira vez. Uma linha só.
-- Se for apagado, os celulares inscritos deixam de receber.
create table if not exists public.push_keys (
  id boolean primary key default true check (id),
  public_key text not null,
  private_key text not null
);

-- Tentativas de PIN por endereço de rede
create table if not exists public.pin_attempts (
  ip text primary key,
  attempts integer not null,
  window_start timestamptz not null
);

-- Conta a tentativa antes de conferir o PIN, em um comando só, para que
-- tentativas simultâneas não escapem do limite. Devolve o total na janela.
create or replace function public.register_pin_attempt(p_ip text, p_window_seconds integer)
returns integer
language sql
set search_path = ''
as $$
  insert into public.pin_attempts as a (ip, attempts, window_start)
  values (p_ip, 1, now())
  on conflict (ip) do update set
    attempts = case when a.window_start < now() - make_interval(secs => p_window_seconds) then 1 else a.attempts + 1 end,
    window_start = case when a.window_start < now() - make_interval(secs => p_window_seconds) then now() else a.window_start end
  returning attempts;
$$;

-- Nada disso é acessível com a chave pública: só o servidor usa.
alter table public.push_subscriptions enable row level security;
alter table public.push_keys enable row level security;
alter table public.pin_attempts enable row level security;
revoke all on public.push_subscriptions, public.push_keys, public.pin_attempts from anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions, public.push_keys, public.pin_attempts to service_role;
revoke execute on function public.register_pin_attempt(text, integer) from public, anon, authenticated;
grant execute on function public.register_pin_attempt(text, integer) to service_role;
