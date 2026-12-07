import React, { useEffect } from "react";
import { View, ActivityIndicator, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { ScoreBoardTheme } from "@/constants/theme";

/**
 * Fallback route for `scoreboard://auth/callback` deep links.
 * `AuthProvider` handles PKCE code exchange via Linking / WebBrowser;
 * this screen prevents unmatched-route flashes and routes back to tabs.
 */
export default function AuthCallbackScreen() {
  const router = useRouter();

  useEffect(() => {
    const timer = setTimeout(() => {
      router.replace("/(tabs)");
    }, 300);
    return () => clearTimeout(timer);
  }, [router]);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={ScoreBoardTheme.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: ScoreBoardTheme.background,
    justifyContent: "center",
    alignItems: "center",
  },
});
