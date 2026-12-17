import { describe, it, expect, vi, beforeEach } from "vitest";
import { Linking, Platform } from "react-native";
import {
  isIapConfigured,
  purchaseProPackage,
  restoreProPurchases,
  openManageSubscriptions,
} from "./revenuecat";

describe("revenuecat IAP helper", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("reports unconfigured when RevenueCat API keys are unset", () => {
    expect(isIapConfigured()).toBe(false);
  });

  it("fails gracefully when purchasing without a package", async () => {
    const res = await purchaseProPackage(null);
    expect(res).toEqual({
      success: false,
      cancelled: false,
      active: false,
      error: "Package unavailable.",
    });
  });

  it("fails gracefully when restoring while unconfigured", async () => {
    const res = await restoreProPurchases();
    expect(res).toEqual({
      active: false,
      error: "In-app purchases are not configured.",
    });
  });

  it("opens store subscription URL fallback on iOS", async () => {
    const openSpy = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined as any);
    const prevOs = Platform.OS;
    Platform.OS = "ios";
    try {
      const res = await openManageSubscriptions();
      expect(res).toEqual({ opened: true });
      expect(openSpy).toHaveBeenCalledWith("https://apps.apple.com/account/subscriptions");
    } finally {
      Platform.OS = prevOs;
    }
  });
});
