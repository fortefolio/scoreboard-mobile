import { describe, it, expect, vi, beforeEach } from "vitest";

const impactAsync = vi.fn().mockResolvedValue(undefined);
const notificationAsync = vi.fn().mockResolvedValue(undefined);

vi.mock("expo-haptics", () => ({
  impactAsync,
  notificationAsync,
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
  NotificationFeedbackType: { Success: "success", Warning: "warning" },
}));

vi.mock("react-native", () => ({
  Platform: { OS: "ios" },
}));

describe("haptics helper", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("respects haptics preference toggle", async () => {
    const { setHapticsEnabledPref, triggerHaptic, isHapticsEnabled } = await import("./haptics");

    setHapticsEnabledPref(true);
    expect(isHapticsEnabled()).toBe(true);
    triggerHaptic("medium");
    expect(impactAsync).toHaveBeenCalledWith("medium");

    vi.clearAllMocks();
    setHapticsEnabledPref(false);
    expect(isHapticsEnabled()).toBe(false);
    triggerHaptic("heavy");
    triggerHaptic("success");
    expect(impactAsync).not.toHaveBeenCalled();
    expect(notificationAsync).not.toHaveBeenCalled();
  });
});
