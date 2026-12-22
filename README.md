# OneRaise

Milestone crowdfunding: donors pledge into escrow, and each stage of a campaign
releases to its creator only after donors have seen the work and had 72 hours
to dispute it. A creator can also go without escrow, and donations then go
straight to them.

## Running it

```bash
npm install
vercel link              # once: connect this folder to the oneraise-v2 Vercel project
vercel env pull .env.local
npm run dev              # http://localhost:3000
```

The site is fully dynamic. Every page renders per request from a Postgres
database on Neon, provisioned through the Vercel Marketplace. On the first
request against an empty database the schema is created and seeded, with
every date relative to that moment, so a fresh database always has a review
window closing tonight and a dispute at its deadline.

There are two databases, each a Neon resource connected to the Vercel project:

| Resource | Vercel environments | Holds |
| --- | --- | --- |
| `oneraise-db` | Production | The live site's data |
| `oneraise-dev` | Preview, Development | Seeded demo data for local work and pull-request previews |

`vercel env pull .env.local` fetches the Development settings, so local work
and every preview deployment use `oneraise-dev` and never touch the live site.
Previews share that one database with each other and with local development.

```bash
npm run db:reset -- --yes   # drop every table in oneraise-dev; the next request re-seeds
```

`db:reset` refuses without `--yes` and prints which database host it would
wipe.

### Working on production data

Nothing local reaches production by default. When a task really needs it,
pull the production settings into a file Next.js never loads, use it, and
delete it:

```bash
vercel env pull --environment=production .env.production.admin
npm run user:password:production -- tomi@example.org
rm .env.production.admin
```

Don't use `vercel env run -e production` for this: it lets the values in
`.env.local` win, so the command would quietly run against `oneraise-dev`.

### Demo accounts

Every seeded donor and creator account uses the password **`oneraise-demo-2026`**.

| Email | Role |
| --- | --- |
| `amina@example.org` | Donor — pledges on three campaigns, two stages waiting on her review |
| `hausa@example.org` | Creator — Kofar Mata dye pits, a stage in review with an open dispute |
| `rootwork@example.org` | Creator — two campaigns (switch between them in the sidebar) |
| `tomi@example.org` | Admin — trust & safety |
| `ruth@example.org` | Admin — trust & safety |

The admin accounts don't use that password: it is published here, and an
admin can approve releases and read every account. They are seeded with a
random password nobody knows, so nobody can sign in as an admin until you set
a password from a machine that has the database URL:

```bash
npm run user:password -- tomi@example.org
```

It asks for the new password at a hidden prompt, signs the account out
everywhere, and works for any account, not only admins. It acts on
`oneraise-dev`; for the live site use `user:password:production` as described
under [Working on production data](#working-on-production-data).

### Adding admins

An admin who manages admins sees **Make admin…** on any account in
Admin → Users, and chooses what the new admin can see and do: start from a
preset (Full access, Support, Trust & safety, Finance), then tick single areas
on or off: disputes, releases, identity checks, refunds, moderation, campaigns,
users, support inbox, newsletter, escrow ledger, email log, audit log. Nothing
is ticked to begin with, so access is always chosen on purpose. **Change
access** edits an admin's areas later, and **Remove admin rights** takes them
away. Each change, with the areas granted, is in the audit log.

An admin only sees the sidebar sections, overview queues and exports for their
areas; opening any other admin page sends them back to the overview with a
note, and every admin action re-checks the area on the server.

Ticking **Manages admins** gives every area, plus making admins, changing their
access and removing them. Other admins can't suspend or reset another admin's
account. Removing admin rights returns the account to creator if it owns a
creator profile, otherwise to donor.

Admins made before areas existed, and anyone set as a manager in the database,
have every area. To make someone a manager from the database (production's, for
the live site):

```sql
UPDATE users SET manages_admins = 1, admin_permissions = NULL WHERE email = 'someone@example.org' AND role = 'admin';
```

### Admin tools

Beyond the queues (disputes, releases, identity, refunds, moderation):

- **Inbox:** contact-form messages, open until someone marks them handled.
  Every admin is emailed when one arrives.
- **Campaigns:** every campaign with search and status filters. Pause, resume,
  or take down and refund, each with a reason that goes in the audit log.
- **Users:** besides reset, two-factor reset, export and suspend, a locked
  account can be unlocked, and a creator's payout account can be removed when
  they ask to change it. They're emailed to add the new one, and a verified
  creator needs a fresh identity check before the next release.
- **Newsletter:** footer sign-ups, with unsubscribe and a CSV export of
  current subscribers for an email tool.
- **Emails:** every email production asked Resend to send, with failures and
  their errors (`email_log`).

### Two-factor

Any account can turn on two-factor at `/account/two-factor` (linked from the
Security card in settings): scan the QR code with an authenticator app, confirm
a code, and save the ten recovery codes shown once. After that, a correct
password leads to `/two-factor`, and only a valid code opens the session.
"Trust this browser" skips the code on that browser for 30 days.

Admin accounts must have it: admin pages, admin actions and admin exports stay
closed until it's on. It can't be turned off on an admin account, or on a
creator's while one of their campaigns is live. A recovery code signs in once
and turns two-factor off so it can be set up on a new phone.

If someone loses their phone and their recovery codes, an admin can use
**Reset two-factor** in Admin → Users (another admin's account needs an admin
who manages admins). As a last resort, in the database:

```sql
UPDATE users SET two_factor = 0, totp_secret = NULL, totp_pending = NULL, totp_last_step = NULL WHERE email = 'someone@example.org';
DELETE FROM recovery_codes WHERE user_id = (SELECT id FROM users WHERE email = 'someone@example.org');
```

### Files

Uploaded images (campaign photos, creator profile and cover pictures, donors'
profile pictures) are kept in a private Vercel Blob store, not in the database:
`oneraise-files` for Production, `oneraise-files-dev` for Preview and
Development, chosen by `BLOB_READ_WRITE_TOKEN`. Rows store only the file's pathname
(`src/server/files.ts`). `/campaign-image/…` and `/creator-image/…` stream them,
with a version in the URL so browsers can cache each one for good. Images saved
before this change are moved to Blob at startup.

A donor can add a picture when they sign up, and change or remove it in Account
settings (`src/server/donor-photo.ts`). The browser crops it to a 256-pixel
square first, which also drops the location a phone writes into its photos.
`/donor-image/…` serves it by the file's random name, only while it's the
account's current picture. It shows wherever the donor's name does, so hiding
their name hides it too. Admins can take one down in Admin → Users.

A donor who comes in with Google starts with the picture on their Google
account (`src/server/google-picture.ts`). We keep our own copy, so visitors'
browsers never ask Google for it. `users.photo_declined` remembers that a
picture was taken away, so the next Google sign-in doesn't put one back.

Identity documents (photo ID, address proof, bank statement) go from the
creator's browser straight into the same private store, under
`identity/<creator id>/`, using short-lived tokens from `/api/identity-upload`,
because phone photos often exceed the 4.5 MB a Vercel Function accepts. Admins
with two-factor open them from the identity queue through
`/admin/identity/<check>/<document>`, which never caches and records every view
in the audit log. No automated screening runs yet: a moderator compares the
files, and the bank statement against the payout account shown beside them.

### Bot protection and rate limits

The public forms (sign-in, sign-up, password reset, unlock link, two-factor,
contact, report, newsletter) run `guardForm` (`src/server/guard.ts`) before
doing any work. It asks Vercel BotID whether the request came from a person
(`src/instrumentation-client.ts` attaches the challenge to every POST; outside
Vercel the check always says human), then counts attempts per form and client
IP in `rate_limits`. The limits are in `guard.ts`, for example five password
resets an hour from one connection.

### Money and currencies

The books are in whole US dollars. What visitors see is that amount in their own
currency at a recent rate, rounded to three figures, so it's an estimate
(`src/lib/currencies.ts`). `visitorMoney` (`src/server/money.ts`) settles the
currency once per request:

1. The one they picked, in the picker in the footer, on campaign pages and in
   the donor and creator dashboards. The `or_currency` cookie keeps it for a year.
2. The one of the country their connection is in, which Vercel looks up from the
   IP address (`x-vercel-ip-country`).
3. Dollars, when that country is unknown or there's no rate.

The rate (`src/server/rates.ts`) is the middle of what sellers on Binance P2P ask
for one USDT, a coin that holds at a dollar. The naira and the cedi aren't traded
there, so they use Bybit P2P's. If neither has at least four sellers, or their
price is nowhere near the bank market's, it's the bank market's rate, from a file
published once a day.

Rates are kept in `exchange_rates`. One older than 15 minutes is still used while
a new one is fetched after the response, one older than 48 hours isn't used at
all, and a currency is asked about at most every two minutes. Only the first
visitor in a currency waits, for up to 2.5 seconds. While neither exchange
answers, the last P2P rate stays until it's 48 hours old: the bank market's can
be 5 to 10% away, and every amount would jump.

Neither exchange has an official feed of P2P prices. These are the addresses
their own websites read, so they can change or stop answering without notice;
the server log then says `No KES rate from Binance`.

Admin pages, emails, CSV exports, share cards and the policies stay in dollars.
The one exception is **By currency** in the escrow ledger, which shows both.

A custom donation, or a campaign's goal and stages, can be typed in another
currency. The form turns it into whole dollars, and stages still add up to
exactly the goal. Only the dollars are stored, plus the currency a campaign was
typed in (`campaigns.currency`).

Off Vercel nothing looks up the country, so local pages are in dollars until you
pick a currency or send the header yourself:

```bash
curl -s -H "x-vercel-ip-country: NG" http://localhost:3000/ | grep -o "₦[0-9.,]*[MB]*" | head
```

### Email

Email goes through Resend (`src/server/mail.ts`), from
`OneRaise <no-reply@oneraiseapp.com>` (override with `ONERAISE_MAIL_FROM`). The
`RESEND_API_KEY` is set for Production only, so local work and previews never
email anyone; in development the auth pages show their links on screen instead.
To get those on-screen links in a production build (`next start`), set
`ONERAISE_EMAIL_PREVIEW=1`, never on a public deployment, since it would let
anyone reset any account.

What's sent (`src/server/notify.ts`), always after the response:

| Email | To | When |
| --- | --- | --- |
| Confirm your email | New account | Sign-up, or "resend" |
| Reset your password | Account owner | Forgot password, or support's reset |
| Unlock your account | Account owner | After the five-failure lock |
| Donation receipt | Donor | Every donation |
| New donation | Creator | Every donation, if "Every new donation" is on (off by default) |
| Stage ready for review | Donors | A stage is submitted ("A dispute window is about to close", on by default) |
| Review window closes soon | Donors | About 12 hours before the window closes, once per stage, by the hourly `review-reminders` schedule |
| Stage released | Creator | A stage is released ("A payout lands in your account", on by default) |
| Refund on its way | Donors | A refund batch includes them ("A refund is issued to you", on by default) |

The `review-reminders` schedule (`vercel.json`) runs
`src/app/api/schedules/review-reminders/route.ts` every hour. The schedule
trigger makes that function private: only Vercel's scheduler can call it.
Schedules run in Production; Preview schedules start disabled.

### Sign in with Google

**Continue with Google** sits on the sign-in page and on step 2 of sign-up
(`src/server/google.ts`, `src/app/auth/google/`). It uses OpenID Connect with
PKCE, state and nonce, and keeps the site's own sessions:

- **A Google account already linked** signs straight in.
- **An existing account with the same email** gets the Google account linked, and its owner is emailed. If that
  account's email was never verified, its password, sessions and two-factor are cleared first: whoever set them may
  not own the address, and Google has just shown who does.
- **No account yet:** `/signup/google` asks for account type, name, country and the terms, and shows a donor their
  Google picture to keep, change or remove. Google has already verified the email; the account gets a random
  password, and "Forgot password?" sets a real one.
- **A donor without a picture** gets their Google one, and their dashboard says so.
- **Two-factor still applies.** Google replaces the password, not the code.
- **Suspended accounts** are refused. So is a Google account whose email Google hasn't verified.

Setting it up, in [Google Cloud console](https://console.cloud.google.com) (the account needs 2-Step Verification):

1. Create a project, then open **Google Auth Platform**.
2. In **Branding**, set the app name, support email, home, privacy and terms links, and the authorized domain
   `oneraiseapp.com`. In **Audience**, choose External and publish the app. The scopes used (`openid email profile`)
   need no Google review.
3. In **Clients**, create a **Web application** client with the redirect URI
   `https://www.oneraiseapp.com/auth/google/callback`. It needs no JavaScript origins: the exchange happens on the
   server. Google shows the secret only once.
4. Add the client ID and secret to Vercel (Production), then redeploy:
   - `vercel env add GOOGLE_CLIENT_ID production`
   - `vercel env add GOOGLE_CLIENT_SECRET production`, marked Sensitive.

Until Google verifies the brand, its screen says "oneraiseapp.com" instead of the OneRaise name and logo. For that, the
same Google account proves the domain in Search Console (a Domain property, with a TXT record at the registrar), uploads
`brand/png/google-consent-logo-120.png` in **Branding** and presses **Verify branding**. Google also reads the home page
and `/privacy`, which has to say what we take from Google and what happens to it. Changing the name, logo or links means
verifying again.

Previews have no fixed address to register with Google, so leave the variables out of Preview: the buttons stay hidden
there.

### Logo

The logo, the Open Ring, and its usage guide are in [`brand/`](brand/README.md). The site uses copies cut from those
masters, so a change to the logo has to reach each of them:

| Where it shows | File |
| --- | --- |
| Top bars, dashboard sidebars, footers, photo placeholders | `src/components/ui/brand-logo.tsx`, inline so it takes the text colour |
| The giant name along the footer | `src/components/ui/giant-name.tsx`: the letters of the horizontal logo, with the ring as the O |
| Browser tab and home screen | `src/app/favicon.ico`, `icon.svg`, `apple-icon.png` and `manifest.ts`, with `public/brand/icon-*.png` and `maskable-512.png` |
| Share cards | `assets/og/logo.svg`; the home card also draws the ring large |
| Emails, and the page shown when the site itself fails | `public/brand/logo-on-cream.png` |

### Error tracking

Errors go to Rollbar (added through the Vercel Marketplace, connected to
Production and Preview). Server errors arrive through `onRequestError` in
`src/instrumentation.ts`, with only the method, path and route attached, never
headers. In the browser, `src/lib/rollbar-client.ts` reports uncaught errors and
whatever the error pages catch. Locally there's no token, so nothing is sent.
The integration named the variables `ROLLBAR_ONERAISE_V2_SERVER_TOKEN_1797837797`
and `NEXT_PUBLIC_ROLLBAR_ONERAISE_V2_CLIENT_TOKEN_1797837797`; the code reads
those names.

### Tests

```bash
npm test          # unit tests: escrow maths, donation amounts, currencies and rates, TOTP, encryption, passwords
```

`npm run test:db` runs real releases and refunds against a freshly seeded
Postgres and checks the ledger still balances. It also checks who gets which
email, that a donor who hides their name or closes their account is off the
public pages, picture included, who can open a stage's photos and receipt and
when, what a campaign without escrow does with donations, and that whatever
currency people see, dollars are what's stored. The exchanges are stood in for,
so no test asks them for a rate. It wipes the database it's given, so it refuses anything but one
on this machine and needs `ONERAISE_TEST_DB=1`:

```bash
DATABASE_URL=postgres://user@localhost:5432/oneraise_test ONERAISE_TEST_DB=1 npm run test:db
```

GitHub Actions (`.github/workflows/ci.yml`) runs lint, typecheck and both test
suites on every pull request, with a Postgres service container.

### Environment

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Pooled Postgres connection string (set by the Neon integration, per environment) |
| `DATABASE_URL_UNPOOLED` | Direct connection, used by `npm run db:reset` when present |
| `ONERAISE_ENCRYPTION_KEY` | 32 random bytes, base64. Encrypts payout details and two-factor secrets (`src/server/secret-box.ts`). Production has its own; Preview and Development share one because they share `oneraise-dev`. Losing it makes that data unreadable |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob store for uploads (set by Vercel per environment) |
| `RESEND_API_KEY` | Resend API key, Production only. Without it no email is sent |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Sign in with Google (Google Cloud OAuth client). Without them the Google buttons are hidden |
| `ONERAISE_EMAIL_PREVIEW` | `1` shows auth links on screen in production builds |

## How it fits together

```text
src/server/db.ts           Postgres pool, schema, first-run seeding, tx() helper
src/server/seed.ts         the starting world (campaigns, people, disputes, refunds)
src/server/domain.ts       escrow maths, milestone phases, release / refund operations
src/server/auth.ts         database sessions (httpOnly cookie, hashed token)
src/server/money.ts        the currency each visitor sees, at the rate from rates.ts
src/server/queries/*       read side: turns rows into the view models pages render
src/server/actions/*       write side: Server Actions for every form and button
src/lib/view-models.ts     the shapes components receive
```

- Figures are never stored: raised, backers, escrow held, refunds and payouts
  are computed from pledges, payouts and refunds on every request.
- Money is stored in whole US dollars and shown in the visitor's currency (see
  [Money and currencies](#money-and-currencies)); timestamps are epoch
  milliseconds.
- Escrow is the creator's choice, made in step 3 of the campaign form and fixed
  once it's saved (`campaigns.escrow`). Without it there are no milestones, and
  everything raised counts as released, so nothing is ever held or refunded.
  Those campaigns say "No escrow" wherever they're listed and before a donation
  is confirmed, and take donations only while their creator is verified with a
  payout account on file.
- Every Server Action re-checks who is signed in and what they may do; every
  moderator decision writes an audit-log entry.
- To show a stage is done, its creator uploads up to eight photos and one
  receipt (`src/server/evidence.ts`). The browser redraws photos, which drops
  the location the camera saved. `/stage-proof` streams the files: photos to
  anyone once the stage is submitted, the receipt only to the campaign's donors,
  its creator and reviewers. Nothing can be taken back after that, and more can
  be added only while a moderator is asking for it. Demo stages have captions
  with no files behind them.
- Pages send a desktop and a phone layout. `<Only>` (`src/components/ui/only.tsx`)
  drops the one that isn't on screen, so no field id exists twice.
- Pledges are recorded without taking payment — there is no payment processor
  yet.
