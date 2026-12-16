# Ads

Obverse has one banner slot at the bottom of the Home and Stats screens. That slot can show two kinds of ad:

1. **AdMob ads.** Google finds the advertisers, picks the ads and pays you. This takes little work and earns little money.
2. **A direct sponsor.** You find a company yourself, agree on a price, and put their banner in the app. This takes more work and earns much more for each ad shown.

If a direct sponsor is running, it takes over every banner. When it ends, AdMob ads come back on their own. If neither is set up, the slot doesn't appear at all.

There are never ads on the scan screen. A banner next to the camera button leads to accidental taps, which annoys users and breaks AdMob's rules.

## How it works in the code

| Piece | What it does |
|---|---|
| `src/components/AdBanner.js` | The banner. Placed at the bottom of Home and Stats |
| `adsLogic.js` | Decides what to show: the sponsor first, then AdMob, then nothing. Covered by tests |
| `src/ads/ads.js` | Starts AdMob, asks European users for consent, and fetches the sponsor |
| `GET /api/sponsor` on the server | Returns the current sponsor from the Render settings. Each request counts as one impression |
| `GET /sponsor/click` on the server | Counts the click, then sends the user to the sponsor's website |
| `GET /app-ads.txt` on the server | Proves to AdMob that the app is yours |

**Ads never appear in Expo Go.** The ad code is native, and Expo Go doesn't include it. To see ads, install a build: `eas build --profile preview --platform android` gives an APK you can install. Preview builds always show Google's **test** ads.

## Before anything else

- **An adult owns the AdMob account.** Google requires the account holder to be 18 or older. Payments go to their bank account, and they fill in the tax form.
- **Ask Numista.** Their API terms (HANDOFF section 6) say to ask before adding ads. Email them first. Prices come from Numista, and losing the API would break the app.
- **The privacy policy is already updated** (`server/templates/privacy.html`) and so are the store privacy answers (`store/LISTING.md`). Both say the app has ads, so deploy the server before releasing a build with ads.
- **Never tap your own real ads,** and never ask friends or family to tap them. AdMob detects it and bans the account, often for good. Development and preview builds use test ads for this reason.

## Part 1: Set up AdMob

1. The adult signs in at https://admob.google.com with a Google account and completes the sign-up, including the payment and tax details.
2. **Apps → Add app.** Add the iOS app and the Android app separately. If the app isn't in the stores yet, choose "not published yet". You'll link the store listing later.
3. Each app gets an **App ID** that looks like `ca-app-pub-1234567890123456~1234567890`, with a `~`. Put them in `app.json`, replacing Google's test IDs:
   ```json
   ["react-native-google-mobile-ads", {
     "androidAppId": "ca-app-pub-...~...",
     "iosAppId": "ca-app-pub-...~..."
   }]
   ```
4. In each app, **Ad units → Add ad unit → Banner.** Name it "Home banner". You get an **ad unit ID** that looks like `ca-app-pub-1234567890123456/1234567890`, with a `/`. Add both to the EAS production environment:
   ```sh
   eas env:create --environment production --name EXPO_PUBLIC_ADMOB_BANNER_IOS --value "ca-app-pub-.../..."
   eas env:create --environment production --name EXPO_PUBLIC_ADMOB_BANNER_ANDROID --value "ca-app-pub-.../..."
   ```
   These IDs are public, like the other `EXPO_PUBLIC_` values. If one is missing, that platform shows no AdMob banner instead of crashing.
5. **Account → Settings** shows your **publisher ID** (`pub-1234567890123456`). On Render, set `ADMOB_PUBLISHER_ID` to it and redeploy. Then open `https://<your server>/app-ads.txt` and check that it shows one line starting with `google.com`.
6. In both store listings, set the **developer website** to your server's address (or your own domain, if you buy one). AdMob looks for `app-ads.txt` on that site. If AdMob can't verify a `*.onrender.com` address, put the same file on your own domain.
7. **Privacy & messaging → European regulations → Create message.** Pick your apps, keep the default choices and **Publish**. Without it, AdMob shows almost no ads in Europe, and the "Ad Privacy Choices" button on the Account screen won't appear.
8. **Settings → Test devices:** add each team member's phone, so that even the real production build shows only test ads on your own phones.
9. After the app is live in a store, go to **App settings → link to store listing**. AdMob limits ads until the app is linked and has passed its check, which can take a few days.

### What AdMob pays

AdMob pays per 1,000 banner views (called eCPM). For a small app, banners usually earn well under a dollar per 1,000 views, and less outside the US. Google pays out once your balance reaches $100. With a few hundred users, that can take months. AdMob is a fallback, not the plan for making money.

## Part 2: Get a real company to advertise

A company that sells to coin collectors gets more out of your app than out of a random ad, so they'll pay more for each view than AdMob does. Your users are exactly the people they want to reach.

### 1. Know your numbers first

Advertisers will ask how many people will see their ad. Collect these before you contact anyone:

- **Monthly active users:** count distinct users with a scan in the last 30 days. In the Supabase SQL editor:
  ```sql
  select count(distinct user_id) from scans where scanned_at > now() - interval '30 days';
  ```
- **Banner views per month.** Once ads are live, the Render logs record one `[sponsor] impression` line every time a sponsor banner is shown. Before any sponsor runs, estimate it from scans: each visit to Home or Stats shows the banner once.
- **Where your users are:** country and city, if you know it. A local coin shop only cares about nearby collectors.

Small numbers are fine. Be honest about them. A local shop paying $50 a month cares that the 300 people seeing the ad collect coins nearby.

### 2. Make a list of who to ask

The best fits are businesses that sell to collectors near you:

- Local coin shops and coin dealers. **Start here.** They're easy to reach in person.
- Coin shows and their organizers
- Shops that sell collecting supplies: albums, holders, magnifiers, coin scales
- Local coin clubs (many are ANA member clubs) that want new members
- Coin collecting YouTubers, newsletters and online stores
- Grading services: big companies, harder to reach, so try them once you have real numbers

Avoid ads that would hurt users' trust or break store rules: "cash for gold" buyers with bad reviews, crypto, gambling, payday loans, and anything that promises quick profit from coins. You decide what goes in your app.

### 3. Make a one-page media kit

One page (a PDF or a Claude Doc) with:

- What Obverse does, in two sentences, and a screenshot
- Your numbers: monthly users, monthly banner views, where users are
- What the sponsor gets: their name and message (or a 320×50 image) at the bottom of Home and Stats, marked "Sponsored", as the only sponsor, for one month
- What you report back: weekly views and taps
- The price
- Who to contact: the adult who handles money and agreements

### 4. Set a price

Direct sponsors pay per month. A fair starting point:

> monthly banner views ÷ 1,000 × $10

For example, 8,000 views a month comes to $80 a month. Round to a simple number. For the first sponsor, offer a **one-month trial at half price**, then the full price if they're happy. That's easier to say yes to, and it gives you real tap numbers for the next pitch.

### 5. Reach out

Walking into a local shop works best. Bring the app on your phone, show the banner, and leave the media kit. For businesses farther away, send a short email:

> Subject: Reaching coin collectors in [city]
>
> Hi [name],
>
> We built Obverse, a free app that identifies coins from a photo and estimates their value. [N] collectors used it last month, mostly in [area].
>
> We're offering one local business the sponsor spot at the bottom of the app's main screens: your name, a one-line message, and a link to your site, for $[price] a month. We'll send you the number of views and taps every week.
>
> Could I show you how it looks? It takes five minutes.
>
> [name], [phone]

Follow up once after a week. Most people say no or never reply, and that's normal. Ten to twenty contacts for one yes is a good result.

### 6. Put it in writing

Before the ad goes live, the adult writes up a one-page agreement and both sides sign it. It should cover:

- Start and end dates, price, and payment **before** the start
- Exactly what is shown and where, marked "Sponsored"
- What you report and how often
- That you guarantee views, not sales
- That you can refuse or remove an ad that is misleading or breaks store rules
- What happens if either side wants to end early

Money from sponsors is income, so the adult handling it should keep a record for taxes.

### 7. Run the campaign

1. Get from the sponsor their name, a one-line message (90 characters or fewer) and the web address the banner should open. An image is optional: 320×50 PNG, under 100 KB. To host the image yourself, put it in `server/static/` (create the folder) and use `https://<your server>/static/<file>.png`.
2. Add a tracking tag to their link so their own analytics show your traffic: `https://theirshop.com/?utm_source=obverse&utm_medium=app&utm_campaign=sponsor`
3. On Render, set:

   | Setting | Example |
   |---|---|
   | `SPONSOR_NAME` | `Main St Coins` |
   | `SPONSOR_TEXT` | `Free coin appraisals every Saturday` |
   | `SPONSOR_URL` | `https://mainstcoins.com/?utm_source=obverse&utm_medium=app` |
   | `SPONSOR_IMAGE_URL` | (optional) `https://<your server>/static/mainst.png` |
   | `SPONSOR_ENDS` | `2027-01-31`, the last paid day |

   Save, wait for the deploy, then open Home in the app and check the banner and the tap. No new app build is needed. `SPONSOR_URL` must start with `https://`, or the banner won't appear.
4. **Report every week.** In the Render dashboard, open **Logs** and search for `[sponsor] impression` and `[sponsor] click`, and count the lines for the week. Render only keeps logs for a short time, so write the numbers down each week instead of waiting until the end. Send the sponsor views, taps and taps ÷ views.
5. The banner switches off by itself after `SPONSOR_ENDS`. To end it early, clear `SPONSOR_NAME`.

### Rules for ad content

- Every sponsor banner says "Sponsored". The app does this for you, so don't remove it. US law (the FTC) requires ads to be clearly marked.
- The ad must be true and must not exaggerate. "Free appraisals Saturday" is fine. "Your pennies could be worth millions!" is not.
- It has to suit everyone, because the app's age rating is 4+ or Everyone.
- The link must go to the sponsor's real website over https, not to a download or a form that asks for payment details.
