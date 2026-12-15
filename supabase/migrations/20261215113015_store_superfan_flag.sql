-- Superfan-only access becomes a column instead of a "[Superfan] " prefix on
-- the product title. Renaming a product can no longer change who may buy it,
-- and fans no longer see the prefix.
--
-- Deploy order: the app first, then this migration. Until the migration is
-- applied the new app treats every product as Superfan-only, refuses to save
-- a Superfan-only draft and refuses to publish, so nothing can be sold to the
-- wrong audience in between.
--
-- Drafts saved by the earlier app version carry the restriction in the title.
-- The backfill below runs once, when this migration is applied, over every
-- row in store_editions whatever its age or state (draft, live, paused or
-- closed), so each of them ends up flagged.
alter table public.store_editions
  add column superfan_only boolean not null default false;

-- Carry existing restrictions over, then remove the prefix from those titles.
-- A title that is nothing but the prefix is flagged and left as it is, so no
-- product ends up with an empty title.
update public.store_editions d set superfan_only=true
  from public.offers o
  where o.id=d.offer_id and left(o.title,11)='[Superfan] ';
update public.offers o set title=substr(o.title,12)
  from public.store_editions d
  where d.offer_id=o.id and d.superfan_only and left(o.title,11)='[Superfan] '
   and btrim(substr(o.title,12))<>'';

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

-- Records the first time a product went on sale. Null for a draft that never
-- has. Anything already on sale or already ordered counts as published.
alter table public.store_editions add column first_published_at timestamptz;
update public.store_editions d set first_published_at=now()
  from public.offers o
  where o.id=d.offer_id and (o.active
   or exists(select 1 from public.store_orders r where r.offer_id=d.offer_id));

-- Publishes a product and returns its start time.
--
-- The Superfan early window is the first 24 hours after starts_at, which is
-- fixed when the draft is saved. A draft that waits past its start would have
-- used up the window before going on sale, so the first time a product with
-- early access is published after its start, the start moves to the publish
-- time in the same statement that activates it.
--
-- A product that has been published before (first_published_at is set), or
-- that has an order, keeps its start, so pausing and publishing again never
-- opens a second early window. When the start does move it must leave
-- general access open before sales close, otherwise nothing is published.
create function public.store_publish(artist text, product uuid) returns timestamptz language plpgsql set search_path='' as $$
declare opened timestamptz; moves boolean;
begin
 -- Lock the product, then decide whether this publish moves the start.
 select d.early_access and d.first_published_at is null and o.starts_at<now()
   and not exists(select 1 from public.store_orders r where r.offer_id=o.id and r.state<>'expired')
  into moves
  from public.offers o join public.store_editions d on d.offer_id=o.id
  where o.id=product and o.community_id=artist and d.community_id=artist
  for update of o;
 update public.offers o set active=true,
  starts_at=case when moves then now() else o.starts_at end
 where o.id=product and o.community_id=artist and moves is not null
  and not o.active and o.inventory>0 and o.ends_at>now()
  and (not moves or now()+interval '24 hours'<o.ends_at)
 returning o.starts_at into opened;
 if opened is null then raise exception 'unavailable'; end if;
 update public.store_editions set first_published_at=now()
  where offer_id=product and community_id=artist and first_published_at is null;
 return opened;
end $$;
revoke all on function public.store_publish(text,uuid) from public,anon,authenticated;
grant execute on function public.store_publish(text,uuid) to service_role;
