# Apple App Store Review — Guideline 2.1 Response Guide

**Submission:** `ScoreBoard by skorbrd` — iOS App `1.0.0 (1)`  
**Submission ID:** `23bfab5a-43a6-4982-8583-889766c4220e`  
**Status:** Rejected — `2.1.0 Performance: App Completeness` (*Guideline 2.1 - Information Needed - New App Submission*)

---

## 1. What This Rejection Means

This is Apple’s standard **Information Needed** hold for a first-time app submission. Apple has **not** reported a crash or specific policy violation yet—they paused the review of `1.0.0 (1)` until you provide:

1. A **screen recording captured on a physical iPhone** running the latest iOS.
2. Answers to **7 specific questions** in **both** the **Reply to App Review** form and the **App Review Information → Notes** field in App Store Connect.
3. Up-to-date **demo account credentials** in App Store Connect.

---

## 2. Codebase Verification Summary (`scoreboard-mobile`)

### Auth & Account Deletion — Verified & Ready
- **Sign-In / Registration:** Email/password and **Sign in with Apple** (`usesAppleSignIn: true` in `scoreboard-mobile/app.json`, `expo-apple-authentication`).
- **Permanent Account Deletion:** Implemented in `scoreboard-mobile/src/app/(tabs)/profile.tsx` (`Danger Zone → Permanently Delete Account`). It handles iOS Apple authorization code revocation when applicable and calls the `delete-account` Edge Function (`scoreboard-backend/supabase/functions/delete-account`).

### In-App Purchases (ScoreBoard PRO) — Verified, with 1 Watch-Out
- **Implementation:** RevenueCat (`react-native-purchases`) in `scoreboard-mobile/src/lib/iap/revenuecat.ts` and `scoreboard-mobile/src/app/(tabs)/profile.tsx`, offering **Monthly** and **Annual** auto-renewable packages, **Restore Purchases**, subscription disclosures, and Terms/Privacy links (`https://skorbrd.com/terms`), backed by `scoreboard-backend/supabase/functions/revenuecat-webhook`.
- **Action Required (Guideline 3.1.1):** Ensure both IAP products are configured and submitted/approved alongside this app version in App Store Connect.
- **Watch-Out (Guideline 3.1.1):** Right below the IAP section in `scoreboard-mobile/src/app/(tabs)/profile.tsx`, there is a **Promo / Club Voucher** input (`redeemPromoVoucher`) visible on iOS. Apple sometimes flags custom promo-code boxes on iOS that unlock paid features outside Apple’s Offer Codes. Keep this in mind if they follow up about it.

### User-Generated Content (UGC) — Partial (Gap Confirmed)
- **Reporting is implemented:** `scoreboard-mobile/src/components/ReportModal.tsx` is wired into `scoreboard-mobile/src/app/match/[id].tsx` and `scoreboard-mobile/src/app/tournament/[id]/index.tsx`, invoking `scoreboard-backend/supabase/functions/report-content`.
- **User Blocking is NOT implemented:** There is currently no "Block User / Hide Organizer" mechanism in `scoreboard-mobile/src`. If the reviewer treats public match/tournament titles as UGC under Guideline 1.2, they may follow up requesting a blocking mechanism.

---

## 3. Physical Device Screen Recording Shot List (60–90 Seconds)

> **Important:** Apple requires a recording from a **physical iPhone** running the latest iOS (a simulator recording does not satisfy this requirement).

Use Control Center → **Screen Recording** on your iPhone with the TestFlight/submitted build installed, and record one continuous take:

1. **Launch:** Tap the **ScoreBoard** app icon on the Home Screen.
2. **Core Flow:** Browse public matches/tournaments, open a match, and demonstrate live scoring.
3. **Sign In:** Open Auth/Profile and sign in (use a disposable test account so you can delete it at the end).
4. **Report UGC:** Open a public match or tournament, open the **Report** modal, and submit a report.
5. **In-App Purchase:** Go to **Profile → Subscription Tier**, show the **ScoreBoard PRO** Monthly/Annual options and **Restore Purchases**.
6. **Delete Account:** Go to **Profile → Danger Zone → Permanently Delete Account** and complete the account deletion flow.

---

## 4. Ready-to-Paste Reply & App Review Notes

Paste the text below into **both** **Reply to App Review** and **App Review Information → Notes** in App Store Connect (replace the `[bracketed]` placeholders before submitting):

```text
Hello App Review Team,

Thank you for reviewing ScoreBoard by skorbrd. Below is the requested information (also added to the App Review Information Notes field), and a screen recording captured on a physical iPhone running the latest iOS is attached.

1. Screen Recording
Attached to this reply. The recording starts from launching the app and demonstrates:
- Browsing live/upcoming matches and tournaments, and live scoring
- Account sign-in, registration, and permanent account deletion (Profile > Danger Zone > Permanently Delete Account)
- Reporting user-generated content (via the Report button on match/tournament pages)
- Viewing and purchasing/restoring ScoreBoard PRO via In-App Purchase (Profile > Subscription Tier)

2. App Purpose & Target Audience
ScoreBoard is a real-time sports scoring and tournament management app for amateur/club players, referees/umpires, coaches, and tournament organizers (supporting Tennis, Padel, Volleyball, Beach Volleyball, Basketball, and Football). It solves the problem of tracking live scores, brackets, and match schedules without spreadsheets or paper, allowing organizers to run tournaments and share live scoreboards with spectators in real time.

3. Setup & Access Instructions (Demo Credentials)
The app can be browsed immediately without an account for public matches and tournaments. To test authenticated features (creating matches/tournaments, live refereeing, reporting content, and account settings):
- Demo Email: [your-demo-email@example.com]
- Demo Password: [your-demo-password]
(Sign in with Apple and email/password registration are also supported. Please use a test account if testing Permanent Account Deletion.)

4. External Services, Tools, and Platforms
- Supabase (PostgreSQL database, authentication, real-time WebSocket score updates, and Edge Functions)
- RevenueCat (In-App Purchase subscription management for ScoreBoard PRO)
- Apple Push Notification service (APNs) & Firebase Cloud Messaging (FCM) for match/tournament notifications
- Sign in with Apple

5. Regional Differences
The app functions identically across all supported regions. No features or content are geo-restricted (localized in English and Portuguese).

6. Regulated Industry / Third-Party Material
Not applicable. ScoreBoard does not operate in a regulated industry and does not stream or redistribute protected third-party broadcasts or copyrighted league data; all match and tournament data is created by users.

7. In-App Purchases
Users can subscribe to "ScoreBoard PRO" (Monthly or Annual auto-renewable subscription) to unlock [list your exact PRO perks, e.g., unlimited tournaments/matches, advanced tournament management, etc.]. Subscriptions can also be restored from Profile > Subscription Tier.
```
