# Obverse: Store Listing Kit

Copy-paste text and form answers for App Store Connect and Google Play Console.
Character limits are noted in brackets.

## Basics

| Field | Value |
|---|---|
| App name [30] | Obverse: Coin Identifier |
| iOS subtitle [30] | Scan, identify & value coins |
| Bundle ID / package | com.codingmind.obverse |
| Primary category | Reference (iOS) / Tools or Education (Play) |
| Secondary category (iOS) | Lifestyle |
| Price | Free |
| Privacy policy URL | https://coinlens-jmp4.onrender.com/privacy |
| Account deletion URL (Play) | https://coinlens-jmp4.onrender.com/delete-account |
| Support URL | https://coinlens-jmp4.onrender.com/privacy (replace with a real support page or site if you have one) |

## Google Play short description [80]

Snap a photo of any coin to identify it, see its details and estimate its value.

## iOS promotional text [170]

Point your camera at a coin and Obverse tells you what it is, where and when it was minted, and roughly what it's worth.

## iOS keywords [100, comma-separated, no spaces]

coin,identifier,scanner,numismatic,collector,value,penny,quarter,currency,grade,mint,worth,price

## Full description [4000]

Obverse turns your phone into a coin expert.

Take a photo of the front of a coin, and the back if you like, and Obverse identifies it: country, denomination, year, mint mark and an estimated grade. It then looks up catalog data and recent pricing to estimate what your coin is worth.

SCAN ANY COIN
• Use your camera or pick a photo from your library
• Add the back of the coin for a more accurate match
• Coins from countries all over the world, not just the U.S.

KNOW WHAT IT'S WORTH
• Estimated value based on the coin's grade
• Catalog details such as composition, weight and shape

BUILD YOUR COLLECTION
• Every scan is saved to your account
• See your collection's estimated total value
• Stats by coin type, plus search across all your saved scans

EARN BADGES & COMPETE
• Unlock badges as your collection grows, from First Scan to Numismatic Legend
• See how you rank on the collector leaderboard

PRIVATE BY DESIGN
• No tracking across other apps; ads are non-personalized
• Photos are used only to identify your coin and are never stored
• Delete your account and all your data at any time from the app

Values are estimates for reference only and are not professional appraisals.

---

## App Review notes (both stores)

Paste into App Store Connect → App Review Information → Notes, and Play Console → App content → App access.

> Sign-in requires an emailed 6-digit code. Please use this review account, which accepts a fixed code instead:
>
> Email: REVIEW_ACCOUNT_EMAIL
> Password: (the account's password)
> Sign-in code: REVIEW_LOGIN_CODE
>
> To test identification, tap Scan and photograph any coin, or choose a coin photo from the library.
> Account deletion: Account → Delete Account.

Before submitting:
1. Create that account in the app (sign up normally).
2. On Render, set `REVIEW_ACCOUNT_EMAIL` and `REVIEW_LOGIN_CODE` to match, then redeploy.
3. Replace the placeholders above with the real values.

## Apple App Privacy (nutrition label)

Data Used to Track You: **None**. Ads are requested as non-personalized and the app never asks for tracking permission (no ATT prompt), so nothing counts as tracking.

Data Linked to You (all for **App Functionality**; Product Interaction is also used for **Analytics** if you count the daily-limit records that way):

| Apple category | What it is |
|---|---|
| Contact Info → Email Address | Account sign-in and codes |
| Contact Info → Name | Display name (shown on the leaderboard) |
| User Content → Photos or Videos | Coin photos sent for identification (not stored) |
| User Content → Other User Content | Saved scan results |
| Identifiers → User ID | Account ID |
| Usage Data → Product Interaction | Scan attempt counts (daily limit) |

Data Not Linked to You, added by the Google Mobile Ads SDK (purposes: **Third-Party Advertising**, **Analytics**). Check these against Google's current list before submitting: https://developers.google.com/admob/ios/privacy/data-disclosure

| Apple category | What it is |
|---|---|
| Location → Coarse Location | Approximate location from the IP address |
| Identifiers → Device ID | Advertising and vendor identifiers |
| Usage Data → Product Interaction, Advertising Data | Ad views and taps |
| Diagnostics → Crash Data, Performance Data, Other Diagnostic Data | Ad SDK health |

Not collected: precise location, contacts, health, financial info, browsing history.

Export compliance: already answered in app.json (`usesNonExemptEncryption: false`).

## Google Play Data safety

- Does the app collect or share user data? **Yes**, both. The Google Mobile Ads SDK shares data with Google for advertising. Follow Google's guide for the AdMob rows: https://developers.google.com/admob/android/privacy/play-data-disclosure
- Contains ads (Play Console → App content → Ads): **Yes**
- Is all data encrypted in transit? **Yes**
- Can users request deletion? **Yes** (in app, plus the deletion URL)

| Play data type | Collected | Optional? | Purpose |
|---|---|---|---|
| Personal info → Email address | Yes | Required | Account management |
| Personal info → Name | Yes | Required | Account management, App functionality |
| Personal info → User IDs | Yes | Required | Account management |
| Photos and videos → Photos | Yes, processed ephemerally | Required to scan | App functionality |
| App activity → Other user-generated content | Yes | Required | App functionality |
| App activity → App interactions | Yes | Required | App functionality (fraud prevention / limits) |
| Location → Approximate location | Yes, collected and shared (AdMob) | Required | Advertising, Analytics, Fraud prevention |
| Device or other IDs | Yes, collected and shared (AdMob) | Required | Advertising, Analytics, Fraud prevention |
| App info and performance → Crash logs, Diagnostics | Yes, collected and shared (AdMob) | Required | Analytics, Fraud prevention |

## Ratings questionnaires

Answer **No** to all questions about violence, sexual content, profanity, drugs, gambling and similar.
User interaction: users can see each other's display names on the leaderboard. There is no chat and no user-to-user messaging.
Advertising: **Yes**, wherever a questionnaire asks. Ads are capped at the PG content rating in code.
Expected result: **4+** (Apple), **Everyone** (IARC).

Target audience (Play): 13+. Choosing under-13 audiences triggers the Families policy.

## Graphics checklist

| Asset | Size | Status |
|---|---|---|
| App icon | 1024×1024 PNG, no alpha (iOS) | Done: assets/icon.png |
| Play icon | 512×512 PNG | Done: store/play-icon-512.png |
| Play feature graphic | 1024×500 PNG/JPG | Done: store/play-feature-graphic-1024x500.png |
| iPhone 6.9" screenshots | 1320×2868 (or 1290×2796), 3–10 | **Needed** |
| Android phone screenshots | at least 2, 16:9 or 9:16, min 320px | **Needed** |

Suggested screenshot set: Home, camera aimed at a coin, a result with value, collection stats, badges, leaderboard.
Use the 6.9" iPhone simulator or a real device, and don't show test or admin data.
