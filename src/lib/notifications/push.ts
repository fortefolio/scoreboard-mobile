import { supabase } from "@/lib/supabase/client";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import { Platform } from "react-native";

export const MATCH_NOTIFICATION_CATEGORY = "match_updates";
export const MUTE_MATCH_ACTION = "mute_match";

let lastRegisteredPushToken: string | null = null;

// Configure how notifications should be handled when app is open in foreground
try {
  Notifications.setNotificationHandler?.({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
} catch (_) {}

/**
 * Registers interactive notification action categories (e.g. "Mute match").
 */
export async function registerNotificationCategoriesAsync(muteLabel = "Mute match"): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    await Notifications.setNotificationCategoryAsync?.(MATCH_NOTIFICATION_CATEGORY, [
      {
        identifier: MUTE_MATCH_ACTION,
        buttonTitle: muteLabel,
        options: {
          opensAppToForeground: false,
          isDestructive: true,
        },
      },
    ]);
  } catch (e) {
    console.warn("Could not register notification categories:", e);
  }
}

/**
 * Registers device for push notifications and stores FCM token in Supabase
 */
export async function registerForPushNotificationsAsync(userId?: string): Promise<string | null> {
  await registerNotificationCategoriesAsync();
  if (!Device.isDevice) {
    return null;
  }

  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== "granted") {
      return null;
    }

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "default",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#0c1324",
      });
    }

    const tokenData = await Notifications.getDevicePushTokenAsync();
    const token = typeof tokenData?.data === "string" ? tokenData.data : String(tokenData);

    if (userId && token) {
      lastRegisteredPushToken = token;
      await registerPushToken(userId, token);
    }

    return token;
  } catch (e) {
    console.warn("Could not register push token:", e);
    return null;
  }
}

/**
 * Removes the current device's push token from Supabase before sign-out so a
 * subsequent user on a shared device never receives the previous user's pushes.
 * Timed out after 2s so offline sign-out never hangs.
 */
export async function unregisterPushTokenAsync(userId: string): Promise<void> {
  if (!userId || Platform.OS === "web") return;

  try {
    let token = lastRegisteredPushToken;
    if (!token && Device.isDevice) {
      const tokenData = await Notifications.getDevicePushTokenAsync?.();
      if (tokenData) {
        token = typeof tokenData.data === "string" ? tokenData.data : String(tokenData);
      }
    }
    if (!token) return;

    const deletePromise = supabase
      .from("user_tokens")
      .delete()
      .eq("user_id", userId)
      .eq("fcm_token", token);

    const timeoutPromise = new Promise<void>((resolve) => setTimeout(resolve, 2000));
    await Promise.race([deletePromise, timeoutPromise]);
  } catch (e) {
    console.warn("Could not unregister push token:", e);
  } finally {
    lastRegisteredPushToken = null;
  }
}

/**
 * Registers push notification token with Supabase backend
 */
export async function registerPushToken(userId: string, token: string): Promise<boolean> {
  if (!userId || !token) return false;

  try {
    const { error } = await supabase
      .from("user_tokens")
      .upsert(
        {
          user_id: userId,
          fcm_token: token,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id, fcm_token" }
      );

    if (error) {
      console.warn("Failed to register push token:", error.message);
      return false;
    }
    return true;
  } catch (e) {
    console.warn("Error in registerPushToken:", e);
    return false;
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_DEEP_LINK_PATHS = [
  /^\/match\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\/scoreboard)?$/i,
  /^\/tournament\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\/(teams|signup))?$/i,
  /^\/(my-matches|my-tournaments|umpiring|notifications|settings)$/,
];

/**
 * Parses deep links from push notification payloads against an explicit route allowlist.
 */
export function parseNotificationDeepLink(data: any): string | null {
  if (!data || typeof data !== "object") return null;

  if (typeof data.match_id === "string" && UUID_RE.test(data.match_id)) {
    return `/match/${data.match_id}`;
  }

  if (typeof data.tournament_id === "string" && UUID_RE.test(data.tournament_id)) {
    return `/tournament/${data.tournament_id}`;
  }

  if (typeof data.url === "string" && data.url.startsWith("scoreboard://")) {
    const rawPath = `/${data.url.slice("scoreboard://".length)}`.replace(/\/+/g, "/");
    const path = rawPath === "/umpire-matches" ? "/umpiring" : rawPath;
    if (ALLOWED_DEEP_LINK_PATHS.some((re) => re.test(path))) {
      return path;
    }
  }

  return null;
}

/**
 * Dismisses older presented notifications for the same match so Android/iOS
 * keep one up-to-date card per match instead of stacking duplicates.
 */
export async function dedupeMatchNotifications(
  incoming: Notifications.Notification
): Promise<number> {
  if (Platform.OS === "web") return 0;
  try {
    const incomingId = incoming.request.identifier;
    const data = (incoming.request.content.data ?? {}) as Record<string, any>;
    const key =
      (typeof data.collapse_key === "string" && data.collapse_key.trim()) ||
      (typeof data.match_id === "string" && data.match_id.trim()
        ? `match_${data.match_id.trim()}`
        : typeof data.matchId === "string" && data.matchId.trim()
        ? `match_${data.matchId.trim()}`
        : null);
    if (!key) return 0;

    const presented = await Notifications.getPresentedNotificationsAsync?.();
    if (!Array.isArray(presented)) return 0;

    let dismissed = 0;
    for (const item of presented) {
      if (item.request.identifier === incomingId) continue;
      const itemData = (item.request.content.data ?? {}) as Record<string, any>;
      const itemKey =
        (typeof itemData.collapse_key === "string" && itemData.collapse_key.trim()) ||
        (typeof itemData.match_id === "string" && itemData.match_id.trim()
          ? `match_${itemData.match_id.trim()}`
          : typeof itemData.matchId === "string" && itemData.matchId.trim()
          ? `match_${itemData.matchId.trim()}`
          : null);
      if (itemKey === key) {
        await Notifications.dismissNotificationAsync?.(item.request.identifier).catch(() => {});
        dismissed += 1;
      }
    }
    return dismissed;
  } catch {
    return 0;
  }
}

/**
 * Mutes future notifications for a match when the user taps the "Mute match" action.
 */
export async function muteMatchFromNotification(
  matchId: string,
  notificationIdentifier?: string
): Promise<boolean> {
  if (!UUID_RE.test(matchId)) return false;

  try {
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData?.user?.id;
    if (!userId) return false;

    const { error } = await supabase
      .from("follows")
      .upsert(
        {
          user_id: userId,
          entity_id: matchId,
          entity_type: "match",
          notifications_muted: true,
        },
        { onConflict: "user_id,entity_id,entity_type" }
      );

    if (error) {
      console.warn("Failed to mute match from notification:", error.message);
      return false;
    }

    if (notificationIdentifier) {
      await Notifications.dismissNotificationAsync?.(notificationIdentifier).catch(() => {});
    }
    return true;
  } catch (e) {
    console.warn("Error in muteMatchFromNotification:", e);
    return false;
  }
}
