#!/usr/bin/env bash
# Disposable local database only. No production credentials or member data.
set -euo pipefail
export PGPASSWORD=local_test_only
db() { psql -h 127.0.0.1 -p 5432 -U postgres -d store_test -XAtq -v ON_ERROR_STOP=1 "$@"; }
db <<'SQL'
create role anon;
create role authenticated;
create role service_role;
create schema storage;
create table storage.buckets(id text,name text,public boolean);
create type offer_category as enum ('merch','digital','experience');
create type purchase_status as enum ('pending','fulfilled','refunded');
create table communities(slug text primary key);
create table artists(slug text,active boolean);
create table fans(id uuid primary key,suspended boolean default false);
create table fan_community_memberships(community_id text,fan_id uuid,status text);
create table offers(id uuid primary key,community_id text,slug text,title text,description text,category offer_category,price_cents int,inventory int,active boolean,starts_at timestamptz,ends_at timestamptz);
create table purchases(id uuid primary key,fan_id uuid,offer_id uuid,community_id text,cents_spent int,status purchase_status,created_at timestamptz,fulfilled_at timestamptz);
insert into communities values ('test');
insert into artists values ('test',true);
insert into fans(id) values(gen_random_uuid()),(gen_random_uuid());
insert into fan_community_memberships select 'test',id,'active' from fans;
\i supabase/migrations/20261214180210_artist_store_editions.sql
\i supabase/migrations/20261214185655_store_demand.sql
\i supabase/migrations/20261215103332_store_release.sql
-- Products made before the Superfan-only column existed: one restricted by
-- its title prefix, one open, and one that only mentions the word.
select store_draft('test','{"title":"[Superfan] Legacy","kind":"digital","contents":"Test","price":900,"units":1,"cost":0,"fee":60,"fixed":0,"delivery":"test/a.pdf","start":"2020-01-01","end":"2099-01-01"}');
select store_draft('test','{"title":"Open","kind":"digital","contents":"Test","price":900,"units":1,"cost":0,"fee":60,"fixed":0,"delivery":"test/b.pdf","start":"2020-01-01","end":"2099-01-01"}');
select store_draft('test','{"title":"Tour [Superfan] poster","kind":"digital","contents":"Test","price":900,"units":1,"cost":0,"fee":60,"fixed":0,"delivery":"test/c.pdf","start":"2020-01-01","end":"2099-01-01"}');
select store_draft('test','{"title":"[Superfan] ","kind":"digital","contents":"Test","price":900,"units":1,"cost":0,"fee":60,"fixed":0,"delivery":"test/f.pdf","start":"2020-01-01","end":"2099-01-01"}');
update offers set active=true where title='Open';
\i supabase/migrations/20261215110814_store_superfan_flag.sql
do $$ begin
 if (select count(*) from store_editions d join offers o on o.id=d.offer_id where d.superfan_only and o.title='Legacy')<>1 then raise exception 'restriction not carried over'; end if;
 if (select count(*) from store_editions where superfan_only)<>2 then raise exception 'open product restricted'; end if;
 if exists(select 1 from offers where title like '[Superfan] _%') then raise exception 'prefix left on a title'; end if;
 -- A title that is only the prefix stays restricted and is not emptied.
 if not exists(select 1 from store_editions d join offers o on o.id=d.offer_id where d.superfan_only and o.title='[Superfan] ') then raise exception 'bare prefix title'; end if;
 if exists(select 1 from offers where btrim(title)='') then raise exception 'empty title'; end if;
 if not exists(select 1 from offers where title='Tour [Superfan] poster') then raise exception 'title changed'; end if;
 if (select count(*) from store_editions where first_published_at is not null)<>1 then raise exception 'published backfill'; end if;
 delete from store_editions; delete from offers;
 -- New drafts take the restriction from the form, never from the title.
 perform store_draft('test','{"title":"Members","superfan_only":true,"kind":"digital","contents":"Test","price":900,"units":1,"cost":0,"fee":60,"fixed":0,"delivery":"test/d.pdf","start":"2020-01-01","end":"2099-01-01"}');
 perform store_draft('test','{"title":"[Superfan] Typed","superfan_only":false,"kind":"digital","contents":"Test","price":900,"units":1,"cost":0,"fee":60,"fixed":0,"delivery":"test/e.pdf","start":"2020-01-01","end":"2099-01-01"}');
 if not (select d.superfan_only from store_editions d join offers o on o.id=d.offer_id where o.title='Members') then raise exception 'flag not stored'; end if;
 if (select d.superfan_only from store_editions d join offers o on o.id=d.offer_id where o.title='[Superfan] Typed') then raise exception 'title set the flag'; end if;
 if has_function_privilege('authenticated','store_draft(text,jsonb)','execute') or has_function_privilege('anon','store_draft(text,jsonb)','execute')
  or not has_function_privilege('service_role','store_draft(text,jsonb)','execute') then raise exception 'draft grants changed'; end if;
 if (select proconfig from pg_proc where proname='store_draft') is distinct from array['search_path=""'] then raise exception 'search path changed'; end if;
 delete from store_editions; delete from offers;
end $$;
insert into store_interest select 'test',id,'digital',now() from fans;
do $$ begin
 if has_table_privilege('authenticated','store_interest','select') or has_table_privilege('anon','store_interest','insert') then raise exception 'interest exposed'; end if;
 if (select public from storage.buckets where id='store-gallery') then raise exception 'public gallery'; end if;
 begin
 insert into store_interest select 'test',id,'digital',now() from fans;
 raise exception 'duplicate accepted';
 exception when unique_violation then null; end;
end $$;
-- Publishing: the Superfan early window starts when the product goes on sale.
create function pg_temp.edition(early boolean,opens timestamptz,closes timestamptz) returns uuid language plpgsql as $$
declare k uuid;
begin
 k:=store_draft('test',jsonb_build_object('title','Window','kind','digital','contents','Test','price',900,'units',2,'cost',0,'fee',60,'fixed',0,'delivery','test/w.pdf','start',opens,'end',closes));
 update store_editions set early_access=early where offer_id=k;
 return k;
end $$;
create function pg_temp.refused(artist text,product uuid) returns boolean language plpgsql as $$
begin
 perform store_publish(artist,product);
 return false;
exception when others then
 return sqlerrm='unavailable' and not (select active from offers where id=product);
end $$;
do $$
declare k uuid; original timestamptz:=now()-interval '2 days'; opened timestamptz; buyer uuid:=(select id from fans limit 1);
begin
 if has_function_privilege('authenticated','store_publish(text,uuid)','execute') or has_function_privilege('anon','store_publish(text,uuid)','execute')
  or not has_function_privilege('service_role','store_publish(text,uuid)','execute') then raise exception 'publish grants'; end if;
 -- Drafted two days ago, published now: the window starts now, in the statement that activates it.
 k:=pg_temp.edition(true,original,now()+interval '5 days');
 opened:=store_publish('test',k);
 if opened<>now() or not exists(select 1 from offers where id=k and active and starts_at=opened) then raise exception 'window not moved to publish time'; end if;
 if (select first_published_at from store_editions where offer_id=k) is distinct from now() then raise exception 'first publish not recorded'; end if;
 -- Publishing a product that is already on sale changes nothing.
 update offers set starts_at=original where id=k;
 begin perform store_publish('test',k); raise exception 'republished while active';
 exception when others then if sqlerrm<>'unavailable' then raise; end if; end;
 if (select starts_at from offers where id=k)<>original then raise exception 'active product moved'; end if;
 -- Paused and published again: the start stays put whatever the order history.
 update offers set active=false where id=k;
 if store_publish('test',k)<>original then raise exception 'window reopened with no orders'; end if;
 update offers set active=false where id=k;
 insert into store_orders(community_id,offer_id,fan_id,amount,state) values('test',k,buyer,900,'expired');
 if store_publish('test',k)<>original then raise exception 'window reopened after an expired hold'; end if;
 update offers set active=false where id=k;
 update store_orders set state='refunded';
 if store_publish('test',k)<>original then raise exception 'window reopened after a sale'; end if;
 -- A second publish is never refused for a short window, because the start does not move.
 update offers set active=false,ends_at=now()+interval '1 hour' where id=k;
 if store_publish('test',k)<>original then raise exception 'republish refused for a short window'; end if;
 delete from store_orders;
 -- A start that is still ahead is kept.
 k:=pg_temp.edition(true,now()+interval '3 hours',now()+interval '5 days');
 if store_publish('test',k)<>now()+interval '3 hours' then raise exception 'future start moved'; end if;
 -- A future start is not moved, so a short window is not refused either.
 k:=pg_temp.edition(true,now()+interval '1 hour',now()+interval '2 hours');
 if store_publish('test',k)<>now()+interval '1 hour' then raise exception 'unmoved start refused'; end if;
 -- Without early access the start is never touched.
 k:=pg_temp.edition(false,original,now()+interval '5 days');
 if store_publish('test',k)<>original then raise exception 'start moved without early access'; end if;
 -- A moved window must leave general access open before sales close.
 k:=pg_temp.edition(true,original,now()+interval '24 hours');
 if not pg_temp.refused('test',k) then raise exception 'window with no general access published'; end if;
 update offers set ends_at=now()+interval '24 hours 1 second' where id=k;
 if store_publish('test',k)<>now() then raise exception 'valid window refused'; end if;
 -- Other artists, sold out and closed products are refused.
 k:=pg_temp.edition(false,original,now()+interval '5 days');
 if not pg_temp.refused('other',k) then raise exception 'published for another artist'; end if;
 update offers set inventory=0 where id=k;
 if not pg_temp.refused('test',k) then raise exception 'published sold out'; end if;
 update offers set inventory=2,ends_at=now() where id=k;
 if not pg_temp.refused('test',k) then raise exception 'published after close'; end if;
 delete from store_editions; delete from offers;
end $$;
select store_draft('test','{"title":"Test","kind":"digital","contents":"Test","price":900,"units":1,"cost":0,"fee":60,"fixed":0,"delivery":"test/demo.pdf","start":"2020-01-01","end":"2099-01-01"}');
do $$ begin
 if exists(select 1 from store_editions where early_access or preview_visible or superfan_only or cardinality(photos)>0) then raise exception 'unsafe defaults'; end if;
end $$;
update offers set active=true;
SQL
hold() { db -c "select store_hold('test',(select id from offers),(select id from fans order by id offset $1 limit 1))"; }
tmp=$(mktemp -d)
hold 0 >"$tmp/a" 2>"$tmp/ea" & a=$!
hold 1 >"$tmp/b" 2>"$tmp/eb" & b=$!
wins=0
if wait "$a"; then wins=$((wins+1)); else grep unavailable "$tmp/ea"; fi
if wait "$b"; then wins=$((wins+1)); else grep unavailable "$tmp/eb"; fi
test "$wins" = 1
test "$(db -c 'select inventory from offers')" = 0
order=$(cat "$tmp/a" "$tmp/b")
transition() { db -c "select store_transition('test','$order',$1)"; }
for i in 1 2; do test "$(transition "'expire','cs_cancel'")" = expired; done
test "$(db -c 'select inventory from offers')" = 1
order=$(hold 0)
db -c "update store_orders set created_at=now()-interval '3 hours' where id='$order'"
test "$(transition "'abandon'")" = expired
# A hold with no payment session is released at once, only for its own buyer, and only once.
fan() { db -c "select id from fans order by id offset $1 limit 1"; }
release() { db -c "select store_release('test','$order','$(fan "$1")')"; }
test "$(db -c "select has_function_privilege('authenticated','store_release(text,uuid,uuid)','execute') or has_function_privilege('anon','store_release(text,uuid,uuid)','execute')")" = f
order=$(hold 0)
test "$(db -c 'select inventory from offers')" = 0
if release 1 2>/dev/null; then echo "released for another buyer"; exit 1; fi
test "$(db -c 'select inventory from offers')" = 0
for i in 1 2; do test "$(release 0)" = expired; done
test "$(db -c 'select inventory from offers')" = 1
test "$(db -c "select session_id is null from store_orders where id='$order'")" = t
# The same buyer can reserve again straight away. A hold with a session recorded is left alone.
order=$(hold 0)
test "$(transition "'bind','cs_bound'")" = held
test "$(release 0)" = held
test "$(db -c 'select inventory from offers')" = 0
test "$(transition "'expire','cs_bound'")" = expired
test "$(db -c 'select inventory from offers')" = 1
order=$(hold 1)
for i in 1 2; do test "$(transition "'pay','cs_ok','pi_ok',900")" = fulfilled; done
test "$(db -c 'select count(*) from purchases')" = 1
test "$(transition "'refund',null,'pi_ok',200")" = fulfilled
test "$(db -c 'select cents_spent from purchases')" = 700
test "$(transition "'refund',null,'pi_ok',900")" = refunded
test "$(db -c 'select inventory from offers')" = 0
test "$(db -c 'select cents_spent from purchases')" = 0

db <<'SQL'
alter table fans add column is_internal boolean not null default false;
alter table fan_community_memberships add column joined_at timestamptz default now();
create table fan_acquisition_visits(id uuid primary key default gen_random_uuid(),community_id text,fan_id uuid,visited_at timestamptz,channel text,campaign text,medium text,unique(community_id,fan_id));
\i supabase/migrations/20261214191836_artist_ambassadors.sql
do $$
declare owner_id uuid; buyer uuid; crew uuid; stats jsonb; report jsonb;
begin
 if has_table_privilege('authenticated','artist_ambassadors','select') or has_function_privilege('anon','artist_source_sales(text,integer)','execute') then raise exception 'public report';end if;
 select fan_id into buyer from store_orders where paid_at is not null;
 select id into owner_id from fans where id<>buyer;
 insert into artist_ambassadors(community_id,fan_id,enrolled_at) values('test',owner_id,now()-interval '1 day') returning token into crew;
 insert into fan_acquisition_visits(community_id,fan_id,visited_at,channel,campaign,medium,ambassador_token)
 values('test',buyer,now()-interval '1 hour','other','ambassadors','link',crew);
 update fan_community_memberships set joined_at=now();
 update store_orders set created_at=now(),paid_at=now(),refund=200 where paid_at is not null;
 stats:=artist_ambassador_rank('test',owner_id);
 if stats->>'score' is distinct from '1' or stats->>'place' is distinct from '1' then raise exception 'score %',stats;end if;
 report:=artist_source_sales('test',30)->0;
 if report->>'sales' is distinct from '700' or report->>'buyers' is distinct from '1' then raise exception 'refund %',report;end if;
 if artist_source_sales('other',30)<>'[]'::jsonb then raise exception 'cross artist';end if;
 update store_orders set refund=amount where paid_at is not null;
 if artist_source_sales('test',30)->0->>'buyers' is distinct from '0' then raise exception 'refunded buyer';end if;
 update fans set is_internal=true where id=buyer;
 if artist_ambassador_rank('test',owner_id)->>'score' is distinct from '0' then raise exception 'internal';end if;
 update fans set is_internal=false;
 update fan_acquisition_visits set fan_id=owner_id;
 if artist_ambassador_rank('test',owner_id)->>'score' is distinct from '0' then raise exception 'self invite';end if;
 delete from artist_ambassadors;
 if exists(select 1 from fan_acquisition_visits where ambassador_token is not null) then raise exception 'revocation';end if;
end $$;
SQL
