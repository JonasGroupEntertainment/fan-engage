create table public.artist_daily_votes (
 community_id text not null references public.communities(slug) on delete cascade,
 fan_id uuid not null references public.fans(id) on delete cascade,
 created_at timestamptz not null default now(),
 vote_day date not null default (now() at time zone 'UTC')::date,
 choice smallint not null check (choice between 0 and 2),
 primary key(community_id,fan_id,vote_day)
);
create index artist_votes_week on public.artist_daily_votes(community_id,vote_day);
create table public.artist_challenge_notes (
 community_id text primary key references public.communities(slug) on delete cascade,
 body text not null check(char_length(body) between 1 and 1500)
);
alter table public.artist_daily_votes enable row level security;
alter table public.artist_challenge_notes enable row level security;
revoke all on public.artist_daily_votes,public.artist_challenge_notes from public,anon,authenticated;
grant select,insert on public.artist_daily_votes to service_role;
grant select,insert,update,delete on public.artist_challenge_notes to service_role;

create function public.artist_challenge_report(artist_key text, as_of date)
returns jsonb language sql stable security invoker set search_path='' as $$
with roster as (
 select f.id,upper(regexp_replace(trim(f.city),'[[:space:]]+',' ','g')) city,upper(trim(f.home_region)) region
 from public.fans f join public.fan_community_memberships m on m.fan_id=f.id
 where m.community_id=artist_key and m.status='active' and f.is_internal=false and f.suspended=false
), votes as (
 select v.fan_id,count(*) days,max(v.choice) filter(where vote_day=as_of) today
 from public.artist_daily_votes v join roster r on r.id=v.fan_id
 where v.community_id=artist_key and vote_day between as_of-(extract(isodow from as_of)::int-1) and as_of group by v.fan_id
), cities as (
 select r.city||', '||r.region as market,count(*) voters,sum(v.days) score
 from votes v join roster r on r.id=v.fan_id
 where r.city ~ '^[[:alpha:]][[:alpha:] .''-]{0,79}$' and r.region ~ '^[A-Z]{2}$'
 group by r.city,r.region having count(*)>=5 order by score desc,voters desc,market limit 10
)
select jsonb_build_object('members',(select count(*) from roster),'players',count(*),
 'finishers',count(*) filter(where days>=3),'repeaters',count(*) filter(where days>=2),
 'today',jsonb_build_array(count(*) filter(where today=0),count(*) filter(where today=1),count(*) filter(where today=2)),
 'cities',coalesce((select jsonb_agg(c order by c.score desc,c.voters desc,c.market) from cities c),'[]'::jsonb),
 'referrers',(select count(distinct p.fan_id) from public.points_ledger p join roster r on r.id=p.fan_id
 where p.community_id=artist_key and p.source='referral' and p.delta>0
 and p.created_at >= (date_trunc('week',as_of::timestamp) at time zone 'UTC') and p.created_at < ((as_of+1)::timestamp at time zone 'UTC')))
from votes
$$;
revoke all on function public.artist_challenge_report(text,date) from public,anon,authenticated;
grant execute on function public.artist_challenge_report(text,date) to service_role;