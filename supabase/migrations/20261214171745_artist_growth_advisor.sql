create table public.artist_growth_ranks(
 community_id text references public.communities(slug) on delete cascade,
 week_start date not null,
 ranked_ids text[] not null,
 ranked_at timestamptz not null default now(),
 primary key(community_id,week_start)
);
alter table public.artist_growth_ranks enable row level security;
revoke all on public.artist_growth_ranks from public,anon,authenticated;
grant select,insert,update on public.artist_growth_ranks to service_role;

create function public.artist_growth_snapshot(artist_key text, boundary date)
returns jsonb language sql stable security invoker set search_path='' as $$
with roster as (
 select f.id,m.joined_at,(f.email_opted_in and f.email_consent_at is not null) consent,
 nullif(upper(trim(f.city)),'') city,nullif(upper(trim(f.home_region)),'') region
 from public.fans f join public.fan_community_memberships m on m.fan_id=f.id
 where m.community_id=artist_key and m.status='active' and f.is_internal=false and f.suspended=false
), activity as (
 select p.fan_id,(p.created_at at time zone 'UTC')::date d
 from public.points_ledger p join roster r on r.id=p.fan_id
 where p.community_id=artist_key and p.delta>0 and p.source in ('daily_checkin','challenge','event_rsvp','daily_drop','referral','social_share')
 and p.created_at>=((boundary-14)::timestamp at time zone 'UTC') and p.created_at<(boundary::timestamp at time zone 'UTC')
 union
 select v.fan_id,v.vote_day from public.artist_daily_votes v join roster r on r.id=v.fan_id
 where v.community_id=artist_key and v.vote_day>=boundary-14 and v.vote_day<boundary
), participation as (
 select fan_id,count(*) filter(where d>=boundary-7) recent,count(*) filter(where d<boundary-7) prior_days from activity group by fan_id
), markets as (
 select r.city||', '||r.region market,count(*) members,count(*) filter(where p.recent>0) engaged
 from roster r left join participation p on p.fan_id=r.id where city is not null and region is not null
 group by city,region having count(*)>=5 order by engaged desc,members desc,market limit 1
), traffic as (
 select v.channel,v.medium,count(*) visits,count(r.id) joins
 from public.fan_acquisition_visits v left join roster r on r.id=v.fan_id
 where v.community_id=artist_key and v.visited_at>=((boundary-7)::timestamp at time zone 'UTC')
 and v.visited_at<(boundary::timestamp at time zone 'UTC') and left(v.campaign,9)<>'pilot_qa_'
 group by 1,2
)
select jsonb_build_object(
 'members',count(*),'consent',count(*) filter(where r.consent),
 'located',count(*) filter(where city is not null and region is not null),
 'joined',count(*) filter(where (joined_at at time zone 'UTC')::date between boundary-7 and boundary-1),
 'active',count(*) filter(where p.recent>0),'previous',count(*) filter(where p.prior_days>0),
 'retained',count(*) filter(where p.recent>0 and p.prior_days>0),
 'repeat',count(*) filter(where p.recent>=2),
 'market',(select to_jsonb(m) from markets m),
 'visits',coalesce((select sum(visits) from traffic),0),'joins',coalesce((select sum(joins) from traffic),0),
 'best',(select channel||' / '||medium from traffic where joins>0 order by joins desc,visits desc,channel,medium limit 1),
 'voters',(select count(distinct v.fan_id) from public.artist_daily_votes v join roster x on x.id=v.fan_id where v.community_id=artist_key and vote_day between boundary-7 and boundary-1)
) from roster r left join participation p on p.fan_id=r.id
$$;
revoke all on function public.artist_growth_snapshot(text,date) from public,anon,authenticated;
grant execute on function public.artist_growth_snapshot(text,date) to service_role;