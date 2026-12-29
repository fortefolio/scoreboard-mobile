import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { Session, User } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import { supabase } from "@/lib/supabase/client";
import { clearOfflineQueue } from "@/lib/offline/offlineQueue";
import {
  registerForPushNotificationsAsync,
  unregisterPushTokenAsync,
} from "@/lib/notifications/push";
import { initRevenueCat, logOutRevenueCat } from "@/lib/iap/revenuecat";
import { useLanguage } from "@/lib/i18n";

WebBrowser.maybeCompleteAuthSession();

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string, displayName?: string) => Promise<{ error: Error | null }>;
  signInWithGoogle: () => Promise<{ error: Error | null; cancelled?: boolean }>;
  signInWithApple: () => Promise<{ error: Error | null; cancelled?: boolean }>;
  resetPasswordForEmail: (email: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<{ error: Error | null }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { locale } = useLanguage();
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const lastUserIdRef = useRef<string | null>(null);
  const processedCodesRef = useRef<Set<string>>(new Set());

  const isAllowedAuthCallbackUrl = (rawUrl: string): boolean => {
    try {
      const parsed = new URL(rawUrl);
      const normalizedPath = parsed.pathname.replace(/\/+$/, "");
      if (parsed.protocol === "scoreboard:") {
        const full = `${parsed.hostname}${normalizedPath}`;
        return full === "auth/callback" || full === "auth/reset-password" || full === "auth/confirm";
      }
      if (parsed.protocol === "https:" && (parsed.hostname === "skorbrd.com" || parsed.hostname === "www.skorbrd.com")) {
        return normalizedPath === "/auth/callback" || normalizedPath === "/auth/reset-password" || normalizedPath === "/auth/confirm";
      }
      return false;
    } catch {
      return false;
    }
  };

  const handleAuthUrl = async (url: string | null): Promise<{ error: Error | null }> => {
    if (!url || !isAllowedAuthCallbackUrl(url)) return { error: null };

    try {
      // Query parameters (PKCE): ?code=...
      const queryIndex = url.indexOf("?");
      if (queryIndex !== -1) {
        const query = url.substring(queryIndex + 1).split("#")[0];
        const params = new URLSearchParams(query);
        const code = params.get("code");

        if (code) {
          if (processedCodesRef.current.has(code)) {
            return { error: null };
          }
          processedCodesRef.current.add(code);
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          return { error: error as Error | null };
        }
      }

      // Hash fragment tokens: only accept recovery deep links when no active session exists
      const hashIndex = url.indexOf("#");
      if (hashIndex !== -1) {
        const { data: current } = await supabase.auth.getSession();
        if (current?.session) {
          console.warn("[AuthProvider] Ignored implicit auth deep link while session is already active.");
          return { error: null };
        }
        const hash = url.substring(hashIndex + 1);
        const params = new URLSearchParams(hash);
        const isRecovery = params.get("type") === "recovery" || url.includes("auth/reset-password");
        if (!isRecovery) {
          console.warn("[AuthProvider] Ignored non-recovery implicit auth fragment.");
          return { error: null };
        }
        const access_token = params.get("access_token");
        const refresh_token = params.get("refresh_token");

        if (access_token && refresh_token) {
          const { error } = await supabase.auth.setSession({
            access_token,
            refresh_token,
          });
          return { error: error as Error | null };
        }
      }
      return { error: null };
    } catch (err) {
      console.error("[AuthProvider] Failed to process auth deep link:", err);
      return { error: err as Error };
    }
  };

  useEffect(() => {
    // 1. Initial session load
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      lastUserIdRef.current = session?.user?.id ?? null;
      if (session?.user) {
        registerForPushNotificationsAsync(session.user.id).catch(() => {});
        initRevenueCat(session.user.id).catch(() => {});
      }
      setLoading(false);
    });

    // 2. Subscribe to auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUserId = session?.user?.id ?? null;
      const prevUserId = lastUserIdRef.current;
      if (nextUserId) {
        lastUserIdRef.current = nextUserId;
      }

      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user && (event === "SIGNED_IN" || event === "USER_UPDATED")) {
        if (prevUserId && nextUserId && prevUserId !== nextUserId) {
          clearOfflineQueue().catch(() => {});
        }
        registerForPushNotificationsAsync(session.user.id).catch(() => {});
        initRevenueCat(session.user.id).catch(() => {});
      }
      if (event === "SIGNED_OUT") {
        lastUserIdRef.current = null;
        clearOfflineQueue().catch(() => {});
        logOutRevenueCat().catch(() => {});
      }
      setLoading(false);
    });

    // 3. Handle deep link auth callback (validated scheme/host/path + session guard)
    // Check cold-start URL
    Linking.getInitialURL().then((url) => {
      if (url) handleAuthUrl(url);
    });

    // Listen for runtime incoming deep links
    const linkSub = Linking.addEventListener("url", (event) => {
      handleAuthUrl(event.url);
    });

    return () => {
      subscription.unsubscribe();
      linkSub.remove();
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    return { error: error as Error | null };
  };

  const signUp = async (email: string, password: string, displayName?: string) => {
    const normalizedLocale = locale?.toLowerCase().startsWith("pt") ? "pt" : "en";
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          display_name: displayName,
          locale: normalizedLocale,
        },
        emailRedirectTo: "https://skorbrd.com/auth/confirm",
      },
    });
    return { error: error as Error | null };
  };

  const signInWithGoogle = async () => {
    const redirectTo = Platform.OS === "web"
      ? `${window.location.origin}/auth/callback`
      : "scoreboard://auth/callback";

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        skipBrowserRedirect: Platform.OS !== "web",
      },
    });

    if (error) return { error: error as Error };
    if (Platform.OS === "web" || !data?.url) return { error: null };

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type === "success" && result.url) {
      return handleAuthUrl(result.url);
    }
    return { error: null, cancelled: true };
  };

  const signInWithApple = async () => {
    if (Platform.OS !== "ios") {
      return { error: new Error("Apple Sign In is only available on iOS.") };
    }

    try {
      const rawNonce = Crypto.randomUUID();
      const hashedNonce = await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        rawNonce
      );

      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
        nonce: hashedNonce,
      });

      if (!credential.identityToken) {
        return { error: new Error("No identity token returned from Apple.") };
      }

      const { error } = await supabase.auth.signInWithIdToken({
        provider: "apple",
        token: credential.identityToken,
        nonce: rawNonce,
      });

      return { error: error as Error | null };
    } catch (err: any) {
      if (err?.code === "ERR_REQUEST_CANCELED") {
        return { error: null, cancelled: true };
      }
      return { error: err as Error };
    }
  };

  const resetPasswordForEmail = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: "https://skorbrd.com/auth/reset-password",
    });
    return { error: error as Error | null };
  };

  const signOut = async () => {
    const activeUserId = user?.id ?? lastUserIdRef.current;
    if (activeUserId) {
      await unregisterPushTokenAsync(activeUserId).catch(() => {});
    }
    await clearOfflineQueue().catch(() => {});
    const { error } = await supabase.auth.signOut();
    return { error: error as Error | null };
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        signIn,
        signUp,
        signInWithGoogle,
        signInWithApple,
        resetPasswordForEmail,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
