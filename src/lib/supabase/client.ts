import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";
import { createFetchWithTimeout } from "./fetchWithTimeout";

const isDev = typeof __DEV__ !== "undefined" ? __DEV__ : false;
const isLocalE2E = isDev && (process.env.EXPO_PUBLIC_E2E_LOCAL === "true" || (Platform.OS === "ios" && !Device.isDevice));
const SECURE_STORE_CHUNK_SIZE = 1800;
const secureStoreOptions: SecureStore.SecureStoreOptions | undefined =
  Platform.OS === "ios" && SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY !== undefined
    ? { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }
    : undefined;

async function readChunkedSecureStore(key: string): Promise<string | null> {
  const chunkCountRaw = await SecureStore.getItemAsync(`${key}_chunks`);
  if (chunkCountRaw) {
    const count = parseInt(chunkCountRaw, 10);
    if (!Number.isFinite(count) || count <= 0) return null;
    const parts: string[] = [];
    for (let i = 0; i < count; i++) {
      const part = await SecureStore.getItemAsync(`${key}_chunk_${i}`);
      if (part === null) return null;
      parts.push(part);
    }
    return parts.join("");
  }
  return SecureStore.getItemAsync(key);
}

async function deleteChunkedSecureStore(key: string): Promise<void> {
  const chunkCountRaw = await SecureStore.getItemAsync(`${key}_chunks`);
  if (chunkCountRaw) {
    const count = parseInt(chunkCountRaw, 10);
    if (Number.isFinite(count) && count > 0) {
      for (let i = 0; i < count; i++) {
        await SecureStore.deleteItemAsync(`${key}_chunk_${i}`);
      }
    }
    await SecureStore.deleteItemAsync(`${key}_chunks`);
  }
  await SecureStore.deleteItemAsync(key);
}

async function writeChunkedSecureStore(key: string, value: string): Promise<void> {
  await deleteChunkedSecureStore(key);
  if (value.length <= SECURE_STORE_CHUNK_SIZE) {
    await SecureStore.setItemAsync(key, value, secureStoreOptions);
    return;
  }
  const chunks: string[] = [];
  for (let i = 0; i < value.length; i += SECURE_STORE_CHUNK_SIZE) {
    chunks.push(value.slice(i, i + SECURE_STORE_CHUNK_SIZE));
  }
  for (let i = 0; i < chunks.length; i++) {
    await SecureStore.setItemAsync(`${key}_chunk_${i}`, chunks[i], secureStoreOptions);
  }
  await SecureStore.setItemAsync(`${key}_chunks`, String(chunks.length), secureStoreOptions);
}

// Storage adapter that persists Supabase auth session using SecureStore on iOS/Android and localStorage on Web
// (Local E2E Simulator builds built without code signing cannot access iOS Keychain, so they use AsyncStorage.)
const ExpoSecureStoreAdapter = {
  getItem: async (key: string): Promise<string | null> => {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined" && window.localStorage) {
        return window.localStorage.getItem(key);
      }
      return null;
    }
    if (isLocalE2E) {
      return AsyncStorage.getItem(key);
    }
    try {
      return await readChunkedSecureStore(key);
    } catch (e) {
      console.warn("SecureStore.getItem error:", e);
      return null;
    }
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(key, value);
      }
      return;
    }
    if (isLocalE2E) {
      await AsyncStorage.setItem(key, value);
      return;
    }
    try {
      await writeChunkedSecureStore(key, value);
    } catch (e) {
      console.warn("SecureStore.setItem error:", e);
    }
  },
  removeItem: async (key: string): Promise<void> => {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.removeItem(key);
      }
      return;
    }
    if (isLocalE2E) {
      await AsyncStorage.removeItem(key);
      return;
    }
    try {
      await deleteChunkedSecureStore(key);
    } catch (e) {
      console.warn("SecureStore.deleteItem error:", e);
    }
  },
};

// Storage adapter that persists Supabase auth session using SecureStore on iOS/Android and localStorage on Web

function getSupabaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;

  if (__DEV__) {
    const devUrl = envUrl || "http://localhost:54321";

    // Android Emulator (virtual): 10.0.2.2 points to host loopback
    if (Platform.OS === "android" && !Device.isDevice && (devUrl.includes("localhost") || devUrl.includes("127.0.0.1"))) {
      return devUrl.replace("localhost", "10.0.2.2").replace("127.0.0.1", "10.0.2.2");
    }

    // Extract bundler host IP (e.g. "192.168.1.116" when running via Expo on physical device)
    const hostUri = Constants.expoConfig?.hostUri || (Constants as any).manifest2?.extra?.expoClient?.hostUri;
    const debuggerHost = hostUri?.split(":")?.[0];

    // Physical device (iOS / Android): replace localhost with host computer's IP
    if (Device.isDevice && debuggerHost && (devUrl.includes("localhost") || devUrl.includes("127.0.0.1"))) {
      return devUrl.replace("localhost", debuggerHost).replace("127.0.0.1", debuggerHost);
    }

    return devUrl;
  }

  const isLoopbackHttp = Boolean(
    envUrl && /^http:\/\/(10\.0\.2\.2|127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(envUrl)
  );

  if (!envUrl || (!envUrl.startsWith("https://") && !(isLocalE2E && isLoopbackHttp))) {
    throw new Error("EXPO_PUBLIC_SUPABASE_URL must be configured with https:// in production builds.");
  }

  return envUrl;
}

const supabaseUrl = getSupabaseUrl();
const supabaseAnonKey =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  (__DEV__ ? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH" : "");

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: {
    fetch: createFetchWithTimeout(),
  },
  auth: {
    storage: ExpoSecureStoreAdapter,
    flowType: "pkce",
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
