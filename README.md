# CoinLens

## Expo Backend URL

For local Expo runs, copy `.env.example` to `.env.local` and set the backend URL:

```env
EXPO_PUBLIC_API_BASE_URL=https://YOUR-SERVICE.onrender.com
```

Then restart Expo with a clean cache:

```sh
npx expo start -c
```

For EAS builds, set `EXPO_PUBLIC_API_BASE_URL` in the EAS environment for the build profile. `app.json` also has `expo.extra.apiBaseUrl` as a fallback, but environment variables are preferred so the deployed Flask URL is not hardcoded into source.

## Sign-in Verification Codes

Every password sign-in (and new sign-up) must also enter a 6-digit code emailed by the Flask server. Codes expire after 2 minutes, allow 5 tries, and can be resent after 30 seconds. Until the code is entered, the server rejects the session with `login_code_required` and Supabase row-level security hides its data.

Setup:
1. Apply `supabase/migrations/0004_login_codes.sql`.
2. Set the `SMTP_*` variables on Render (see `server/.env.example`).
3. In Supabase, turn off Authentication → Sign In / Providers → Email → "Confirm email"; the emailed code already proves the address, and leaving it on makes new users confirm twice.

## Publishing

Requires Node 22.13+ and the EAS CLI (`npm i -g eas-cli`).

1. `eas login`, then `eas init` once to link the project.
2. Set `EXPO_PUBLIC_API_BASE_URL`, `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the EAS `production` environment (`eas env:create`). A build without them shows an "Obverse Is Unavailable" screen instead of starting.
3. On Render, set `PAYWALL_ENABLED=false` (the subscribe button is a mock and must not ship), `SUPPORT_EMAIL`, and `REVIEW_ACCOUNT_EMAIL` / `REVIEW_LOGIN_CODE` for the store reviewers' account, then deploy. The server hosts the privacy policy at `/privacy` (linked from `app.json` and the Account screen) and account-deletion instructions at `/delete-account`.
4. `eas build --platform all --profile production`, then `eas submit --platform ios` / `--platform android`.

Store listing copy, review notes, and privacy form answers are in [store/LISTING.md](store/LISTING.md).

Bundle ID / package: `com.codingmind.obverse`. Build numbers are managed remotely by EAS and auto-increment.

## Render Mock Mode

In Render, set `MOCK_MODE=true` for a keyless mock deployment. With mock mode on, the Flask API returns deterministic canned data containing `MOCK RESPONSE FROM RENDER FLASK SERVER` and does not call OpenAI, Numista, PCGS, or SheetDB.

## Merged local improvements

Sign-up includes password confirmation and show/hide controls. Camera and gallery scans, and listing requests, require a readable Supabase session before making requests. Flask verifies the token and saves identified scans under its authenticated owner.

Detailed Stats reads saved scans directly from Supabase under row-level security, with newest-first ordering, pull-to-refresh, a refresh button, and visible loading errors. Unknown estimates are excluded from averages; zero remains a valid value. Results are limited by the configured Supabase response limit. Account statistics, badges, and the leaderboard retain the MVP integration.

For a new database, apply the retained foundation migration `supabase/migrations/20260914000000_profiles_and_scans.sql` before `0001_api_usage_and_leaderboard.sql` and `0002_grant_api_usage_service_role.sql`; the MVP migrations assume profiles and scans already exist. Their filenames do not express this dependency order. No database changes are applied by merging the code.

Run `npm test` for JavaScript checks. With `server/requirements.txt` installed and test configuration for `SUPABASE_URL` and `SUPABASE_ANON_KEY`, run `python -B -m unittest discover -s server/tests`. The backend tests mock external services. Verify camera/gallery capture and history refresh on a device before release.
