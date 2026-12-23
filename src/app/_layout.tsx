import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { Stack, usePathname, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as Notifications from 'expo-notifications';
import { useColorScheme, Platform, View, Text, TouchableOpacity, LogBox } from 'react-native';
import { useFonts } from 'expo-font';
import { Component, ErrorInfo, ReactNode, useEffect, useRef } from 'react';
import * as Sentry from '@sentry/react-native';

const sentryDsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    sendDefaultPii: false,
    tracesSampleRate: 0.1,
  });
}

import { AuthProvider } from '@/components/AuthProvider';
import { BottomTabBar } from '@/components/BottomTabBar';
import { LanguageProvider } from '@/lib/i18n';
import {
  dedupeMatchNotifications,
  MUTE_MATCH_ACTION,
  muteMatchFromNotification,
  parseNotificationDeepLink,
  registerNotificationCategoriesAsync,
} from '@/lib/notifications/push';
import { supabase } from '@/lib/supabase/client';
import { ScoreBoardTheme } from '@/constants/theme';

SplashScreen.preventAutoHideAsync();

if (Platform.OS !== 'web') {
  LogBox.ignoreLogs(['[expo-notifications] Error reading persisted']);
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

class RootErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[RootErrorBoundary]', error, info.componentStack);
    if (sentryDsn) {
      Sentry.captureException(error, { extra: { componentStack: info.componentStack } });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <View
          style={{
            flex: 1,
            backgroundColor: ScoreBoardTheme.background,
            justifyContent: 'center',
            alignItems: 'center',
            padding: 24,
          }}
        >
          <Text style={{ color: ScoreBoardTheme.onSurface, fontSize: 18, fontWeight: '700', marginBottom: 8 }}>
            Something went wrong
          </Text>
          <Text style={{ color: ScoreBoardTheme.textMuted, fontSize: 13, textAlign: 'center', marginBottom: 20 }}>
            An unexpected error occurred. Tap below to reload the screen.
          </Text>
          <TouchableOpacity
            onPress={() => this.setState({ hasError: false })}
            style={{
              backgroundColor: ScoreBoardTheme.onSurface,
              paddingHorizontal: 20,
              paddingVertical: 10,
              borderRadius: 10,
            }}
          >
            <Text style={{ color: ScoreBoardTheme.surfaceContainerLowest, fontWeight: '700' }}>
              Try Again
            </Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

function RootLayout() {
  const colorScheme = useColorScheme();
  const pathname = usePathname();
  const segments = useSegments();
  const router = useRouter();
  const handledNotificationIdRef = useRef<string | null>(null);

  const [fontsLoaded, fontError] = useFonts({
    Digital7: require('@/assets/fonts/digital-7.ttf'),
    Digital7Mono: require('@/assets/fonts/digital-7-mono.ttf'),
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    // Lock app to portrait on launch
    if (Platform.OS !== 'web') {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    registerNotificationCategoriesAsync().catch(() => {});

    const handleResponse = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const reqId = response.notification.request.identifier;
      const data = response.notification.request.content.data as Record<string, unknown> | undefined;

      if (response.actionIdentifier === MUTE_MATCH_ACTION) {
        const matchId = typeof data?.match_id === 'string' ? data.match_id : null;
        if (matchId) {
          handledNotificationIdRef.current = reqId;
          muteMatchFromNotification(matchId, reqId).catch(() => {});
        }
        return;
      }

      if (handledNotificationIdRef.current === reqId) return;

      const notificationId = typeof data?.notification_id === 'string' ? data.notification_id : null;
      const target = parseNotificationDeepLink(data);
      if (notificationId) {
        supabase
          .from('notifications')
          .update({ read_at: new Date().toISOString() })
          .eq('id', notificationId)
          .then(() => {}, () => {});
      }
      if (target) {
        handledNotificationIdRef.current = reqId;
        router.push(target as any);
      }
    };

    Notifications.getLastNotificationResponseAsync()
      .then(handleResponse)
      .catch(() => {});

    const responseSub = Notifications.addNotificationResponseReceivedListener(handleResponse);
    const receivedSub = Notifications.addNotificationReceivedListener((notification) => {
      void dedupeMatchNotifications(notification);
    });
    return () => {
      responseSub.remove();
      receivedSub.remove();
    };
  }, [router]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  const isScoreboardRoute =
    pathname?.includes('/scoreboard') || (segments as string[]).includes('scoreboard');

  return (
    <RootErrorBoundary>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <LanguageProvider>
          <AuthProvider>
            <View style={{ flex: 1, backgroundColor: ScoreBoardTheme.background }}>
              <View style={{ flex: 1 }}>
                <Stack screenOptions={{ headerShown: false }}>
                  <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                  <Stack.Screen
                    name="match/[id]/scoreboard"
                    options={{
                      headerShown: false,
                      orientation: "landscape",
                    }}
                  />
                </Stack>
              </View>
              {!isScoreboardRoute && <BottomTabBar />}
            </View>
          </AuthProvider>
        </LanguageProvider>
      </ThemeProvider>
    </RootErrorBoundary>
  );
}

export default Sentry.wrap(RootLayout);
