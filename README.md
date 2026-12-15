# Rim Hachicha · Physiotherapy platform

Website and practice management platform for the physiotherapy practice of Rim Hachicha.
Built with the MERN stack (MongoDB, Express, React, Node.js) and TypeScript, in French, Arabic (right-to-left) and English.

## What it does

| Area | Who | Status |
| --- | --- | --- |
| Public website: services, rehab pages per condition (ACL…), images and videos | Everyone | Done |
| Patient space: booking requests, appointments | Patients (`client`) | Done |
| Patient space: treatment plan, steps and next step, sessions, bills | Patients (`client`) | Done |
| Management: patients, agenda, recurring working hours, booking requests | Admin and staff | Done |
| Management: patient file (plans, sessions, appointments, bills), billing and payments | Admin and staff | Done |
| Management: website pages, images and videos | Admin (and staff given `content.write`) | Done |

### Roles and permissions

- **admin** (Rim): can do everything, and is the only one who manages staff accounts.
- **staff**: get a set of permissions chosen by the admin (see `server/src/config/permissions.ts`), e.g. create patients, manage the calendar, view bills.
- **client** (patient): only ever sees their own data.

Staff create patient accounts. The patient receives a temporary password and must choose their own at first sign-in. Patients sign in with their phone number or email.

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
- `npm run seed:content` adds starter pages (4 services, 5 conditions, in the three languages), published so the site is not empty on day one, for Rim to review and adapt. It never overwrites a page that already exists.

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

## Project layout

```
server/   Express + Mongoose REST API (TypeScript)
client/   React + Vite + Tailwind single-page app (TypeScript)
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
npm run seed:demo -- --reset     # wipes the database first (refused when NODE_ENV=production)
```

It creates Rim, a secretary and an assistant physiotherapist with different permissions, 18 patients (French, Arabic and English interfaces, one deactivated), working hours with a closure, a reduced slot and an extra evening slot, treatment plans for ACL, ankle sprain, low back pain, shoulder, knee replacement, neck pain, stroke, tennis elbow and wrist fracture, about five months of appointments and session notes, pending booking requests, a full slot, missed and cancelled appointments, bills (paid, partly paid, unpaid and one cancelled) with payments, notifications and the website pages. Dates follow today's date, so the agenda always has a past and a future. Every demo account uses the password `Demo-Pass-2026`, and the accounts to try are printed at the end. If an admin already exists (from `seed:admin`) it is kept with its own password.
The admin is asked to change the seeded password at first sign-in.

### Useful scripts

| Command | What it does |
| --- | --- |
| `npm test` | API integration tests (in-memory MongoDB) and web app tests |
| `npm run e2e` | End-to-end tests in a real browser (needs MongoDB on `localhost:27017`, see below) |
| `npm run lint` / `npm run typecheck` | Static checks |
| `npm run build` | Production build of both apps |

### End-to-end tests

`npm run e2e` starts the API on port 4100 with a throwaway `rim-physio-e2e` database (dropped at the start of every run) and the web app on port 5273, then drives Chromium through:

- the public site in French and Arabic, on desktop and mobile;
- the full clinic path: first admin sign-in with forced password change, patient account creation, booking request, approval, session notes, bill and payment, and what the patient then sees;
- that a patient cannot reach team pages or data;
- [axe](https://github.com/dequelabs/axe-core) accessibility checks (WCAG 2.1 AA) on every screen visited, in both writing directions.

Run `npx playwright install chromium` once in `e2e/` first. Set `E2E_MONGODB_URI` to use another database (its name must end in `-e2e`). The same tests run in CI against a MongoDB service.

## Security

- Passwords hashed with bcrypt (12 rounds); policy of 10+ characters with a letter and a digit.
- Short-lived access token (15 min) and rotating refresh token, both in `httpOnly`, `SameSite=Strict` cookies (`Secure` in production). A reused refresh token revokes the whole session family.
- Every request reloads the user, so disabling an account, changing permissions or changing a password takes effect immediately.
- Account lockout after 5 failed sign-ins (15 min) and rate limiting on auth endpoints; identical errors for unknown accounts and wrong passwords.
- CSRF protection: SameSite cookies plus a required `X-Requested-With` header on every state-changing request, with a strict CORS allow-list.
- Strict input validation with zod (unknown fields rejected), so query values are always plain strings and numbers (no NoSQL operator injection), escaped search regexes, 100 kB body limit.
- Helmet security headers, no stack traces in responses, sensitive fields redacted from logs, and an audit log of security events (sign-ins, lockouts, account changes, password resets).
- Uploads: type detected from the file's content (no SVG or HTML), size limits enforced while streaming, safe download names, and files served with `nosniff` and a `default-src 'none'` content security policy.
- CI fails if a runtime dependency has a known high or critical vulnerability (`npm audit`).
- When deploying the web app, serve it with a content security policy that allows `frame-src https://www.youtube-nocookie.com https://player.vimeo.com` for the video players.

## Internationalisation

All UI text lives in `client/src/i18n/locales/{fr,ar,en}.json` (a test checks the three files have the same keys).
The API returns stable error codes (e.g. `INVALID_CREDENTIALS`) that the web app translates. Layouts use logical CSS properties so Arabic mirrors correctly.
