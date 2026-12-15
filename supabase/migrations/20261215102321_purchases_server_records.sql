-- Purchase records are written by the server only (payment webhooks and
-- store settlement run as service_role). Fans keep read access to their
-- own rows through purchases_self_select.
drop policy if exists purchases_self_insert on public.purchases;
drop policy if exists store_server_records on public.purchases;

revoke all on table public.purchases from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.purchases from authenticated;

-- Only the dropped policy used this helper from a client role.
revoke execute on function public.is_store_product(uuid) from anon, authenticated;
