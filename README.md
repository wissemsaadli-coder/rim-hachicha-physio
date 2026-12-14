# Rim Hachicha · Physiotherapy platform

Website and practice management platform for the physiotherapy practice of Rim Hachicha.
Built with the MERN stack (MongoDB, Express, React, Node.js) and TypeScript, in French, Arabic (right-to-left) and English.

## What it does

| Area | Who | Status |
| --- | --- | --- |
| Public website: services, rehab pages per injury (ACL…), images and videos | Everyone | Home page done, content pages in step 4 |
| Patient space: treatment plan and next step, sessions, bills, booking requests | Patients (`client`) | Step 2 and 3 |
| Management: patients, calendar, recurring working hours, billing, website content | Admin and staff | Accounts done, rest in steps 2 to 4 |

### Roles and permissions

- **admin** (Rim): can do everything, and is the only one who manages staff accounts.
- **staff**: get a set of permissions chosen by the admin (see `server/src/config/permissions.ts`), e.g. create patients, manage the calendar, view bills.
- **client** (patient): only ever sees their own data.

Staff create patient accounts. The patient receives a temporary password and must choose their own at first sign-in. Patients sign in with their phone number or email.

## Project layout

```
server/   Express + Mongoose REST API (TypeScript)
client/   React + Vite + Tailwind single-page app (TypeScript)
```

## Getting started

Requirements: Node.js 20+ and a MongoDB database (MongoDB Atlas or local).

```bash
npm install                       # installs both workspaces
cp server/.env.example server/.env   # then set MONGODB_URI and the two JWT secrets
npm run seed:admin                # creates the first admin from SEED_ADMIN_* variables
npm run dev                       # API on :4000, web app on http://localhost:5173
```

Mongoose creates the collections and indexes automatically on first use.
The admin is asked to change the seeded password at first sign-in.

### Useful scripts

| Command | What it does |
| --- | --- |
| `npm test` | API integration tests (in-memory MongoDB) and web app tests |
| `npm run lint` / `npm run typecheck` | Static checks |
| `npm run build` | Production build of both apps |

## Security

- Passwords hashed with bcrypt (12 rounds); policy of 10+ characters with a letter and a digit.
- Short-lived access token (15 min) and rotating refresh token, both in `httpOnly`, `SameSite=Strict` cookies (`Secure` in production). A reused refresh token revokes the whole session family.
- Every request reloads the user, so disabling an account, changing permissions or changing a password takes effect immediately.
- Account lockout after 5 failed sign-ins (15 min) and rate limiting on auth endpoints; identical errors for unknown accounts and wrong passwords.
- CSRF protection: SameSite cookies plus a required `X-Requested-With` header on every state-changing request, with a strict CORS allow-list.
- Strict input validation with zod (unknown fields rejected), so query values are always plain strings and numbers (no NoSQL operator injection), escaped search regexes, 100 kB body limit.
- Helmet security headers, no stack traces in responses, sensitive fields redacted from logs, and an audit log of security events (sign-ins, lockouts, account changes, password resets).

## Internationalisation

All UI text lives in `client/src/i18n/locales/{fr,ar,en}.json` (a test checks the three files have the same keys).
The API returns stable error codes (e.g. `INVALID_CREDENTIALS`) that the web app translates. Layouts use logical CSS properties so Arabic mirrors correctly.
