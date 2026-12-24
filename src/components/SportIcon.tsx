import React from "react";
import { View } from "react-native";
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
    const outerW = Math.round(size * 0.96);
    const outerH = Math.max(5, Math.round(size * 0.44));
    const innerW = Math.round(outerW * 0.56);
    const innerH = Math.max(2, Math.round(outerH * 0.48));
    const stroke = Math.max(1.2, size * 0.085);
    return (
      <View
        style={{
          width: size,
          height: size,
          alignItems: "center",
          justifyContent: "center",
        }}
        accessibilityLabel="Ultimate Frisbee"
      >
        <View
          style={{
            width: outerW,
            height: outerH,
            borderRadius: outerH / 2,
            borderWidth: stroke,
            borderColor: color,
            alignItems: "center",
            justifyContent: "center",
            transform: [{ rotate: "-14deg" }],
          }}
        >
          <View
            style={{
              width: innerW,
              height: innerH,
              borderRadius: innerH / 2,
              borderWidth: Math.max(1, stroke * 0.85),
              borderColor: color,
            }}
          />
        </View>
      </View>
    );
  }
  if (normalized.includes("basketball")) {
    return <Ionicons name="basketball" size={size} color={color} />;
  }

  return <Ionicons name="trophy-outline" size={size} color={color} />;
}
