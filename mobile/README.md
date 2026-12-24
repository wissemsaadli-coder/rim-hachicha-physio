# Physiotherapy mobile app

One app for Android and iPhone, for patients and for the clinic's team, in French, Arabic (right-to-left) and English. Built with Expo (React Native) and the same API as the website: nothing about a clinic is in the app itself.

## Finding the clinic

Every clinic has its own server, so on first start the app asks for the address of the clinic's website, shows the clinic's name to confirm, and remembers it. It then takes the clinic's name, logo and colour.

- A link such as `physiotherapy://connect?url=www.mon-cabinet.tn` fills in the address. The person still confirms the name.
- Built with `EXPO_PUBLIC_CLINIC_URL=https://www.mon-cabinet.tn`, the app belongs to that one clinic and never asks.
- Only `https` addresses are accepted, except for servers on the same local network (to try the app out).
- The clinic's site must serve the API under `/api` on the same address, as the website already needs.

## What it does

| Patients | Team (each screen follows the person's permissions) |
| --- | --- |
| Create an account or sign in | Today: requests to answer and the day's patients |
| Next appointment, progress and next step | Agenda by day; book a patient; accept, decline, cancel; attended or missed |
| Request a slot, cancel an appointment | Record or edit a session, change the next step |
| Treatment plan, sessions, home exercises | Patients: search, call, open the file, create an account and share the access |
| Bills and what is left to pay | Bills; record a payment |

Working hours, statistics, new bills, new treatment plans, website pages and message settings stay on the website; the account screen links to it.

Notifications arrive live while the app is open. Notifications while it is closed are **not** included yet: they need an Expo account, and a Google Firebase project for Android.

## Trying it on a phone

**Android, without any tool:** open the latest run of the *Mobile app* workflow on GitHub, download `physiotherapy-android-test` and install the APK. It is a test build: it installs next to the store app and may connect over plain `http` to a server on the same Wi-Fi.

**Android or iPhone, from the code** (Node.js 22, and the Expo Go app matching the SDK version in `package.json`):

```bash
npm run dev            # in the project folder: starts the API on port 4000
cd mobile
npm install
npm start              # scan the QR code with the phone
```

Then enter the computer's address on the Wi-Fi as the clinic, e.g. `192.168.1.20:4000`. With the demo data, the sign-in screen offers the demo accounts.

## Checks

`npm run lint`, `npm run typecheck`, `npm test`. The *Mobile app* workflow also builds the Android app and starts it on an emulator: it connects to a stand-in clinic, signs in, restarts the app and switches to Arabic (`scripts/android-smoke.sh`).

## Publishing in the stores

Needs an Apple Developer account and a Google Play developer account, in the name of whoever publishes the app. With an Expo account, `npx eas-cli build --platform all` makes the store builds without a Mac. The app id is `tn.physiotherapy.app`: change it in `app.config.ts` before the first upload if needed, as it can never change afterwards. Both stores also ask for a privacy policy page.

## Good to know

- Translations, types, dates and amounts come from the website's code (`client/src/lib`, `client/src/i18n/locales`), so both always say the same thing. Texts only the app needs are in `src/i18n`.
- Phones fix the reading direction when an app starts, so switching to or from Arabic restarts it.
- The session is kept in the phone's secure storage (Keychain, Keystore), tied to the clinic it belongs to, and left out of backups.
- `npm run web` opens the app in a browser for development only.
