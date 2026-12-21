import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { Platform } from "react-native";

const SOUND_PREF_KEY = "scoreboard_sound_enabled";

export type SoundCue = "tap" | "undo" | "chime" | "whistle";

const SOUND_SOURCES: Record<SoundCue, number> = {
  tap: require("../../../assets/sounds/tap.wav"),
  undo: require("../../../assets/sounds/undo.wav"),
  chime: require("../../../assets/sounds/chime.wav"),
  whistle: require("../../../assets/sounds/whistle.wav"),
};

let cachedSoundEnabled = true;
let audioModeConfigured = false;
const playerCache: Partial<Record<SoundCue, AudioPlayer>> = {};

void AsyncStorage.getItem(SOUND_PREF_KEY)
  .then((val) => {
    if (val === "false") cachedSoundEnabled = false;
    else if (val === "true") cachedSoundEnabled = true;
  })
  .catch(() => {});

export function isSoundEnabled(): boolean {
  return cachedSoundEnabled;
}

export function setSoundEnabledPref(enabled: boolean): void {
  cachedSoundEnabled = enabled;
  void AsyncStorage.setItem(SOUND_PREF_KEY, enabled ? "true" : "false").catch(() => {});
}

export function playSound(cue: SoundCue): void {
  if (!cachedSoundEnabled || Platform.OS === "web") return;
  try {
    if (!audioModeConfigured) {
      audioModeConfigured = true;
      void setAudioModeAsync({
        playsInSilentMode: true,
        interruptionMode: "mixWithOthers",
      }).catch(() => {});
    }
    let player = playerCache[cue];
    if (!player) {
      player = createAudioPlayer(SOUND_SOURCES[cue]);
      playerCache[cue] = player;
    }
    void player.seekTo(0).then(() => player.play()).catch(() => {});
  } catch {
    // Ignore audio errors on simulator/headless environments
  }
}
