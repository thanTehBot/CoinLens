# CoinLens

CoinLens is a phone app that identifies a coin from photos of both sides and shows an estimated value. Inside the app it is currently called Obverse. The final name is not chosen yet. See HANDOFF.md section 6.

It has two parts:

- A phone app built with Expo and React Native.
- A Python Flask server in `server/`. It identifies the coin, finds its price and saves the scan. Sign-in and the database use Supabase.

## Run the app

You need Node.js on a laptop and the Expo Go app on a phone.

    npm install
    npx expo start -c

The app needs a file named `.env.local` in this folder. Copy `.env.example` to `.env.local` and fill in the three values. HANDOFF.md section 5 explains them. Never put a secret key in this file.

Then scan the QR code with Expo Go.

## Run the tests

The first time, set up Python:

    python3 -m venv .venv
    source .venv/bin/activate
    pip install -r server/requirements.txt

Then, every time:

    npm test
    SUPABASE_URL=https://test.supabase.co SUPABASE_ANON_KEY=test OPENAI_API_KEY= NUMISTA_API_KEY= python3 -m unittest discover -s server/tests

The values in the second command are made up on purpose, so the tests never touch the real services.

## Read next

- [HANDOFF.md](HANDOFF.md): where the project stands, settings to change now, and the tasks left.
- [docs/AI_CONTEXT.md](docs/AI_CONTEXT.md): how the system works and the rules it must keep. Give it to an AI coding tool before any change.
- [docs/SUPABASE.md](docs/SUPABASE.md): the database.
- [docs/SERVICES.md](docs/SERVICES.md): settings for Render, Expo, OpenAI, Numista, email and Apple.
- [docs/ADS.md](docs/ADS.md): banner ads, setting up AdMob, and selling the banner to a sponsor.
- [docs/TEACHING_NOTES.md](docs/TEACHING_NOTES.md): for an instructor or mentor.
- [docs/history/](docs/history/): older notes and early prototypes. Not current.
