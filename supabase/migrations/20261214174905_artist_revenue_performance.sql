create table public.executive_brief_runs(
 week_start date primary key,
 status text not null check(status in ('sending','accepted','review')),
 created_at timestamptz not null default now()
);
create table public.artist_weekly_goals(
 community_id text primary key references public.communities(slug) on delete cascade,
 joins integer not null check(joins between 1 and 1000000),
 repeats integer not null check(repeats between 1 and 1000000),
 sales_cents bigint not null check(sales_cents between 100 and 10000000000),
 updated_at timestamptz not null default now()
);
alter table public.executive_brief_runs enable row level security;
alter table public.artist_weekly_goals enable row level security;
revoke all on public.executive_brief_runs,public.artist_weekly_goals from public,anon,authenticated;
grant select,insert,update on public.executive_brief_runs,public.artist_weekly_goals to service_role;

create function public.artist_sales_report(artist_key text,boundary date)
returns jsonb language sql stable security invoker set search_path='' as $$
with roster as (
 select f.id,m.joined_at,upper(trim(f.city)) city,upper(trim(f.home_region)) region
 from public.fans f join public.fan_community_memberships m on m.fan_id=f.id
 where m.community_id=artist_key and m.status='active' and f.is_internal=false and f.suspended=false
), paid as (
 select p.fan_id,p.cents_spent cents,p.fulfilled_at ts,p.created_at placed,o.category
 from public.purchases p join roster r on r.id=p.fan_id
 join public.offers o on o.id=p.offer_id and o.community_id=artist_key
 where p.community_id=artist_key and p.status='fulfilled' and p.cents_spent>0
 and p.fulfilled_at>=((boundary-90)::timestamp at time zone 'UTC') and p.fulfilled_at<(boundary::timestamp at time zone 'UTC')
), weeks as (
 select (boundary::timestamp at time zone 'UTC') last_day,((boundary-7)::timestamp at time zone 'UTC') first_day,
 ((boundary-14)::timestamp at time zone 'UTC') prior_day
), campaigns as (
 select v.channel,v.campaign,v.medium,count(*) visits,count(r.id) joins,
 count(*) filter(where spend.total>0) buyers,coalesce(sum(spend.total),0) cents,
 max(v.visited_at)+interval '37 days'>w.last_day as provisional
 from public.fan_acquisition_visits v cross join weeks w
 left join roster r on r.id=v.fan_id and r.joined_at>=v.visited_at and r.joined_at<=v.visited_at+interval '7 days' and r.joined_at<w.last_day
 left join lateral (
 select sum(p.cents) total from paid p where p.fan_id=r.id and p.placed>=r.joined_at
 and p.ts>=r.joined_at and p.ts<r.joined_at+interval '30 days'
 ) spend on true
 where v.community_id=artist_key and v.visited_at>=((boundary-90)::timestamp at time zone 'UTC')
 and v.visited_at<w.last_day and left(v.campaign,9)<>'pilot_qa_'
 group by v.channel,v.campaign,v.medium,w.last_day
), engaged as (
 select fan_id from public.points_ledger where community_id=artist_key and delta>0
 and source in ('daily_checkin','challenge','event_rsvp','daily_drop','referral','social_share')
 and created_at>=((boundary-90)::timestamp at time zone 'UTC') and created_at<(boundary::timestamp at time zone 'UTC')
 union select fan_id from public.artist_daily_votes where community_id=artist_key and vote_day between boundary-90 and boundary-1
), markets as (
 select r.city||', '||r.region market,count(*) members,count(e.fan_id) active,
 case when count(b.fan_id) between 1 and 4 then null else count(b.fan_id) end buyers
 from roster r left join engaged e on e.fan_id=r.id
 left join (select distinct fan_id from paid where category='ticket') b on b.fan_id=r.id
 where nullif(city,'') is not null and nullif(region,'') is not null
 group by r.city,r.region having count(*)>=5
)
select jsonb_build_object(
 'sales',coalesce(sum(cents) filter(where ts>=first_day),0),
 'previous',coalesce(sum(cents) filter(where ts>=prior_day and ts<first_day),0),
 'tickets',coalesce(sum(cents) filter(where ts>=first_day and category='ticket'),0),
 'merch',coalesce(sum(cents) filter(where ts>=first_day and category='merch'),0),
 'buyers',count(distinct fan_id) filter(where ts>=first_day),
 'campaigns',coalesce((select jsonb_agg(c order by c.cents desc,c.joins desc,c.visits desc,c.campaign,c.channel,c.medium) from campaigns c),'[]'::jsonb),
 'markets',coalesce((select jsonb_agg(m order by m.market) from markets m),'[]'::jsonb))
 from paid cross join weeks
$$;
revoke all on function public.artist_sales_report(text,date) from public,anon,authenticated;
grant execute on function public.artist_sales_report(text,date) to service_role;