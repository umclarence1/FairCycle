# FairCycle web app (AppCyclers, CIR-B)

Fair, explained prices for old electronics in Northern Ghana, easy hand-over, and a staff dashboard for AppCyclers.
Northern Ghana Innovation Hackathon 2026. The look follows AppCyclers' AYAT site (ayat.africa).

## Run it on your laptop

You need Node.js 18 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000

| Page | Who | What it is |
| --- | --- | --- |
| `/` | Everyone | Home: what we accept, how it works, partner agents |
| `/check` | Customers | Price check in 3 screens: item → condition → price, hand-over and details |
| `/points` | Customers | Points by phone number (only that person's own hand-overs) |
| `/call` | Everyone | The AppCyclers phone line, as a phone on screen (and "Call my real phone" via Twilio) |
| `/review` | Translators | Check and correct translations, listen to them, download or upload a sheet |
| `/dashboard` | AppCyclers staff | Totals, Collection Days, reasons for "no", pledges, price table |
| `/staff/login` | Staff and translators | Sign-in (linked quietly in the footer) |

## Passwords (`.env.local`, and Vercel > Settings > Environment Variables)

```
KHAYA_API_KEY=your_khaya_key          (no quotes) website translation
KHAYA_VOICE_API_KEY=second_key        phone line speech (falls back to KHAYA_API_KEY)
KHAYA_BACKUP_API_KEY=third_key       used automatically when another key hits a Khaya limit
STAFF_PASSWORD=choose-a-long-password  dashboard, prices, all pledges
REVIEWER_PASSWORD=another-password     translators: /review only
```

Restart `npm run dev` after changing them. Changing a password signs those people out.
Customers never see the dashboard, other people's pledges, or the staff APIs.

## Phone line (`/call`)

For people who do not read or do not use smartphones. A caller picks a language (Dagbani, Gurune, Kusaal, Twi,
English), presses keys to describe the device, hears the fair price explained, and books a hand-over. The booking
lands on the dashboard with a **Phone line** badge (`channel: "voice"`).

- **One call engine** (`lib/voice/flow.ts`) runs both the on-screen phone and real calls. It asks the same simple
  checks as the website ("Does it switch on? Yes 1, No 2, Not sure 3") and prices with the same `estimate()`, so the
  phone and the website always give the same price. Test: `npx tsx scripts/test-voice-flow.ts`.
- **Never stuck:** a wrong key or silence replays the question once, then takes the default.
- **Short call** (demo, about 13 key presses) or **Full call** (adds main menu, more items, points by phone, 0 = agent).
- **Speech:** each sentence is translated ahead of time (same `/review` page as the website, keys `voice.*`) and
  spoken by Khaya. Amounts, dates and reference numbers are said in English ("two hundred and ten cedis"), built
  from single recorded words, because number translation is unreliable and money is often said in English.
  If a recording is missing the call falls back to English, then the browser's own voice, then captions only.
- **Record before a demo** (with `npm run dev` running): `node scripts/record-voice.mjs` (all languages) or
  `node scripts/record-voice.mjs dag`. Recordings live in `.data/tts`. Khaya allows ~10 requests a minute, so a full
  run takes about 30 minutes; it can be stopped and restarted.
- **Speech recognition** ("say what is wrong") is not included: Khaya's speech-recognition route could not be confirmed,
  and keys work in a noisy hall. Keypad only.

### Real calls ("Call my real phone", Twilio)

Switched off until these are set (Vercel > Environment Variables). Twilio must reach the site, so it needs the public
HTTPS address (Vercel, or `ngrok http 3000` locally):

```
TWILIO_ACCOUNT_SID=ACxxxxxxxx
TWILIO_AUTH_TOKEN=xxxxxxxx
TWILIO_FROM_NUMBER=+1xxxxxxxxxx
PUBLIC_BASE_URL=https://your-app.vercel.app
```

Every Twilio request is checked with its signature. One call per number per minute. Trial Twilio accounts only call
verified numbers and play a trial message; upgrade before a live demo, and check the per-minute price to Ghana.
On Vercel also set Supabase, otherwise pledges and recordings reset.

### Demo script (about 90 seconds)

1. Staff dashboard on the projector, **Reset demo data** (Lamashegu at 4 of 5 Collection Day pledges).
2. Open `/call`, Short call. Press the green button.
3. Press 1 (Dagbani) → 1 (phone) → 1 (Tecno) → 2 (2–4 years) → 1, 2, 1, 1 (switches on; screen cracked; charges; battery fine).
4. The price is explained in Dagbani, amounts in English; captions and the price card appear on screen.
5. Press 1 (Collection Day) → 1 (Lamashegu). The reference number is read out.
6. Dashboard: a new pledge with the **Phone line** badge; Lamashegu reaches 5 of 5 and shows *Schedule Collection Day*.
7. Say: "In real use this is a short code. Like other companies' lines, calls cost the normal airtime rate for now; once a telecom sponsor joins, it can become toll-free."

## Checks before a demo

```bash
npm test               # call engine: 27 checks (every menu, wrong keys, silence, prices match the website)
npm run test:e2e       # with the app running: web price check, points, staff lock, phone call, dashboard,
                       # learning from final prices, Collection Day scheduling, translator lock (resets demo data)
npx tsx scripts/record-demo-amounts.ts   # record the demo call's amounts as smooth phrases (after price changes)
node scripts/record-demo-video.mjs       # silent backup video of the stage demo -> demo/backup-demo.webm
```

Accessibility: all public pages pass axe with no serious issues (contrast and screen-reader names), desktop and phone.
Public endpoints have request limits, and reference numbers are always unique.

## Points (modelled on MTN Rewards)

- **Earn on value:** 2 points for every GH¢1 AppCyclers pays, counted on the final price once collected
  (like MTN counting real spending), plus +30 per battery and +10 per charger or cable (hard to recycle),
  at least 20 per item, and +50 when a friend hands over with your code. 1,000 points = GH¢10.
- **Redeem:** GH¢5 airtime (500), GH¢8 data (800), GH¢10 Mobile Money (1,000), GH¢20 off a partner-shop repair (1,500),
  on the website or by phone (call the line, press 2: balance, then a redeem menu, like `*550#` option 7).
- **Send points** to another number (from 100 points). On the website, redeeming and sending are confirmed with one
  of the person's reference numbers, like a PIN; on real calls the caller ID proves the number.
- **Expiry:** each point lasts 12 months; the page warns when points are about to expire.
- Every movement is kept in a ledger and shown in the points history. Payout plus points always stays below 90% of
  what AppCyclers earns from the item. Redemptions are recorded but not paid out (concept: no airtime/MoMo provider connected).

## Running for a demo

Production mode is faster and steadier than `npm run dev`:

```bash
npm run build && npm start      # after any code change, build again
```

## How the price works (and what it is not)

It is **not** an AI diagnosis. Customers answer things they can see ("Does it switch on?", "Is the screen free of
cracks?", Yes / No / Not sure), and the price comes from a formula the customer is shown line by line:

```
price of a working one this age  -  repairs it needs  =  worth after repairs
customer gets their share (default 60%); AppCyclers keeps the rest to test, repair and resell
cannot be repaired at a fair cost -> bought for parts and metals by weight (customer gets 70%)
```

- **"Not sure"** counts half the repair cost and widens the range. Unknown brands and little sales history widen it too.
- **Real prices:** the starting numbers in `lib/prices.ts` are examples. Staff enter AppCyclers' real prices in the
  dashboard **Price table** (price when new, repair costs, GH¢ per kg). No code change needed.
- **It learns:** every final price staff record after collection is compared with the estimate. Each category's
  estimates move towards real final prices (fully trusted after 10 sales). The dashboard shows "Learned: −7% from 8 sales".
- **Sustainability rule:** payout plus points never go above 90% of what AppCyclers earns from the item.
- The estimate is a range; AppCyclers confirms the final price. Customers can send a photo after confirming so the
  price can be confirmed before collection.

## Northern Ghana languages

| Language | First draft | Spoken (for the phone line) |
| --- | --- | --- |
| Dagbani, Gurune, Kusaal, Twi | Khaya machine translation | Yes (Khaya) |
| Mampruli, Dagaare, Gonja, Kasem, Likpakpaanl | Native speakers on `/review` | Yes (Khaya) |

Machine translation for northern languages is weak (no engine does them well; Khaya is the best available), so:

1. **Short, whole sentences.** The English text (`locales/en.json`, about 180 sentences) has no blanks inside
   sentences, which machines and people translate best.
2. **Native-speaker review.** Translators sign in at `/review` with `REVIEWER_PASSWORD`, correct each sentence and
   press *Save as checked*. Or **Download sheet** → fill it in Excel or Google Sheets → **Upload sheet**.
   Checked sentences always win over the machine draft.
3. **Customers see a language** once 60% of sentences have text. It is labelled *Beta* until all are checked.
4. **Voice for the phone line.** Khaya can speak all these languages. The website does not show Listen buttons;
   the recordings (`/api/speak`, `scripts/record-voice.mjs`) are kept ready for the planned AppCyclers call line.

### Making the machine draft (Dagbani, Gurune, Kusaal, Twi)

Khaya allows only about **10 requests per minute**, so this runs slowly (about 20 minutes per language) and can be
stopped and restarted; finished sentences are kept and checked ones are never overwritten:

```bash
node scripts/translate.mjs all        # or dag, gur, kus, twi
```

### Recording the voice for the phone line (later)

When the call line is built, record every sentence once (with `npm run dev` running in another window):

```bash
node scripts/record-voice.mjs all     # or dag, gur, kus, twi, en
```

Recordings are saved in `.data/tts`. Run it again after translations change; only new sentences are recorded.

## Where things live

| File | What to change |
| --- | --- |
| `lib/prices.ts` | Categories, condition questions, starting prices, the formula |
| `lib/languages.ts` | Languages offered, Khaya codes |
| `lib/areas.ts` | Tamale areas and partner drop-off agents |
| `locales/en.json` | Every English sentence customers see |
| `tailwind.config.ts` | AYAT colours: green `#00553A`, lime `#A4CE4E`, olive `#6B8E23` |

Demo data loads on first run. Lamashegu starts with 4 Collection Day pledges, so one live pledge on stage unlocks its
Collection Day. Sign in as staff and use **Reset demo data** before each run-through (prices and translations are kept).

Device photos in `public/img/devices` are from Wikimedia Commons (CC BY, CC BY-SA, public domain); authors and licences are listed in `public/img/devices/credits.json` and shown on `/credits`.

## Put it online (Vercel + Supabase)

Without Supabase the app saves to a local file, which is fine on a laptop but resets on Vercel.

1. Create a free Supabase project, open SQL Editor and run `supabase/schema.sql`.
2. In Vercel, import this project and add `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` (the `service_role` key),
   `KHAYA_API_KEY`, `STAFF_PASSWORD` and `REVIEWER_PASSWORD`.
3. Deploy. Never put the service key in browser code or commit it to GitHub.
