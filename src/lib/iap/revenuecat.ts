import { Linking, Platform } from "react-native";

const IOS_API_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY || "";
const ANDROID_API_KEY = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY || "";

let configuredUserId: string | null = null;
let isConfigured = false;

export interface ProOfferingsSummary {
  monthly: any | null;
  annual: any | null;
}

export function getRevenueCatApiKey(): string {
  if (Platform.OS === "ios") return IOS_API_KEY;
  if (Platform.OS === "android") return ANDROID_API_KEY;
  return "";
}

export function isIapConfigured(): boolean {
  return Platform.OS !== "web" && Boolean(getRevenueCatApiKey());
}

function getPurchasesModule(): any | null {
  try {
    const mod = require("react-native-purchases");
    return mod?.default || mod;
  } catch {
    return null;
  }
}

export async function initRevenueCat(userId: string): Promise<void> {
  const apiKey = getRevenueCatApiKey();
  if (!apiKey || Platform.OS === "web" || !userId) return;

  const Purchases = getPurchasesModule();
  if (!Purchases) return;

  if (!isConfigured) {
    Purchases.configure({ apiKey, appUserID: userId });
    isConfigured = true;
    configuredUserId = userId;
    return;
  }

  if (configuredUserId !== userId && typeof Purchases.logIn === "function") {
    await Purchases.logIn(userId);
    configuredUserId = userId;
  }
}

export async function logOutRevenueCat(): Promise<void> {
  if (!isConfigured) return;
  const Purchases = getPurchasesModule();
  if (!Purchases || typeof Purchases.logOut !== "function") return;
  try {
    await Purchases.logOut();
    configuredUserId = null;
  } catch {
    // Ignore if already anonymous
  }
}

export async function fetchProOfferings(): Promise<ProOfferingsSummary> {
  if (!isIapConfigured()) return { monthly: null, annual: null };
  const Purchases = getPurchasesModule();
  if (!Purchases || typeof Purchases.getOfferings !== "function") {
    return { monthly: null, annual: null };
  }

  try {
    const offerings = await Purchases.getOfferings();
    const current = offerings?.current;
    if (!current) return { monthly: null, annual: null };
    return {
      monthly: current.monthly ?? current.availablePackages?.find((p: any) => p.packageType === "MONTHLY") ?? null,
      annual: current.annual ?? current.availablePackages?.find((p: any) => p.packageType === "ANNUAL") ?? null,
    };
  } catch {
    return { monthly: null, annual: null };
  }
}

function hasActiveProEntitlement(customerInfo: any): boolean {
  const active = customerInfo?.entitlements?.active;
  if (!active || typeof active !== "object") return false;
  return Boolean(active.pro || Object.keys(active).length > 0);
}

export async function purchaseProPackage(
  pkg: any
): Promise<{ success: boolean; cancelled: boolean; active: boolean; error?: string }> {
  if (!pkg) {
    return { success: false, cancelled: false, active: false, error: "Package unavailable." };
  }
  const Purchases = getPurchasesModule();
  if (!Purchases || typeof Purchases.purchasePackage !== "function") {
    return { success: false, cancelled: false, active: false, error: "In-app purchases unavailable." };
  }

  try {
    const { customerInfo } = await Purchases.purchasePackage(pkg);
    const active = hasActiveProEntitlement(customerInfo);
    return { success: active, cancelled: false, active };
  } catch (err: any) {
    if (err?.userCancelled) {
      return { success: false, cancelled: true, active: false };
    }
    return {
      success: false,
      cancelled: false,
      active: false,
      error: err?.message || "Purchase failed.",
    };
  }
}

export async function restoreProPurchases(): Promise<{
  active: boolean;
  error?: string;
}> {
  if (!isIapConfigured()) {
    return { active: false, error: "In-app purchases are not configured." };
  }
  const Purchases = getPurchasesModule();
  if (!Purchases || typeof Purchases.restorePurchases !== "function") {
    return { active: false, error: "In-app purchases unavailable." };
  }

  try {
    const customerInfo = await Purchases.restorePurchases();
    return { active: hasActiveProEntitlement(customerInfo) };
  } catch (err: any) {
    return { active: false, error: err?.message || "Restore failed." };
  }
}

export async function openManageSubscriptions(): Promise<{
  opened: boolean;
  error?: string;
}> {
  if (Platform.OS === "web") {
    return { opened: false, error: "Use web billing settings." };
  }
  const Purchases = getPurchasesModule();
  if (isIapConfigured() && Purchases && typeof Purchases.showManageSubscriptions === "function") {
    try {
      await Purchases.showManageSubscriptions();
      return { opened: true };
    } catch {
      // Fallback to OS store subscription URL below
    }
  }

  const storeUrl =
    Platform.OS === "ios"
      ? "https://apps.apple.com/account/subscriptions"
      : "https://play.google.com/store/account/subscriptions";
  try {
    await Linking.openURL(storeUrl);
    return { opened: true };
  } catch (err: any) {
    return { opened: false, error: err?.message || "Unable to open store subscriptions." };
  }
}
