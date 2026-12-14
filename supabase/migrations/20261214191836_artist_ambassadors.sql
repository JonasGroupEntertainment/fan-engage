create table public.artist_ambassadors (
  token uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities(slug) on delete cascade,
  fan_id uuid not null references public.fans(id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  unique (community_id,fan_id)
);
alter table public.artist_ambassadors enable row level security;
revoke all on public.artist_ambassadors from public,anon,authenticated;
grant select,insert,delete on public.artist_ambassadors to service_role;
alter table public.fan_acquisition_visits add column ambassador_token uuid
  references public.artist_ambassadors(token) on delete set null;
create index ambassador_visits on public.fan_acquisition_visits(ambassador_token,visited_at)
 where ambassador_token is not null;

-- No public roster. The server supplies the authenticated member id.
create function public.artist_ambassador_rank(artist_key text,viewer uuid)
returns jsonb language sql stable set search_path='' as $$
with eligible as (
 select a.token,a.fan_id,a.enrolled_at
 from public.artist_ambassadors a
 join public.fans f on f.id=a.fan_id and not f.suspended and not f.is_internal
 join public.fan_community_memberships m on m.fan_id=a.fan_id and m.community_id=a.community_id and m.status='active'
 where a.community_id=artist_key
), scores as (
 select e.fan_id,count(distinct v.fan_id) as score
 from eligible e
 join public.fan_acquisition_visits v on v.ambassador_token=e.token and v.community_id=artist_key and v.fan_id<>e.fan_id
 join public.fans f on f.id=v.fan_id and not f.suspended and not f.is_internal
 join public.fan_community_memberships m on m.fan_id=v.fan_id and m.community_id=artist_key and m.status='active'
 where v.visited_at>=e.enrolled_at and m.joined_at>=v.visited_at and m.joined_at<v.visited_at+interval '7 days'
 and m.joined_at>=date_trunc('month',now() at time zone 'UTC') at time zone 'UTC' and m.joined_at<=now()
 group by e.fan_id
), board as (
 select fan_id,score,rank() over(order by score desc) as place from scores
)
select jsonb_build_object('members',(select count(*) from eligible),
  'score',coalesce((select score from board where fan_id=viewer),0),
  'place',(select place from board where fan_id=viewer),
  'joins',coalesce((select sum(score) from board),0))
$$;
revoke all on function public.artist_ambassador_rank(text,uuid) from public,anon,authenticated;
grant execute on function public.artist_ambassador_rank(text,uuid) to service_role;

-- Cohort by entry date. Only payments made on orders started after enrollment count.
create function public.artist_source_sales(artist_key text,lookback integer)
returns jsonb language sql stable set search_path='' as $$
with cohort as (
 select v.id,v.channel,v.campaign,v.medium,m.fan_id,m.joined_at
 from public.fan_acquisition_visits v
 left join public.fan_community_memberships m on m.fan_id=v.fan_id and m.community_id=v.community_id
 and m.joined_at>=v.visited_at and m.joined_at<v.visited_at+interval '7 days'
 and exists(select 1 from public.fans f where f.id=v.fan_id and not f.is_internal and not f.suspended)
 where v.community_id=artist_key and v.visited_at>=now()-make_interval(days=>case when lookback=90 then 90 else 30 end)
 and v.visited_at<=now()
), totals as (
 select c.channel,c.campaign,c.medium,count(distinct c.id) visits,count(distinct c.fan_id) joins,
 count(distinct o.fan_id) filter(where o.amount>o.refund) buyers,
 coalesce(sum(o.amount-o.refund),0) sales
 from cohort c left join public.store_orders o on o.community_id=artist_key and o.fan_id=c.fan_id
 and o.created_at>=c.joined_at and o.paid_at is not null
 group by c.channel,c.campaign,c.medium
)
select coalesce(jsonb_agg(to_jsonb(totals) order by sales desc, joins desc,visits desc),'[]'::jsonb) from totals
$$;
revoke all on function public.artist_source_sales(text,integer) from public,anon,authenticated;
grant execute on function public.artist_source_sales(text,integer) to service_role;
