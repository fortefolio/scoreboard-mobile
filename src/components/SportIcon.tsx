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

  if (normalized.includes("badminton")) {
    return <MaterialCommunityIcons name="badminton" size={size} color={color} />;
  }
  if (normalized.includes("table tennis") || normalized.includes("table_tennis")) {
    return <MaterialCommunityIcons name="table-tennis" size={size} color={color} />;
  }
  if (normalized.includes("padel") || normalized.includes("pickleball")) {
    return <MaterialCommunityIcons name="racquetball" size={size} color={color} />;
  }
  if (normalized.includes("tennis")) {
    return <Ionicons name="tennisball-outline" size={size} color={color} />;
  }
  if (normalized.includes("beach volleyball") || normalized.includes("beach_volleyball")) {
    return <MaterialCommunityIcons name="volleyball" size={size} color={color} />;
  }
  if (normalized.includes("volleyball")) {
    return <MaterialCommunityIcons name="volleyball" size={size} color={color} />;
  }
  if (normalized.includes("football") || normalized.includes("futsal") || normalized.includes("soccer")) {
    return <MaterialCommunityIcons name="soccer" size={size} color={color} />;
  }
  if (normalized.includes("ultimate") || normalized.includes("frisbee")) {
    const stroke = Math.max(1.15, size * 0.075);
    const outerW = Math.round(size * 0.86);
    const outerH = Math.max(6, Math.round(size * 0.39));
    const innerW = Math.round(outerW * 0.58);
    const innerH = Math.max(2.5, outerH * 0.48);
    const mainArcW = Math.round(size * 0.36);
    const mainArcH = Math.max(3, Math.round(size * 0.14));
    const trailW = Math.max(3, Math.round(size * 0.15));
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
        {/* Flying disc outer + inner rim (matches Web SVG tilted -14deg) */}
        <View
          style={{
            position: "absolute",
            width: outerW,
            height: outerH,
            borderRadius: outerH / 2,
            borderWidth: stroke,
            borderColor: color,
            alignItems: "center",
            justifyContent: "center",
            transform: [
              { translateY: -size * 0.02 },
              { rotate: "-14deg" },
            ],
          }}
        >
          <View
            style={{
              width: innerW,
              height: innerH,
              borderRadius: innerH / 2,
              borderWidth: Math.max(1, stroke * 0.9),
              borderColor: color,
              transform: [{ translateY: -Math.max(0.5, size * 0.028) }],
            }}
          />
        </View>
        {/* Main underside curve (matches Web SVG lower arc) */}
        <View
          style={{
            position: "absolute",
            width: mainArcW,
            height: mainArcH,
            borderBottomWidth: Math.max(1, stroke * 0.95),
            borderLeftWidth: 0,
            borderRightWidth: 0,
            borderTopWidth: 0,
            borderColor: color,
            borderBottomLeftRadius: mainArcW,
            borderBottomRightRadius: mainArcW,
            transform: [
              { translateX: -size * 0.11 },
              { translateY: size * 0.17 },
              { rotate: "-6deg" },
            ],
          }}
        />
        {/* Short trailing swoosh on lower-left (matches Web SVG trailing arc) */}
        <View
          style={{
            position: "absolute",
            width: trailW,
            height: Math.max(2, Math.round(size * 0.09)),
            borderBottomWidth: Math.max(1, stroke * 0.9),
            borderLeftWidth: 0,
            borderRightWidth: 0,
            borderTopWidth: 0,
            borderColor: color,
            borderBottomLeftRadius: trailW,
            borderBottomRightRadius: trailW,
            transform: [
              { translateX: -size * 0.28 },
              { translateY: size * 0.09 },
              { rotate: "8deg" },
            ],
          }}
        />
      </View>
    );
  }
  if (normalized.includes("basketball")) {
    return <Ionicons name="basketball-outline" size={size} color={color} />;
  }

  return <Ionicons name="trophy-outline" size={size} color={color} />;
}
