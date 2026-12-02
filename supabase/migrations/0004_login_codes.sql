-- Email verification code required after every password sign-in.
--
-- After a password sign-in, Supabase issues a session, but that session can't
-- read anything until the user enters the 6-digit code the Flask server emails
-- them (POST /api/login-code/send, /api/login-code/verify). Verification is
-- per Supabase session (the access token's session_id claim), so signing out
-- deletes the auth.sessions row and, by cascade, its verification.
--
-- Run after 0003. Idempotent: safe to run multiple times.

create table if not exists public.login_codes (
  session_id uuid primary key references auth.sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  sent_at timestamptz not null default now(),
  attempts integer not null default 0
);

create table if not exists public.verified_sessions (
  session_id uuid primary key references auth.sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  verified_at timestamptz not null default now()
);

-- Server-only tables: RLS on with no policies, so clients can never read or
-- write them; the server's service_role key bypasses RLS.
alter table public.login_codes enable row level security;
alter table public.verified_sessions enable row level security;
grant select, insert, update, delete on public.login_codes to service_role;
grant select, insert, update, delete on public.verified_sessions to service_role;

-- True for the server (service_role) and for a user whose current session has
-- entered its emailed code.
create or replace function public.is_session_verified()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.role() = 'service_role' or exists (
    select 1
    from public.verified_sessions v
    where v.session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid
      and v.user_id = auth.uid()
  );
$$;

grant execute on function public.is_session_verified() to authenticated;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
  on public.profiles for select
  to authenticated
  using (id = auth.uid() and public.is_session_verified());

drop policy if exists scans_select_own on public.scans;
create policy scans_select_own
  on public.scans for select
  to authenticated
  using (user_id = auth.uid() and public.is_session_verified());

-- Same definition as 0001, but returns nothing to an unverified session.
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
  where public.is_session_verified()
  group by p.id, p.display_name, p.created_at;
$$;
