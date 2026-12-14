alter table public.store_editions
  add column preview_visible boolean not null default false,
  add column early_access boolean not null default false,
  add column photos text[] not null default '{}' check(cardinality(photos)<=4);

create table public.store_interest(
 community_id text not null references public.communities(slug) on delete cascade,
 fan_id uuid not null references public.fans(id) on delete cascade,
 target text not null check(target in ('merch','bundle','vip','digital') or target ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'),
 created_at timestamptz not null default now(),
 primary key(community_id,fan_id,target)
);
create index store_interest_target on public.store_interest(community_id,target,fan_id);
alter table public.store_interest enable row level security;
revoke all on public.store_interest from public,anon,authenticated;
grant select,insert,delete on public.store_interest to service_role;

insert into storage.buckets(id,name,public) values('store-gallery','store-gallery',false);
