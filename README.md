# Physiotherapy · clinic platform

Website and practice management platform for physiotherapy clinics. Each clinic gets its own installation and database, and makes it its own from the admin screens: name, contact details, logo, colour, hours, prices and pages. No code change is needed.
Built with the MERN stack (MongoDB, Express, React, Node.js) and TypeScript, in French, Arabic (right-to-left) and English.

## What it does

| Area | Who | Status |
| --- | --- | --- |
| Public website: services, rehab pages per condition (ACL…), images and videos | Everyone | Done |
| Patient sign-up on the website, then booking in the calendar | Visitors (the clinic can turn it off) | Done |
| Patient space: booking requests, appointments | Patients (`client`) | Done |
| Patient space: treatment plan, steps and next step, sessions, bills | Patients (`client`) | Done |
| Management: patients, agenda, recurring working hours, booking requests | Admin and staff | Done |
| Management: patient file (plans, sessions, appointments, bills), billing and payments | Admin and staff | Done |
| Management: website pages, images and videos | Admin (and staff given `content.write`) | Done |
| Mobile app for Android and iPhone, see [mobile/README.md](mobile/README.md) | Patients and team | Done, not in the stores yet |

### Roles and permissions

- **admin** (the physiotherapist): can do everything, and is the only one who manages staff accounts.
- **staff**: get a set of permissions chosen by the admin (see `server/src/config/permissions.ts`), e.g. create patients, manage the calendar, view bills.
- **client** (patient): only ever sees their own data.

Patients open their own account on the website (`/register`), or staff create it for them. With an account made by staff, the patient receives a temporary password and must choose their own at first sign-in. Patients sign in with their phone number or email.

### Patient sign-up

A visitor gives a name, a phone number, an optional email and a password, and lands on the booking calendar. What they send is a request like any other: the clinic accepts or declines it. The patient list marks these accounts as "signed up online". Phone numbers are not verified, so check who you are dealing with before adding medical notes to such an account. New accounts are limited to 10 per hour and per address. The admin can turn sign-up off on the `My practice` page; only the clinic then creates accounts.

## Setting up a new clinic

1. Create an empty database and a server with its own `server/.env` (new secrets, `DEMO_MODE` left out).
2. Set `SEED_ADMIN_*` to the physiotherapist's name and email, then run `npm run seed:admin`, and `npm run seed:content` for starter pages.
3. The physiotherapist signs in, chooses a password and opens **My practice** (`/app/clinic`) to set the name (also in Arabic), contact details, logo and colour.
4. They set the working hours, then the session price and tax number (in the billing settings), and Gmail or WhatsApp if wanted.

Amounts are in Tunisian dinars. The time zone is `CLINIC_TIMEZONE`.

## Scheduling

- **Weekly slots** (`Working hours` page): e.g. Mon, Wed and Sun at 14:00, or Mon–Fri from 09:00 to 12:00 (one slot per session). Each rule can set its own capacity and duration, and a validity period.
- **Exceptions**: closures (whole days or one slot), a different capacity for one slot on one day, or an extra one-off slot.
- **Booking rules**: session length (60 min), patients per slot (3), how far ahead patients can book, minimum notice to book and to cancel, and how many open requests a patient may have.
- Patients see only free/full counts, never who booked. A request holds a seat until the clinic approves or declines it. Seats are allocated safely even when several patients book the last place at the same moment.
- Staff can book a patient directly (confirmed at once), including outside working hours, and record whether the patient came.
- In-app notifications tell the clinic about new requests and cancellations, and the patient about decisions.

All times are stored in UTC and shown in the clinic time zone (`Africa/Tunis` by default), with a 24-hour clock.

## Follow-up and billing

- A **treatment plan** has a condition, goals, ordered steps (upcoming, in progress, done), a planned number of sessions and the **next step** shown to the patient. Internal notes are never sent to patients.
- A **session** is recorded from a confirmed appointment (which is then marked done) or on its own, with what was done, exercises for home and pain before and after.
- **Bills** are in Tunisian dinars, stored as integer millimes so totals are exact. Numbers are sequential per year (`2027-0001`). Totals and status are computed by the server, never taken from input. Unbilled sessions can be added in one click at the default session price. A session can be on only one bill, even when two bills are created at the same moment.
- Payments (cash, card, cheque, transfer) can be partial; overpaying is refused. Once a bill has payments its amounts are frozen; a bill without payments can be cancelled, which frees its sessions. Bills print cleanly (or save as PDF) with the practice details set in the billing settings.

## Public website and content

- **Pages** are of two kinds: *services* (shown on the home page) and *conditions* (the injuries and problems treated, e.g. ACL, ankle sprain, low back pain), each at its own address such as `/conditions/ligament-croise-anterieur`.
- Each page has a title, a summary and a body in French (required), Arabic and English; visitors see French where a translation is missing. The body uses a light markup (paragraphs, `## headings`, `- lists`, `**bold**`), never HTML, so a page can never inject scripts.
- Pages have a cover image, a gallery with captions, and videos: either a file uploaded to the clinic, or a YouTube or Vimeo link. Embedded players only load when the visitor clicks (privacy-friendly `youtube-nocookie` and Vimeo `dnt`).
- A page stays a draft until it is published; drafts can be previewed in each language.
- **Media library**: images (JPEG, PNG, WebP, AVIF, up to 8 MB) and videos (MP4, MOV, WebM, up to 80 MB) are stored in MongoDB GridFS, so the database is the only thing to back up. The real file type is checked from its first bytes, not its name, and a file still used by a page cannot be deleted. Each image has alternative text for screen readers in the three languages.
- `npm run seed:content` adds starter pages (4 services, 5 conditions, in the three languages), published so the site is not empty on day one, for the clinic to review and adapt. It never overwrites a page that already exists.

## Live updates and notifications

- Screens update by themselves: a new booking request appears in the agenda, a patient sees their appointment confirmed, free seats change in the booking calendar, sessions and bills refresh, all without reloading. This uses Socket.IO at `/api/socket`.
- Each socket signs in with the same `httpOnly` cookie as the API, accepts only the allowed origins, and joins private rooms for its user and its permissions. Events only say *what* changed (ids); browsers then reload it through the API, which checks permissions as usual. Patients are only told that seats changed, never who booked.
- Sockets close when the access token expires, when sessions are revoked (password change, deactivation) or when permissions change; the browser renews its session and reconnects, then refreshes what is on screen in case it missed something. If the socket cannot connect, screens fall back to refreshing every minute.
- A new notification shows a pop-up and plays a short chime (generated in the browser, no audio file). On their account page everyone chooses: sound on or off, system alerts when the app is in the background, and which kinds of notifications they want at all.
- When running several API instances behind a load balancer, add the Socket.IO Redis adapter and sticky sessions.

## Dashboard and activity log

- The overview page gives the team today's appointments, requests to review, how full this week and next week are, what is still owed (and overdue), sessions not billed yet, and monthly charts over 3, 6 or 12 months: revenue billed and received, attended appointments and no-shows, sessions with average pain relief, new patients, the largest balances and the conditions being treated.
- Data comes from `GET /api/stats/overview`. Each section is only computed for people holding the permission that guards the same data elsewhere (`appointments.read`, `billing.read`, `patients.read`, `sessions.read`), so the dashboard never shows more than the other pages. It refreshes live.
- Charts are plain HTML and CSS (no chart library). Each bar group is reachable by keyboard and named for screen readers, and every chart can switch to a table of its numbers.
- The activity log (`/app/activity`, permission `audit.read`) lists who did what and when: sign-ins and lockouts, appointments, sessions, bills and payments, accounts, schedule and website changes. It filters by type, author, dates and patient; each patient and team member file links to their own history. Entries record the patient concerned so a patient's history includes actions done on their file.

## Email (Gmail) and WhatsApp messages

The admin sets everything up on **Messages et rappels** (`/app/messages`); nothing about it lives in `.env`.

- **What is sent.** Patients: a reminder before each confirmed session (24 h by default, 1 to 168 h), and a message when a request is accepted or declined, or when the clinic books or cancels for them. Team members who manage appointments: an email for each new request and each cancellation by a patient. Each event can be switched off, and each person can turn email or WhatsApp off on their account page (alongside the in-app notification choices, which also apply). Messages are written in the person's language (French, Arabic right to left, English).
- **Gmail.** Turn on 2-Step Verification on the clinic's Google account, create an app password at <https://myaccount.google.com/apppasswords>, then enter the address and the 16-character password. Gmail allows about 500 messages a day (2,000 with Workspace). Changing the account password removes app passwords.
- **WhatsApp.** Uses Meta's WhatsApp Cloud API: create a Business app with WhatsApp, verify the clinic's number and copy its *Phone number ID*, then create a system user token with `whatsapp_business_messaging`. Businesses may only start a conversation with an approved template, so create one *Utility* template per patient message in WhatsApp Manager, in `fr`, `ar` and `en`, with the named variables `{{patient_name}}`, `{{date}}`, `{{time}}` and `{{clinic_name}}`. The page shows a suggested text for each one, ready to copy, and the suggested names (`rappel_seance`, `rdv_confirme`, `rdv_refuse`, `rdv_reserve`, `rdv_annule`). Only patients with a phone number get WhatsApp messages; numbers without a country code get the default one (216).
- **Testing.** Each channel has a *Send a test* button that uses the saved credentials, even before the channel is switched on, and shows Google's or Meta's own error when it fails.
- **Delivery.** Messages go into a queue (`outboundmessages`) that a worker in the API process sends every 20 seconds. Temporary failures are retried after 1, 5, 30 and 120 minutes, five attempts in all; refused credentials or invalid numbers fail at once. Reminders for appointments cancelled in the meantime are dropped. The page lists every message with its status and error, and a failed one can be sent again. Records are kept for a year.
- **Secrets.** The app password and the access token are encrypted (AES-256-GCM) before they are stored, are never sent back to the browser, and the activity log records only which settings changed. Set `MESSAGING_ENCRYPTION_KEY` (32+ random characters; required in production) and keep it: changing it makes the saved secrets unreadable, and they must be entered again.
- **Environment.** `PUBLIC_APP_URL` is the site's public address used in links inside messages (defaults to the first `CORS_ORIGINS` entry). `MESSAGING_WORKER=false` stops sending from an instance (the end-to-end tests use it; with several API instances, run the worker on one).

## Project layout

```
server/   Express + Mongoose REST API (TypeScript)
client/   React + Vite + Tailwind single-page app (TypeScript)
mobile/   Android and iPhone app, Expo + React Native (TypeScript), with its own package-lock
e2e/      Playwright end-to-end tests of both together
```

## Getting started

Requirements: Node.js 20+ and a MongoDB database (MongoDB Atlas or local).

```bash
npm install                       # installs both workspaces
cp server/.env.example server/.env   # then set MONGODB_URI and the two JWT secrets
npm run seed:admin                # creates the first admin from SEED_ADMIN_* variables
npm run seed:content              # optional: starter service and condition pages
npm run dev                       # API on :4000, web app on http://localhost:5173
```

Mongoose creates the collections and indexes automatically on first use.

### Demo data

To try every screen with a realistic clinic, point `MONGODB_URI` at an empty database and run:

```bash
npm run seed:demo                # refuses if the database already has patients
npm run seed:demo -- --reset     # wipes the database first
```

It creates a fictional clinic ("Cabinet Démo") with a physiotherapist, a secretary and an assistant physiotherapist with different permissions, 18 patients (French, Arabic and English interfaces, one deactivated), working hours with a closure, a reduced slot and an extra evening slot, treatment plans for ACL, ankle sprain, low back pain, shoulder, knee replacement, neck pain, stroke, tennis elbow and wrist fracture, about five months of appointments and session notes, pending booking requests, a full slot, missed and cancelled appointments, bills (paid, partly paid, unpaid and one cancelled) with payments, notifications and the website pages. Dates follow today's date, so the agenda always has a past and a future. Every demo account uses the password `Demo-Pass-2026`, and the accounts to try are printed at the end. If an admin already exists (from `seed:admin`) it is kept with its own password.

### Demo mode

To show the product to a prospect, set `DEMO_MODE=true` in `server/.env` on a database filled by `seed:demo`. The sign-in page then lists four accounts (physiotherapist, secretary, assistant, patient) with their password, and one click signs in.

- The accounts appear only when **both** the setting is on and the database was made by the demo seed. In production the API refuses to start with one and not the other, so a real clinic can neither show these accounts nor run on them.
- Visitors share the accounts, so passwords, sign-in details and message settings of the demo cannot be changed, file uploads are off, and wrong passwords do not lock an account. Everything else can be tried.
- Visitors' changes stay until the demo is reset. On a public demo, run `npm run seed:demo -- --reset` every night (cron). In production it runs only with `DEMO_MODE=true`, and wipes only a database made by the demo seed.

### Useful scripts

| Command | What it does |
| --- | --- |
| `npm test` | API integration tests (in-memory MongoDB) and web app tests |
| `npm run e2e` | End-to-end tests in a real browser (needs MongoDB on `localhost:27017`, see below) |
| `npm run lint` / `npm run typecheck` | Static checks |
| `npm run build` | Production build of both apps |

### End-to-end tests

`npm run e2e` starts the API on port 4100 with a throwaway `physio-platform-e2e` database (dropped at the start of every run) and the web app on port 5273, then drives Chromium through:

- the public site in French and Arabic, on desktop and mobile;
- the full clinic path: first admin sign-in with forced password change, patient account creation, booking request, approval, session notes, bill and payment, and what the patient then sees;
- that a patient cannot reach team pages or data;
- [axe](https://github.com/dequelabs/axe-core) accessibility checks (WCAG 2.1 AA) on every screen visited, in both writing directions.

Run `npx playwright install chromium` once in `e2e/` first. Set `E2E_MONGODB_URI` to use another database (its name must end in `-e2e`). The same tests run in CI against a MongoDB service.

## Security

- Passwords hashed with bcrypt (12 rounds); policy of 10+ characters with a letter and a digit.
- Short-lived access token (15 min) and rotating refresh token, both in `httpOnly`, `SameSite=Strict` cookies (`Secure` in production). A reused refresh token revokes the whole session family.
- The mobile app cannot use those cookies: with `X-Client: mobile` it receives the same tokens in the response body instead, sends the access token as `Authorization: Bearer`, and keeps them in the phone's secure storage. A browser session never exposes its tokens this way: a request carrying the header gets no cookies and cookies are never turned into tokens.
- Every request reloads the user, so disabling an account, changing permissions or changing a password takes effect immediately.
- Account lockout after 5 failed sign-ins (15 min) and rate limiting on auth endpoints; identical errors for unknown accounts and wrong passwords.
- CSRF protection: SameSite cookies plus a required `X-Requested-With` header on every state-changing request, with a strict CORS allow-list.
- Strict input validation with zod (unknown fields rejected), so query values are always plain strings and numbers (no NoSQL operator injection), escaped search regexes, 100 kB body limit.
- Helmet security headers, no stack traces in responses, sensitive fields redacted from logs, and an audit log of security events (sign-ins, lockouts, account changes, password resets).
- Uploads: type detected from the file's content (no SVG or HTML), size limits enforced while streaming, safe download names, and files served with `nosniff` and a `default-src 'none'` content security policy.
- In production the API refuses to start with the example secrets from `.env.example`, a missing `MESSAGING_ENCRYPTION_KEY`, or one equal to a JWT secret. It warns when `TRUST_PROXY` is 0: behind a reverse proxy, set it to the number of proxies (usually 1), otherwise every visitor shares the proxy's address for rate limits.
- A locked account (5 wrong passwords) only says it is locked to someone who gives the right password; anyone else gets the usual "wrong identifier or password", so lockouts never reveal which accounts exist.
- Gmail and WhatsApp credentials are encrypted at rest with a key from `MESSAGING_ENCRYPTION_KEY` and never returned by the API.
- CI fails if a runtime dependency has a known high or critical vulnerability (`npm audit`).
- When deploying the web app, serve it with a content security policy that allows `frame-src https://www.youtube-nocookie.com https://player.vimeo.com` for the video players.

## Internationalisation

All UI text lives in `client/src/i18n/locales/{fr,ar,en}.json` (a test checks the three files have the same keys).
The API returns stable error codes (e.g. `INVALID_CREDENTIALS`) that the web app translates. Layouts use logical CSS properties so Arabic mirrors correctly.
