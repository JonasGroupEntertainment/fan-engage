-- Restores the state before 20261215113015_store_superfan_flag.sql.
-- Run only together with the app version that reads the title prefix.

drop function public.store_publish(text,uuid);
alter table public.store_editions drop column first_published_at;

-- Put the "[Superfan] " prefix back on restricted products before the
-- column that records the restriction is dropped.
update public.offers o set title='[Superfan] '||o.title
  from public.store_editions d
  where d.offer_id=o.id and d.superfan_only and left(o.title,11)<>'[Superfan] ';

create or replace function public.store_draft(artist text, item jsonb) returns uuid language plpgsql set search_path='' as $$
declare k uuid:=gen_random_uuid(); n int:=(item->>'units')::int;
begin
 insert into public.offers(id,community_id,slug,title,description,category,price_cents,inventory,active,starts_at,ends_at)
 values(k,artist,'fan-drop-'||k,item->>'title',item->>'contents',
 (case item->>'kind' when 'vip' then 'experience' when 'digital' then 'digital' else 'merch' end)::public.offer_category,
 (item->>'price')::int,n,false,(item->>'start')::timestamptz,(item->>'end')::timestamptz);
 insert into public.store_editions(offer_id,community_id,kind,units,cost,fee,fixed_cost,contents,delivery,event_at)
 values(k,artist,item->>'kind',n,(item->>'cost')::int,(item->>'fee')::int,(item->>'fixed')::int,item->>'contents',item->>'delivery',(item->>'event')::timestamptz);
 return k;
end $$;
revoke all on function public.store_draft(text,jsonb) from public,anon,authenticated;
grant execute on function public.store_draft(text,jsonb) to service_role;

alter table public.store_editions drop column superfan_only;
