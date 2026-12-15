-- Restores the state before 20261215102321_purchases_server_records.sql.
grant execute on function public.is_store_product(uuid) to anon, authenticated;

grant all on table public.purchases to anon;
grant insert, update, delete, truncate, references, trigger
  on table public.purchases to authenticated;

create policy purchases_self_insert on public.purchases
  for insert with check (auth.uid() = fan_id);
create policy store_server_records on public.purchases as restrictive
  for insert to authenticated, anon
  with check (not public.is_store_product(offer_id));
