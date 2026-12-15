-- Returns a held order to stock straight away when checkout could not start.
-- Only acts on the buyer's own order while it is held with no payment session
-- recorded. Any other order is left as it is. Safe to call more than once.
create function public.store_release(artist text,order_key uuid,buyer uuid) returns text language plpgsql set search_path='' as $$
declare r public.store_orders;
begin
 select * into strict r from public.store_orders where id=order_key and community_id=artist and fan_id=buyer for update;
 if r.state='held' and r.session_id is null then
  update public.store_orders set state='expired' where id=r.id;
  update public.offers set inventory=inventory+1 where id=r.offer_id;
 end if;
 return (select state from public.store_orders where id=r.id);
end $$;
revoke all on function public.store_release(text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.store_release(text,uuid,uuid) to service_role;
