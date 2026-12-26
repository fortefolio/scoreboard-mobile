import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, usePathname, useSegments } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/components/AuthProvider";
import { useTranslation } from "@/lib/i18n";
import { ScoreBoardTheme } from "@/constants/theme";

export function BottomTabBar() {
  const { t, locale } = useTranslation();
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const segments = useSegments();
  const insets = useSafeAreaInsets();

  const segs = segments as string[];
  const isTournaments =
    pathname === "/tournaments" || segs.includes("tournaments");
  const isFollowing =
    pathname === "/following" || segs.includes("following");
  const isMyEvents =
    pathname === "/my-matches" ||
    pathname === "/my-tournaments" ||
    pathname === "/umpiring" ||
    segs.includes("my-matches") ||
    segs.includes("my-tournaments") ||
    segs.includes("umpiring");
  const isNotifications =
    pathname === "/notifications" || segs.includes("notifications");
  const isProfile =
    pathname === "/profile" || segs.includes("profile");
  const isMatches =
    pathname === "/" ||
    pathname === "/index" ||
    (segs.includes("(tabs)") &&
      !isTournaments &&
      !isFollowing &&
      !isMyEvents &&
      !isNotifications &&
      !isProfile);

  if (!user && isMatches) {
    return null;
  }

  const items = [
    {
      key: "matches",
      label: t("nav.matches") || "Matches",
      route: "/(tabs)",
      activeIcon: "tennisball" as const,
      inactiveIcon: "tennisball-outline" as const,
      active: isMatches,
    },
    {
      key: "tournaments",
      label: t("nav.tournaments") || "Tournaments",
      route: "/(tabs)/tournaments",
      activeIcon: "trophy" as const,
      inactiveIcon: "trophy-outline" as const,
      active: isTournaments,
    },
    {
      key: "following",
      label: t("common.following") || "Following",
      route: "/(tabs)/following",
      activeIcon: "star" as const,
      inactiveIcon: "star-outline" as const,
      active: isFollowing,
    },
    {
      key: "my-events",
      label: locale === "pt" ? "Os Meus Eventos" : "My Events",
      route: "/(tabs)/my-matches",
      activeIcon: "calendar" as const,
      inactiveIcon: "calendar-outline" as const,
      active: isMyEvents,
    },
    {
      key: "profile",
      label: t("nav.settings") || "Settings",
      route: "/(tabs)/profile",
      activeIcon: "person" as const,
      inactiveIcon: "person-outline" as const,
      active: isProfile,
    },
  ];

  const bottomPad = Math.max(insets.bottom, Platform.OS === "ios" ? 20 : 6);

  return (
    <View style={[styles.container, { paddingBottom: bottomPad }]}>
      {items.map((item) => (
        <TouchableOpacity
          key={item.key}
          style={styles.tabItem}
          onPress={() => router.push(item.route as any)}
          activeOpacity={0.75}
          accessibilityLabel={item.label}
        >
          <View style={styles.iconWrap}>
            <Ionicons
              name={item.active ? item.activeIcon : item.inactiveIcon}
              size={20}
              color={item.active ? ScoreBoardTheme.onSurface : ScoreBoardTheme.textMuted}
            />
          </View>
          <Text
            style={[
              styles.label,
              { color: item.active ? ScoreBoardTheme.onSurface : ScoreBoardTheme.textMuted },
            ]}
            numberOfLines={1}
          >
            {item.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    backgroundColor: ScoreBoardTheme.background,
    borderTopWidth: 1,
    borderTopColor: ScoreBoardTheme.borderSubtle,
    paddingTop: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  iconWrap: {
    position: "relative",
    width: 28,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontSize: 10,
    fontWeight: "500",
  },
});
