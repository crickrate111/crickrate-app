# CrickRate app

Android-first Expo (React Native) app for CrickRate: free ball-by-ball scoring, plus live pro matches, news and rankings.

- **Stack:** Expo SDK 58, Expo Router (native tabs), TypeScript, TanStack Query.
- **Backend:** the CrickRate website (Next.js, `C:\Users\aryas\Desktop\crickrate`). API keys stay on the server.
- **Brand:** colors and fonts mirror the website's `app/globals.css` (see `src/theme/index.ts`).

## Run on your phone

**Expo Go** runs everything except sign-in (Firebase and Google Sign-In are native modules Expo Go lacks).
For sign-in, use the dev build: `npx eas-cli build --profile development --platform android`, install the APK, then `npx expo start`.

### Expo Go

Requires Node 22+ (`.nvmrc`). With fnm: `fnm use` in this folder.

```bash
npm install
npx expo start
```

Scan the QR code with the Expo Go app (Android). Phone and PC must be on the same Wi-Fi; if they can't
reach each other, use `npx expo start --tunnel`.

## Pointing at a local backend

The app uses `https://www.crickrate.com` by default. To use the website running on your PC, create
`.env.local` with your PC's LAN IP (not `localhost`) and restart Expo:

```
EXPO_PUBLIC_API_URL=http://192.168.1.20:3000
```

## Scoring

Matches are scored offline and stored in SQLite on the phone (`src/features/scoring/db.ts`).
The score is always derived by replaying events through `@crickrate/scoring-engine`
(`packages/scoring-engine`, vendored from the website repo; never edit it here, run
`npm run sync:engine` after changing it there).

## Checks

```bash
npm run typecheck
npm run lint
npm test            # scoring engine tests
npx expo-doctor
```

## Layout

```
src/app/            routes (Expo Router); (tabs)/ = Home, Matches, Score, Profile
src/components/     shared UI (brand header, text, buttons, cards)
src/features/       feature modules (pro-matches: API, hook, card)
src/lib/            API client, query client
src/theme/          CrickRate design tokens
```
