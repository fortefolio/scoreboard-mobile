# Backend Integration & Mobile Services

This document details mobile authentication, Supabase client initialization, and device push notifications.

---

## 1. Supabase Mobile Client

Configured in `src/lib/supabase/client.ts` with a chunked `ExpoSecureStoreAdapter` (`expo-secure-store` on native, `localStorage` on web, `AsyncStorage` when `EXPO_PUBLIC_E2E_LOCAL=true`) and PKCE flow:

```typescript
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: ExpoSecureStoreAdapter,
    flowType: 'pkce',
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
```

---

## 2. Push Notifications (`expo-notifications`)

ScoreBoard sends real-time alerts for followed matches and tournament start times:
1. **Permission Request**: Triggered when the user taps "Follow Match" or during onboarding.
2. **Token Registration**: Native APNs / FCM device push token is retrieved via `Notifications.getDevicePushTokenAsync()` in `src/lib/notifications/push.ts` and upserted to `user_tokens`.
3. **Receipt Handling**: Background and foreground notification handlers display native banners and deep-link users directly into `match/[id]`.

---

## 3. Subscription & Entitlement Checks

Mobile users can enjoy Pro features (such as tournament management) unlocked through:
- Native App Store / Google Play IAP via RevenueCat (`ProUpgradeModal` + `revenuecat-webhook`).
- Web Stripe Checkout / Customer Portal.
- Club Beta Promo Vouchers redeemed in settings or `ProUpgradeModal`.
- Active tier is retrieved via `supabase.rpc('get_my_subscription')`.
