import React, { useMemo } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { getBackgroundSportSlug, type BackgroundSportSlug } from "@/lib/sports";

export type AtmosphereSportType = BackgroundSportSlug;

const ALL_SPORTS: readonly AtmosphereSportType[] = [
  "badminton",
  "basketball",
  "beach_volleyball",
  "football",
  "futsal",
  "padel",
  "pickleball",
  "table_tennis",
  "tennis",
  "ultimate_frisbee",
  "volleyball",
];

const BACKGROUND_ASSETS: Record<
  AtmosphereSportType,
  { portrait: any; landscape: any }
> = {
  badminton: {
    portrait: require("../../../assets/backgrounds/badminton-portrait.webp"),
    landscape: require("../../../assets/backgrounds/badminton-landscape.webp"),
  },
  football: {
    portrait: require("../../../assets/backgrounds/football-portrait.webp"),
    landscape: require("../../../assets/backgrounds/football-landscape.webp"),
  },
  futsal: {
    portrait: require("../../../assets/backgrounds/futsal-portrait.webp"),
    landscape: require("../../../assets/backgrounds/futsal-landscape.webp"),
  },
  pickleball: {
    portrait: require("../../../assets/backgrounds/pickleball-portrait.webp"),
    landscape: require("../../../assets/backgrounds/pickleball-landscape.webp"),
  },
  table_tennis: {
    portrait: require("../../../assets/backgrounds/table_tennis-portrait.webp"),
    landscape: require("../../../assets/backgrounds/table_tennis-landscape.webp"),
  },
  tennis: {
    portrait: require("../../../assets/backgrounds/tennis-portrait.webp"),
    landscape: require("../../../assets/backgrounds/tennis-landscape.webp"),
  },
  ultimate_frisbee: {
    portrait: require("../../../assets/backgrounds/ultimate_frisbee-portrait.webp"),
    landscape: require("../../../assets/backgrounds/ultimate_frisbee-landscape.webp"),
  },
  beach_volleyball: {
    portrait: require("../../../assets/backgrounds/beach_volleyball-portrait.webp"),
    landscape: require("../../../assets/backgrounds/beach_volleyball-landscape.webp"),
  },
  volleyball: {
    portrait: require("../../../assets/backgrounds/volleyball-portrait.webp"),
    landscape: require("../../../assets/backgrounds/volleyball-landscape.webp"),
  },
  basketball: {
    portrait: require("../../../assets/backgrounds/basketball-portrait.webp"),
    landscape: require("../../../assets/backgrounds/basketball-landscape.webp"),
  },
  padel: {
    portrait: require("../../../assets/backgrounds/padel-portrait.webp"),
    landscape: require("../../../assets/backgrounds/padel-landscape.webp"),
  },
};

export function normalizeAtmosphereSport(
  sport?: string | null
): AtmosphereSportType {
  return getBackgroundSportSlug(sport);
}

interface MatchAtmosphereBackgroundProps {
  sportType?: string | null;
  mode?: "spectator" | "umpire";
  forcedOrientation?: "portrait" | "landscape";
}

function MatchAtmosphereBackgroundComponent({
  sportType,
  mode = "spectator",
  forcedOrientation,
}: MatchAtmosphereBackgroundProps) {
  const { width, height } = useWindowDimensions();
  const orientation: "portrait" | "landscape" =
    forcedOrientation || (width > height ? "landscape" : "portrait");

  const isRandom = (sportType || "").toLowerCase().trim() === "random";
  const resolvedSport = useMemo<AtmosphereSportType>(() => {
    if (isRandom) {
      return ALL_SPORTS[Math.floor(Math.random() * ALL_SPORTS.length)];
    }
    return normalizeAtmosphereSport(sportType);
  }, [isRandom, sportType]);

  const source = BACKGROUND_ASSETS[resolvedSport][orientation];
  const isUmpire = mode === "umpire";

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Image
        source={source}
        contentFit="cover"
        style={StyleSheet.absoluteFill}
      />
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: isUmpire
              ? "rgba(11, 13, 20, 0.78)"
              : "rgba(11, 13, 20, 0.74)",
          },
        ]}
      />
    </View>
  );
}

export const MatchAtmosphereBackground = React.memo(
  MatchAtmosphereBackgroundComponent
);
