-- Superfan-only access becomes a column instead of a "[Superfan] " prefix on
-- the product title. Renaming a product can no longer change who may buy it,
-- and fans no longer see the prefix.
alter table public.store_editions
  add column superfan_only boolean not null default false;

-- Carry existing restrictions over, then remove the prefix from those titles.
update public.store_editions d set superfan_only=true
  from public.offers o
  where o.id=d.offer_id and left(o.title,11)='[Superfan] ';
update public.offers o set title=substr(o.title,12)
  from public.store_editions d
  where d.offer_id=o.id and d.superfan_only and left(o.title,11)='[Superfan] ';

-- Same as the original store_draft, except that it also stores the
-- Superfan-only choice from the admin form. A draft without the key is open.
create or replace function public.store_draft(artist text, item jsonb) returns uuid language plpgsql set search_path='' as $$
declare k uuid:=gen_random_uuid(); n int:=(item->>'units')::int;
begin
 insert into public.offers(id,community_id,slug,title,description,category,price_cents,inventory,active,starts_at,ends_at)
 values(k,artist,'fan-drop-'||k,item->>'title',item->>'contents',
 (case item->>'kind' when 'vip' then 'experience' when 'digital' then 'digital' else 'merch' end)::public.offer_category,
 (item->>'price')::int,n,false,(item->>'start')::timestamptz,(item->>'end')::timestamptz);
 insert into public.store_editions(offer_id,community_id,kind,units,cost,fee,fixed_cost,contents,delivery,event_at,superfan_only)
 values(k,artist,item->>'kind',n,(item->>'cost')::int,(item->>'fee')::int,(item->>'fixed')::int,item->>'contents',item->>'delivery',(item->>'event')::timestamptz,
 coalesce((item->>'superfan_only')::boolean,false));
 return k;
end $$;
revoke all on function public.store_draft(text,jsonb) from public,anon,authenticated;
grant execute on function public.store_draft(text,jsonb) to service_role;
