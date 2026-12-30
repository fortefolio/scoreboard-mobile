# ScoreBoard Mobile — Agent Directives

See [GEMINI.md](./GEMINI.md) for full architecture, schema, and build directives.

## Cross-Platform Parity (Mobile ↔ Web)
- **Every feature, bug fix, or UI/behavior change in `scoreboard-mobile` MUST be checked against `../scoreboard-web`** (and vice versa), even when the user only mentions one platform.
- Before finishing any task:
  1. Inspect the corresponding screen/component/helper in `../scoreboard-web` and apply the matching fix (or document intentional platform differences in `../docs/WEB_MOBILE_DEVIANCE_MAP.md`).
  2. Run relevant tests in **both** `scoreboard-mobile` and `scoreboard-web`.

## Pre-Commit Test Verification
- **Before committing or building a release, make sure all tests and type/hook checks are passing** so we don't waste GHA resources or ship crashes:
  - `npm run test:run` (includes `tests/ui/scoreboard-screen.ui.test.tsx` verifying `loading → live scoreboard` transitions across Football, Basketball, Volleyball, and Tennis)
  - `npx tsc --noEmit`
  - `npx eslint src/app/match/\[id\]/scoreboard.tsx --rule 'react-hooks/rules-of-hooks: error'` (and any edited React screen/component) whenever hooks are added or moved.
- **If tests fail, do NOT fix them automatically.** Report the failing tests and root cause to the user and wait for their decision on what to do.

## Local Builds & Signing (No EAS)
- **Never use or suggest EAS (`eas build`, `eas submit`, `eas credentials`, `EAS Update`)** — this project builds and signs **locally** (`npm run build:android`, `npm run build:ios`, Xcode Archive).
- Android release signing uses the user's **local upload keystore** (`~/.android/keystores/upload.keystore`, with `MYAPP_UPLOAD_*` credentials in `~/.gradle/gradle.properties` — never `debug.keystore`). Preserve `signingConfigs.release` across `expo prebuild` via `plugins/withAndroidSigning.js` and `DEVELOPMENT_TEAM` via `plugins/withIosSigning.js`.
