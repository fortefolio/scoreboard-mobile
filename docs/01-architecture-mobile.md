# Mobile Application Architecture (`scoreboard-mobile`)

The mobile client is built using **React Native** and **Expo Router** with TypeScript, NativeWind (Tailwind CSS for React Native), and `@supabase/supabase-js`.

---

## 1. Expo Router Navigation Structure

Navigation is managed declaratively via file-based routing under `src/app/`:

| Path | Screen Type | Description |
| :--- | :--- | :--- |
| **`src/app/_layout.tsx`** | Root Layout | Global providers (Auth, React Query, Supabase session, Theme, Notifications). |
| **`src/app/(tabs)/`** | Bottom Tab Navigator | Main bottom navigation bar. |
| ├── `index.tsx` | Tab 1: Live Feed | Infinite-scroll list of live and recently completed matches. |
| ├── `tournaments.tsx`| Tab 2: Tournaments | Active tournament list and bracket exploration. |
| ├── `following.tsx` | Tab 3: Following | User-followed matches and tournaments (`useFollow`). |
| ├── `notifications.tsx` | Tab 4: Notifications | Realtime notifications and inline umpire invitation actions. |
| └── `profile.tsx` | Tab 5: Profile | User profile, preferences, voucher redemption, GDPR export/deletion. |
| **`src/app/match/[id].tsx`** | Stack Screen | Match detail overview, spectator scores, and referee access button. |
| **`src/app/match/[id]/scoreboard.tsx`**| Stack Screen | Landscape-locked interactive referee scorekeeper interface. |
| **`src/app/tournament/[id]/index.tsx`**| Stack Screen | Tournament bracket, standings, group matches, and participant roster. |
| **`src/app/settings.tsx`** | Redirect | Redirects to `/(tabs)/profile`. |

---

## 2. Packaging, Compiling & Build Pipeline

The application supports both local compilation and cloud builds (EAS):

- **Package & Bundle Identifiers**:
  - Android Package: `com.fortefolio.scoreboard`
  - iOS Bundle Identifier: `com.fortefolio.scoreboard`
  - App Scheme: `scoreboard://`
- **Android Compilation (Gradle)**:
  - Local compilation via `./android/gradlew assembleDebug` (generates `android/app/build/outputs/apk/debug/app-debug.apk`).
  - Production Google Play Store App Bundle via `./android/gradlew bundleRelease` or EAS.
- **iOS Compilation (Xcode & CocoaPods)**:
  - CocoaPods dependencies managed in `ios/Podfile` producing `ios/ScoreBoard.xcworkspace`.
  - Can be built directly in Xcode or via `npx expo run:ios`.
- **EAS Build (Expo Application Services)**:
  - Configured in `eas.json` with profiles:
    - `preview`: Internal distribution (standalone Android APK + iOS Simulator build).
    - `production`: Store release (Google Play `.aab` + App Store `.ipa`).
- **OTA Updates (Expo Updates)**:
  - Deploys urgent JavaScript bug fixes directly to user devices without requiring App Store or Google Play re-reviews.
