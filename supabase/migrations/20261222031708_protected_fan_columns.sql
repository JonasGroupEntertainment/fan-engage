-- Tighten which columns and rows a signed-in fan can write directly.
--
-- 1. fans and fan_community_memberships: the server also owns lifetime
--    points, the staff flag, the account email, streaks, the join date,
--    membership status and the first paid date.
-- 2. referrals: rows are written by the server only.
-- 3. Challenge entries: one award per fan per challenge, whatever happens
--    to the entry row afterwards. Awards already in the ledger are kept
--    under their old reference, so a fan who entered before this change
--    can be paid for that challenge once more at most.
--
-- 4. Follows: a follow made by a fan is dated now. Anniversary points are
--    counted from this date. The server keeps the dates it sends.

begin;

create or replace function public.reject_client_economy_column_changes()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_table_name = 'fans' then
    if tg_op = 'INSERT' then
      if coalesce(new.total_points, 0) is distinct from 0
         or coalesce(new.lifetime_points, 0) is distinct from 0
         or new.current_tier::text is distinct from 'bronze'
         or new.stripe_customer_id is not null
         or new.referred_by is not null
         or new.suspended is distinct from false
         or new.is_internal is distinct from false
         or coalesce(new.current_streak_days, 0) is distinct from 0
         or coalesce(new.longest_streak_days, 0) is distinct from 0
         or new.last_active_date is not null
         or new.streak_started_at is not null
         or (new.email is not null
             and lower(new.email::text) is distinct from lower(auth.jwt() ->> 'email'))
      then
        raise exception 'Cannot set protected fan economy columns';
      end if;
    elsif tg_op = 'UPDATE' then
      if new.total_points is distinct from old.total_points
         or new.lifetime_points is distinct from old.lifetime_points
         or new.current_tier::text is distinct from old.current_tier::text
         or new.stripe_customer_id is distinct from old.stripe_customer_id
         or new.referred_by is distinct from old.referred_by
         or new.referral_code is distinct from old.referral_code
         or new.suspended is distinct from old.suspended
         or new.is_internal is distinct from old.is_internal
         or new.email::text is distinct from old.email::text
         or new.created_at is distinct from old.created_at
         or new.current_streak_days is distinct from old.current_streak_days
         or new.longest_streak_days is distinct from old.longest_streak_days
         or new.last_active_date is distinct from old.last_active_date
         or new.streak_started_at is distinct from old.streak_started_at
      then
        raise exception 'Cannot modify protected fan economy columns';
      end if;
    end if;
  elsif tg_table_name = 'fan_community_memberships' then
    if tg_op = 'INSERT' then
      if coalesce(new.total_points, 0) is distinct from 0
         or coalesce(new.lifetime_points, 0) is distinct from 0
         or new.first_paid_at is not null
         or new.current_tier::text is distinct from 'bronze'
         or coalesce(new.subscription_tier, 'free') is distinct from 'free'
         or new.stripe_subscription_id is not null
         or new.is_founder is distinct from false
         or new.founder_number is not null
         or new.founding_fan_number is not null
         or coalesce(new.monthly_credit_cents, 0) is distinct from 0
         or new.billing_period is not null
      then
        raise exception 'Cannot set protected membership economy columns';
      end if;
    elsif tg_op = 'UPDATE' then
      if new.fan_id is distinct from old.fan_id
         or new.community_id is distinct from old.community_id
         or new.joined_at is distinct from old.joined_at
         or new.status is distinct from old.status
         or new.total_points is distinct from old.total_points
         or new.lifetime_points is distinct from old.lifetime_points
         or new.first_paid_at is distinct from old.first_paid_at
         or new.current_tier::text is distinct from old.current_tier::text
         or new.referral_code is distinct from old.referral_code
         or new.subscription_tier is distinct from old.subscription_tier
         or new.stripe_subscription_id is distinct from old.stripe_subscription_id
         or new.current_period_end is distinct from old.current_period_end
         or new.cancel_at_period_end is distinct from old.cancel_at_period_end
         or new.is_founder is distinct from old.is_founder
         or new.founder_number is distinct from old.founder_number
         or new.founding_fan_number is distinct from old.founding_fan_number
         or new.monthly_credit_cents is distinct from old.monthly_credit_cents
         or new.monthly_credit_refreshed_at is distinct from old.monthly_credit_refreshed_at
         or new.billing_period is distinct from old.billing_period
      then
        raise exception 'Cannot modify protected membership economy columns';
      end if;
    end if;
  end if;

  return new;
end $function$;

drop policy if exists referrals_self_insert on public.referrals;
revoke insert, update, delete, truncate on public.referrals from anon, authenticated;

create or replace function public.award_challenge_entry_points()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_slug text;
  ref_id text := 'challenge_entry:' || new.post_id::text || ':' || new.fan_id::text;
begin
  select artist_slug into v_slug from public.community_posts where id = new.post_id;
  perform public.apply_points_award(
    new.fan_id, 3, 'challenge', ref_id, v_slug, 'Challenge submission'
  );
  return new;
end $function$;

revoke execute on function public.award_challenge_entry_points()
  from public, anon, authenticated;

create or replace function public.stamp_client_follow_date()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if current_user in ('authenticated', 'anon') then
    new.followed_at := now();
  end if;
  return new;
end $function$;

drop trigger if exists aa_stamp_client_follow_date on public.fan_artist_following;
create trigger aa_stamp_client_follow_date
  before insert on public.fan_artist_following
  for each row execute function public.stamp_client_follow_date();

commit;
