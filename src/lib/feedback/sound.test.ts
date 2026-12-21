import { describe, it, expect, vi, beforeEach } from "vitest";

const play = vi.fn();
const seekTo = vi.fn().mockResolvedValue(undefined);
const createAudioPlayer = vi.fn(() => ({ play, seekTo }));
const setAudioModeAsync = vi.fn().mockResolvedValue(undefined);

vi.mock("expo-audio", () => ({
  createAudioPlayer,
  setAudioModeAsync,
}));

vi.mock("react-native", () => ({
  Platform: { OS: "ios" },
}));

describe("sound helper", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("respects sound preference toggle", async () => {
    const { setSoundEnabledPref, playSound, isSoundEnabled } = await import("./sound");

    setSoundEnabledPref(true);
    expect(isSoundEnabled()).toBe(true);
    playSound("tap");
    await Promise.resolve();
    expect(createAudioPlayer).toHaveBeenCalledTimes(1);
    expect(seekTo).toHaveBeenCalledWith(0);
    expect(play).toHaveBeenCalledTimes(1);

    vi.clearAllMocks();
    setSoundEnabledPref(false);
    expect(isSoundEnabled()).toBe(false);
    playSound("whistle");
    expect(seekTo).not.toHaveBeenCalled();
    expect(play).not.toHaveBeenCalled();
  });
});
