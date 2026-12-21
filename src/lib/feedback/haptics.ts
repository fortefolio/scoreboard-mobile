import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

const HAPTICS_PREF_KEY = "scoreboard_haptics_enabled";

let cachedHapticsEnabled = true;

// Hydrate cached preference from local storage once on module load.
void AsyncStorage.getItem(HAPTICS_PREF_KEY)
  .then((val) => {
    if (val === "false") cachedHapticsEnabled = false;
    else if (val === "true") cachedHapticsEnabled = true;
  })
  .catch(() => {});

export type HapticStyle = "light" | "medium" | "heavy" | "success" | "warning";

export function isHapticsEnabled(): boolean {
  return cachedHapticsEnabled;
}

export function setHapticsEnabledPref(enabled: boolean): void {
  cachedHapticsEnabled = enabled;
  void AsyncStorage.setItem(HAPTICS_PREF_KEY, enabled ? "true" : "false").catch(() => {});
}

export function triggerHaptic(style: HapticStyle = "light"): void {
  if (!cachedHapticsEnabled || Platform.OS === "web") return;
  try {
    if (style === "success") {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else if (style === "warning") {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    } else if (style === "heavy") {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    } else if (style === "medium") {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    } else {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  } catch {
    // Ignore on unsupported devices (e.g., iPad without Taptic Engine or simulator)
  }
}
