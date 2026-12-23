import React from "react";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { ScoreBoardTheme } from "@/constants/theme";

interface SportIconProps {
  sport?: string | null;
  size?: number;
  color?: string;
}

export function SportIcon({
  sport,
  size = 16,
  color = ScoreBoardTheme.onSurfaceVariant,
}: SportIconProps) {
  const normalized = (sport || "").toLowerCase();

  if (
    normalized.includes("padel") ||
    normalized.includes("pickleball") ||
    normalized.includes("table tennis") ||
    normalized.includes("table_tennis")
  ) {
    return <MaterialCommunityIcons name="racquetball" size={size} color={color} />;
  }
  if (normalized.includes("tennis") || normalized.includes("badminton")) {
    return <Ionicons name="tennisball" size={size} color={color} />;
  }
  if (normalized.includes("beach volleyball") || normalized.includes("beach_volleyball")) {
    return <MaterialCommunityIcons name="volleyball" size={size} color={color} />;
  }
  if (normalized.includes("volleyball")) {
    return <MaterialCommunityIcons name="volleyball" size={size} color={color} />;
  }
  if (normalized.includes("football") || normalized.includes("futsal") || normalized.includes("soccer")) {
    return <Ionicons name="football" size={size} color={color} />;
  }
  if (normalized.includes("ultimate") || normalized.includes("frisbee")) {
    return <Ionicons name="disc-outline" size={size} color={color} />;
  }
  if (normalized.includes("basketball")) {
    return <Ionicons name="basketball" size={size} color={color} />;
  }

  return <Ionicons name="trophy-outline" size={size} color={color} />;
}
