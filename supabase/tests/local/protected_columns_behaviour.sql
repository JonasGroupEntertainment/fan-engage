-- Acts as a signed-in fan, then as the server. One PASS or FAIL per rule.
create temp table results (label text, ok boolean);
grant all on results to authenticated, service_role;
create function pg_temp.refused(label text, stmt text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
    insert into results values (label, false);
  exception when raise_exception or insufficient_privilege then
    insert into results values (label, true);
  end;
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
set request.jwt.claims = '{"email":"fan@example.invalid"}';
set role authenticated;

select pg_temp.refused('fan cannot set fans.' || col, format('update fans set %s where id = auth.uid()', col))
  from unnest(array['total_points = 9','lifetime_points = 9999','current_tier = ''gold''','is_internal = true','email = ''other@example.invalid''','suspended = true','created_at = now() - interval ''5 years''','current_streak_days = 99','longest_streak_days = 99','last_active_date = current_date','streak_started_at = now()','referral_code = ''x''']) col;
select pg_temp.refused('fan cannot set membership.' || col, format('update fan_community_memberships set %s where fan_id = auth.uid()', col))
  from unnest(array['lifetime_points = 9999','first_paid_at = now()','status = ''vip''','subscription_tier = ''premium''','joined_at = now() - interval ''5 years''']) col;
select pg_temp.refused('fan cannot write a referral', $q$insert into referrals (referrer_id, status) values (auth.uid(), 'verified')$q$);
select pg_temp.refused('fan cannot change a referral', $q$update referrals set status = 'verified'$q$);

update fans set first_name = 'New', city = 'Nashville', email_opted_in = true, email = email where id = auth.uid();
insert into results select 'fan can still edit their profile', first_name = 'New' and email_opted_in from fans where id = auth.uid();

insert into community_challenge_entries (post_id, fan_id) values ('00000000-0000-0000-0000-0000000000c1', auth.uid());
delete from community_challenge_entries where fan_id = auth.uid();
insert into community_challenge_entries (post_id, fan_id) values ('00000000-0000-0000-0000-0000000000c1', auth.uid());
delete from community_challenge_entries where fan_id = auth.uid();
insert into community_challenge_entries (post_id, fan_id) values ('00000000-0000-0000-0000-0000000000c1', auth.uid());
insert into results select 'entering, leaving and re-entering pays once', total_points = 3 from fans where id = auth.uid();
insert into community_challenge_entries (post_id, fan_id) values ('00000000-0000-0000-0000-0000000000c2', auth.uid());
insert into results select 'a different challenge still pays', total_points = 6 from fans where id = auth.uid();

insert into fan_artist_following values (auth.uid(), 'raelynn', now() - interval '5 years');
insert into results select 'a fan cannot backdate a follow', followed_at > now() - interval '1 minute' from fan_artist_following;

set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
set request.jwt.claims = '{"email":"b@example.invalid"}';
select pg_temp.refused('new fan cannot start with ' || col, format('insert into fans (id, %s) values (auth.uid(), %s)', col, val))
  from (values ('lifetime_points','500'),('is_internal','true'),('email','''boss@example.invalid'''),('current_streak_days','30')) v(col, val);
insert into fans (id, email) values (auth.uid(), 'B@example.invalid');
insert into results select 'new fan can be created with their own email', count(*) = 1 from fans where id = auth.uid();

reset role; set role service_role;
update fans set lifetime_points = 50, is_internal = true, current_streak_days = 4, email = 'moved@example.invalid' where id = '00000000-0000-0000-0000-00000000000a';
insert into referrals (referrer_id, status) values ('00000000-0000-0000-0000-00000000000a', 'verified');
insert into results select 'the server can still write all of these', f.is_internal and f.lifetime_points = 50 and exists (select 1 from referrals) from fans f where id = '00000000-0000-0000-0000-00000000000a';
insert into fan_artist_following values ('00000000-0000-0000-0000-00000000000b', 'raelynn', '2026-06-15');
insert into results select 'the server can keep an older follow date', followed_at < '2026-07-01' from fan_artist_following where fan_id = '00000000-0000-0000-0000-00000000000b';
reset role;

select case when ok then 'PASS ' else 'FAIL ' end || label from results order by ok, label;
select format('TOTAL %s pass %s fail %s', count(*), count(*) filter (where ok), count(*) filter (where not ok)) from results;
