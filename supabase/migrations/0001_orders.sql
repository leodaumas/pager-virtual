-- Pedidos do pager virtual
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  number integer not null,
  label text,
  status text not null default 'preparing'
    check (status in ('preparing', 'ready', 'delivered')),
  created_at timestamptz not null default now(),
  ready_at timestamptz,
  delivered_at timestamptz
);

create index if not exists orders_created_at_idx on public.orders (created_at desc);

-- Leitura pública (a página do cliente lê o próprio pedido pelo id, que é um UUID difícil de adivinhar).
-- Escrita só pelo servidor (service role), que ignora o RLS.
alter table public.orders enable row level security;

drop policy if exists "orders are readable" on public.orders;
create policy "orders are readable" on public.orders
  for select to anon, authenticated using (true);

-- Projetos novos do Supabase não expõem tabelas novas à Data API sem GRANT explícito
grant select on public.orders to anon, authenticated;
grant select, insert, update, delete on public.orders to service_role;

-- Liga o tempo real para a tabela
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;
