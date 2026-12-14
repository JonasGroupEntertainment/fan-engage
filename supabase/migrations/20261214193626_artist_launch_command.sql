create table public.artist_launch_plans(
 community_id text primary key references public.communities(slug) on delete cascade,
 stage text not null check(stage in ('prelaunch','growth','maintenance','reactivation')),
 campaign text not null check(campaign ~ '^[a-z0-9][a-z0-9_-]{0,37}$' and left(campaign,9)<>'pilot_qa_'),
 launch_at timestamptz,
 tasks text[] not null default '{}',
 targets jsonb not null default '{}',
 caption text not null default '' check(char_length(caption)<=500),
 revision uuid not null default gen_random_uuid()
);
alter table public.artist_launch_plans enable row level security;
revoke all on public.artist_launch_plans from public,anon,authenticated;
grant select,insert,update on public.artist_launch_plans to service_role;
create table public.artist_stage_ranks(
 community_id text not null references public.communities(slug) on delete cascade,
 stage text not null check(stage in ('prelaunch','maintenance','reactivation')),
 week_start date not null,ranked_ids text[] not null,ranked_at timestamptz not null default now(),
 primary key(community_id,stage,week_start)
);
alter table public.artist_stage_ranks enable row level security;
revoke all on public.artist_stage_ranks from public,anon,authenticated;
grant select,insert on public.artist_stage_ranks to service_role;
insert into public.artist_launch_plans(community_id,stage,campaign)
 select slug,'prelaunch','raelynn-launch' from public.communities where slug='raelynn';

create function public.artist_launch_results(artist_key text)
returns jsonb language sql stable security invoker set search_path='' as $$
with plan as (
 select campaign,launch_at from public.artist_launch_plans where community_id=artist_key and launch_at<=now()
), windows as (
 select n,launch_at,least(now(),launch_at+n*interval '24 hours') cutoff,campaign
 from plan cross join unnest(array[1,30,60,90]) n
), visits as (
 select w.n,v.id,m.fan_id,m.joined_at
 from windows w join public.fan_acquisition_visits v on v.community_id=artist_key
 and v.visited_at>=w.launch_at and v.visited_at<w.cutoff
 and (v.campaign=w.campaign or (v.channel='concert' and v.campaign in (w.campaign||'-entrance',w.campaign||'-merch',w.campaign||'-screen',w.campaign||'-exit')))
 left join public.fan_community_memberships m on m.community_id=artist_key and m.fan_id=v.fan_id and m.status='active'
 and m.joined_at>=v.visited_at and m.joined_at<v.visited_at+interval '168 hours' and m.joined_at<w.cutoff
 and exists(select 1 from public.fans f where f.id=m.fan_id and not f.is_internal and not f.suspended)
), counts as (
 select w.n,count(distinct v.id) visits,count(distinct v.fan_id) joins,
 count(distinct o.fan_id) filter(where o.amount>o.refund) buyers,coalesce(sum(o.amount-o.refund),0) sales
 from windows w left join visits v on v.n=w.n
 left join public.store_orders o on o.fan_id=v.fan_id and o.community_id=artist_key
 and o.created_at>=v.joined_at and o.paid_at<w.cutoff group by w.n
)
select coalesce(jsonb_agg(to_jsonb(counts) order by n),'[]'::jsonb) from counts
$$;
revoke all on function public.artist_launch_results(text) from public,anon,authenticated;
grant execute on function public.artist_launch_results(text) to service_role;
