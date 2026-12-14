create table public.fan_acquisition_visits (
 id uuid primary key default gen_random_uuid(),
 community_id text not null references public.communities(slug) on delete cascade,
 channel text not null check(channel in ('instagram','tiktok','youtube','concert','other')),
 campaign text not null check(campaign ~ '^[a-z0-9_-]{1,48}$'),
 medium text not null check(medium in ('link','qr')),
 visited_at timestamptz not null default now(),
 fan_id uuid references public.fans(id) on delete cascade,
 unique(community_id,fan_id)
);
create index fan_acquisition_window on public.fan_acquisition_visits(community_id,visited_at,id);
alter table public.fan_acquisition_visits enable row level security;
revoke all on public.fan_acquisition_visits from public,anon,authenticated;
grant select,insert,update,delete on public.fan_acquisition_visits to service_role;