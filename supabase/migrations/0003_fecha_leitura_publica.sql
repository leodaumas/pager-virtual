-- Aplicar DEPOIS que a versão nova do app estiver no ar: a antiga lia a tabela
-- direto do navegador. Sem isto, a chave pública lista todos os pedidos e nomes.
drop policy if exists "orders are readable" on public.orders;
revoke all on public.orders from anon, authenticated;

do $$
begin
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders'
  ) then
    alter publication supabase_realtime drop table public.orders;
  end if;
end $$;
