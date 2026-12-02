-- Adds subscription tracking to profiles for the trial/paywall gate:
-- non-admin users get a 7-day free trial from profiles.created_at, then
-- need subscribed_until to be in the future to keep scanning. No real
-- payment processor is wired up yet - subscribing just extends this date
-- (see POST /api/subscribe in server/app.py).
--
-- No new grants needed: service_role already has update on public.profiles
-- (20260914000000_profiles_and_scans.sql), and authenticated already has
-- select on the whole table, so this column is readable by the owning user
-- the moment it exists.

alter table public.profiles
  add column if not exists subscribed_until timestamptz;
