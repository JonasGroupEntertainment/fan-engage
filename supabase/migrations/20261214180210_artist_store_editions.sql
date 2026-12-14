insert into storage.buckets(id,name,public) values('fan-paid-assets','fan-paid-assets',false);
create table public.store_editions(
 offer_id uuid primary key references public.offers(id) on delete restrict,
 community_id text not null references public.communities(slug),
 kind text not null check(kind in ('bundle','merch','digital','vip')),
 units int not null check(units between 1 and 1000000),
 cost int not null check(cost>=0),
 fee int not null check(fee>=0),
 fixed_cost int not null check(fixed_cost>=0),
 contents text not null,
 delivery text not null,
 event_at timestamptz,
 check(kind<>'vip' or event_at is not null),
 check(kind<>'digital' or delivery like community_id||'/%')
);
create table public.store_orders(
 id uuid primary key default gen_random_uuid(),
 community_id text not null references public.communities(slug),
 offer_id uuid not null references public.store_editions(offer_id),
 fan_id uuid not null references public.fans(id) on delete restrict,
 state text not null default 'held' check(state in ('held','expired','paid','fulfilled','refunded')),
 amount int not null check(amount>=100),
 refund int not null default 0 check(refund>=0 and refund<=amount),
 session_id text unique, intent text unique, paid_at timestamptz,
 delivered_at timestamptz, created_at timestamptz not null default now()
);
create unique index store_one_per_fan on public.store_orders(fan_id,offer_id) where state<>'expired';
create index store_queue on public.store_orders(state,created_at);
create index store_artist on public.store_orders(community_id,created_at);
alter table public.store_orders enable row level security;
alter table public.store_editions enable row level security;
revoke all on public.store_orders,public.store_editions from public,anon,authenticated;
grant select,insert,update on public.store_orders,public.store_editions to service_role;
create function public.is_store_product(product uuid) returns boolean
 language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.store_editions d where d.offer_id=product)
$$;
revoke all on function public.is_store_product(uuid) from public;
grant execute on function public.is_store_product(uuid) to anon,authenticated,service_role;
create policy store_server_records on public.purchases as restrictive for insert to authenticated,anon
 with check(not public.is_store_product(offer_id));

create function public.store_draft(artist text, item jsonb) returns uuid language plpgsql set search_path='' as $$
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

create function public.store_hold(artist text, product uuid, buyer uuid) returns uuid language plpgsql set search_path='' as $$
declare price int; order_key uuid;
begin
 if not exists(select 1 from public.fan_community_memberships m join public.fans f on f.id=m.fan_id
 join public.artists a on a.slug=m.community_id where m.community_id=artist and m.fan_id=buyer and m.status='active' and not f.suspended and a.active) then raise exception 'membership required';end if;
 update public.offers o set inventory=inventory-1 from public.store_editions d
 where o.id=product and d.offer_id=o.id and o.community_id=artist and d.community_id=artist
 and o.active and o.inventory>0 and o.starts_at<=now() and o.ends_at>now()
 and (d.kind<>'vip' or d.event_at>now()) returning o.price_cents into price;
 if price is null then raise exception 'unavailable'; end if;
 insert into public.store_orders(community_id,offer_id,fan_id,amount) values(artist,product,buyer,price) returning id into order_key;
 return order_key;
end $$;

create function public.store_transition(artist text,order_key uuid,operation text,session_key text default null,
 intent_key text default null,total int default null) returns text language plpgsql set search_path='' as $$
declare r public.store_orders; k text; auto boolean;
begin
 select * into strict r from public.store_orders where id=order_key and community_id=artist for update;
 select kind into strict k from public.store_editions where offer_id=r.offer_id and community_id=artist;
 if operation in ('bind','pay','expire') and (nullif(session_key,'') is null or (r.session_id is not null and r.session_id<>session_key)) then raise exception 'session mismatch';end if;
 if operation='bind' then
   update public.store_orders set session_id=session_key where id=r.id;
 elsif operation in ('expire','abandon') then
   if r.state='held' and (operation='expire' or (r.session_id is null and r.created_at<now()-interval '2 hours')) then
    update public.store_orders set state='expired',session_id=session_key where id=r.id;
    update public.offers set inventory=inventory+1 where id=r.offer_id;
   end if;
 elsif operation='pay' then
   if total is distinct from r.amount or nullif(intent_key,'') is null or r.state='expired' or (r.intent is not null and intent_key<>r.intent) then raise exception 'payment mismatch';end if;
   if r.state='held' then
    auto:=k='digital';
    update public.store_orders set state=case when auto then 'fulfilled' else 'paid' end,paid_at=now(),
      delivered_at=case when auto then now() end,session_id=session_key,intent=intent_key where id=r.id;
    insert into public.purchases(id,fan_id,offer_id,community_id,cents_spent,status,created_at,fulfilled_at)
     values(r.id,r.fan_id,r.offer_id,artist,r.amount,(case when auto then 'fulfilled' else 'pending' end)::public.purchase_status,r.created_at,case when auto then now() end);
   end if;
 elsif operation='deliver' then
   if r.state<>'paid' then raise exception 'order not awaiting fulfillment';end if;
   update public.store_orders set state='fulfilled',delivered_at=now() where id=r.id;
   update public.purchases set status='fulfilled',fulfilled_at=now() where id=r.id;
 elsif operation='refund' then
   if r.intent is null or intent_key is distinct from r.intent or total is null or total>r.amount then raise exception 'refund mismatch';end if;
   if total>r.refund then
     update public.store_orders set refund=total,state=case when total=r.amount then 'refunded' else state end where id=r.id;
     update public.purchases set cents_spent=r.amount-total,status=case when total=r.amount then 'refunded'::public.purchase_status else status end where id=r.id;
   end if;
 else raise exception 'invalid operation';end if;
 return (select state from public.store_orders where id=r.id);
end $$;
revoke all on function public.store_draft(text,jsonb) from public,anon,authenticated;
grant execute on function public.store_draft(text,jsonb) to service_role;
revoke all on function public.store_hold(text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.store_hold(text,uuid,uuid) to service_role;
revoke all on function public.store_transition(text,uuid,text,text,text,int) from public,anon,authenticated;
grant execute on function public.store_transition(text,uuid,text,text,text,int) to service_role;