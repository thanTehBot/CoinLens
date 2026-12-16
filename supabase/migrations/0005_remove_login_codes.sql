-- Removes the per-sign-in emailed code (0004). Email ownership is now
-- checked once, at sign-up, by Supabase's own "Confirm email" link, and
-- Forgot password uses Supabase's built-in reset email.
--
-- Restores the read rules and leaderboard() from 20260914000000 and 0001,
-- then drops 0004's tables and function. Also drops the password-reset
-- objects an unreleased version of this change created, if present.
--
-- Run after 0004. Idempotent: safe to run multiple times. If any line
-- fails, nothing is changed.

begin;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
  on public.profiles for select
  to authenticated
  using (id = auth.uid());

drop policy if exists scans_select_own on public.scans;
create policy scans_select_own
  on public.scans for select
  to authenticated
  using (user_id = auth.uid());

-- Same definition as 0001. CREATE OR REPLACE keeps the existing grants.
create or replace function public.leaderboard()
returns table (
  user_id uuid,
  display_name text,
  scan_count bigint,
  total_value numeric,
  avg_value numeric,
  member_since timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id as user_id,
    coalesce(p.display_name, 'Member') as display_name,
    count(s.id) as scan_count,
    coalesce(sum(s.estimated_value), 0)::numeric as total_value,
    case when count(s.id) > 0
      then round(coalesce(sum(s.estimated_value), 0) / count(s.id), 2)
      else 0
    end as avg_value,
    p.created_at as member_since
  from public.profiles p
  left join public.scans s on s.user_id = p.id
  group by p.id, p.display_name, p.created_at;
$$;

drop function if exists public.is_session_verified();
drop table if exists public.login_codes;
drop table if exists public.verified_sessions;

drop table if exists public.password_reset_codes;
drop function if exists public.user_id_for_email(text);
drop function if exists public.end_user_sessions(uuid);

commit;
