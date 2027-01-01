import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SportIcon } from "@/components/SportIcon";
import { ScoreBoardTheme } from "@/constants/theme";

interface PlayByPlayTableProps {
  events: any[];
  teamAName: string;
  teamBName: string;
  emptyText: string;
  formatFallback: (teamName: string) => string;
  canEdit?: boolean;
  onEditGoalEvent?: (event: any) => void;
  sportType?: string | null;
}

export function PlayByPlayTable({
  events,
  teamAName,
  teamBName,
  emptyText,
  formatFallback,
  canEdit = false,
  onEditGoalEvent,
  sportType,
}: PlayByPlayTableProps) {
  if (!events || events.length === 0) {
    return (
      <View style={styles.emptyCard}>
        <Ionicons
          name="analytics-outline"
          size={32}
          color={ScoreBoardTheme.textMuted}
        />
        <Text style={styles.emptyText}>{emptyText}</Text>
      </View>
    );
  }

  // Allowlist of spectator-facing match events (matches Web's timeline approach).
  // Internal/control events (clock_toggle, stoppage_update, period_change, stat_tag, etc.)
  // are safely ignored by default so they never leak into the timeline as phantom rows.
  const VISIBLE_EVENT_TYPES = new Set([
    "goal",
    "card",
    "substitution",
    "corner",
    "foul",
    "timeout",
    "turnover",
    "point_won",
    "point_scored",
    "score",
  ]);
  const reconciledEvents = (() => {
    const chrono = [...events].reverse();
    const active: any[] = [];
    for (const ev of chrono) {
      const tType = ev?.event_data?.type;
      if (tType === "correct_goal" || tType === "goal_reverted") {
        const revertSide = ev?.event_data?.side || "home";
        const lastIdx = active.findLastIndex(
          (g) => g?.event_data?.type === "goal" && (g?.event_data?.side || "home") === revertSide
        );
        if (lastIdx !== -1) {
          active.splice(lastIdx, 1);
        }
        continue;
      }
      if (!tType || !VISIBLE_EVENT_TYPES.has(tType)) {
        continue;
      }
      active.push(ev);
    }
    return active.reverse();
  })();

  if (reconciledEvents.length === 0) {
    return (
      <View style={styles.emptyCard}>
        <Ionicons
          name="analytics-outline"
          size={32}
          color={ScoreBoardTheme.textMuted}
        />
        <Text style={styles.emptyText}>{emptyText}</Text>
      </View>
    );
  }

  const hasAnyLeftLabel = reconciledEvents.some((ev) => {
    const d = ev?.event_data || {};
    const hasMinute = d.minute !== undefined && d.minute !== null;
    const rawScore = d.score_after;
    const hasScore =
      typeof rawScore === "string" ||
      (rawScore &&
        typeof rawScore === "object" &&
        rawScore.home !== undefined &&
        rawScore.away !== undefined) ||
      (d.home_score !== undefined && d.away_score !== undefined);
    return hasMinute || hasScore;
  });

  const isGoalSport =
    sportType === "Football" || sportType === "Futsal" || sportType === "Ultimate Frisbee";

  return (
    <View style={styles.tableCard}>
      {reconciledEvents.map((ev, idx) => {
        const data = ev.event_data || {};
        const side =
          data.scoring_side !== undefined
            ? data.scoring_side
            : data.side === "away"
            ? 1
            : 0;
        const teamName = side === 0 ? teamAName : teamBName;

        const rawScoreAfter = data.score_after;
        const scoreAfter =
          typeof rawScoreAfter === "string"
            ? rawScoreAfter
            : rawScoreAfter &&
              typeof rawScoreAfter === "object" &&
              rawScoreAfter.home !== undefined &&
              rawScoreAfter.away !== undefined
            ? `${rawScoreAfter.home} - ${rawScoreAfter.away}`
            : data.home_score !== undefined && data.away_score !== undefined
            ? `${data.home_score} - ${data.away_score}`
            : null;

        const minuteLabel =
          data.minute !== undefined && data.minute !== null
            ? `${data.minute}'`
            : null;

        const deltaBadge =
          data.points !== undefined
            ? `${Number(data.points) > 0 ? "+" : ""}${data.points}`
            : null;

        const isGenericPointDesc =
          typeof data.description === "string" &&
          (data.description.startsWith("Ponto ganho por ") ||
            data.description.startsWith("Point recorded for ") ||
            data.description.startsWith("Golo de ") ||
            data.description.startsWith("Goal by "));
        const rawDescription =
          data.description && !isGenericPointDesc
            ? data.description
            : formatFallback(teamName);

        const detail = (() => {
          if (data.type === "timeout") {
            return "Timeout";
          }
          if (data.type === "corner") {
            return "Corner";
          }
          if (data.type === "foul") {
            return "Foul";
          }
          if (data.type === "turnover") {
            return "Turnover";
          }
          if (data.type === "substitution") {
            const parts: string[] = [];
            if (data.player_in) parts.push(`↑ ${data.player_in}`);
            if (data.player_out) parts.push(`↓ ${data.player_out}`);
            return parts.length > 0 ? `SUB ${parts.join(" ")}` : "SUB";
          }
          if (data.type === "card") {
            const label = data.card === "red" ? "Red Card" : "Yellow Card";
            return data.scorer_name ? `${label} · ${data.scorer_name}` : label;
          }
          if (data.scorer_name) {
            return `${data.scorer_name}${
              data.assist_name ? ` (ast. ${data.assist_name})` : ""
            }`;
          }
          if (rawDescription === `Point recorded for ${teamName}`) {
            return data.type === "goal" || isGoalSport ? "Goal" : "Point";
          }
          if (rawDescription === `Ponto registado para ${teamName}`) {
            return data.type === "goal" || isGoalSport ? "Golo" : "Ponto";
          }
          if (rawDescription.endsWith(` (${teamName})`)) {
            return rawDescription.slice(0, -(` (${teamName})`).length);
          }
          return rawDescription;
        })();

        const canEditGoal = Boolean(
          canEdit &&
            (data.type === "goal" || data.type === "card") &&
            ev.id &&
            onEditGoalEvent
        );

        const leftLabel = minuteLabel || scoreAfter;
        const rightScore = minuteLabel && scoreAfter ? scoreAfter : null;

        const iconColor =
          idx === 0 ? ScoreBoardTheme.onSurface : ScoreBoardTheme.onSurfaceVariant;

        const renderRailIcon = () => {
          if (data.type === "card") {
            return (
              <View
                style={[
                  styles.cardGlyph,
                  data.card === "red" ? styles.cardRed : styles.cardYellow,
                ]}
              />
            );
          }
          if (data.type === "substitution") {
            return <Ionicons name="swap-horizontal" size={12} color={iconColor} />;
          }
          if (data.type === "timeout") {
            return <Ionicons name="pause" size={11} color={iconColor} />;
          }
          if (data.type === "period_change") {
            return <Ionicons name="flag-outline" size={11} color={iconColor} />;
          }
          if (data.type === "corner") {
            return <Ionicons name="flag-outline" size={11} color={iconColor} />;
          }
          if (data.type === "foul") {
            return <Ionicons name="hand-left-outline" size={11} color={iconColor} />;
          }
          if (data.type === "turnover") {
            return <Ionicons name="repeat" size={11} color={iconColor} />;
          }
          return <SportIcon sport={sportType || "Football"} size={12} color={iconColor} />;
        };

        const rowContent = (
          <View style={styles.timelineRow}>
            {/* Left Column: Minute or Score (reserved on all rows for straight rail alignment) */}
            {hasAnyLeftLabel ? (
              <View style={styles.leftCol}>
                {leftLabel ? (
                  <Text style={minuteLabel ? styles.timeMono : styles.scoreLeftMono}>
                    {leftLabel}
                  </Text>
                ) : null}
              </View>
            ) : null}

            {/* Timeline Rail: Icon Badge + Vertical Connector */}
            <View style={styles.railCol}>
              <View style={[styles.railLineTop, idx === 0 && styles.railLineHidden]} />
              <View
                style={[
                  styles.iconBadge,
                  idx === 0 && styles.iconBadgeActive,
                ]}
              >
                {renderRailIcon()}
              </View>
              <View
                style={[
                  styles.railLineBottom,
                  idx === reconciledEvents.length - 1 && styles.railLineHidden,
                ]}
              />
            </View>

            {/* Event Description */}
            <View style={styles.centerCol}>
              <Text numberOfLines={2} ellipsizeMode="tail" style={styles.inlineLine}>
                <Text style={styles.teamLabel}>{teamName}</Text>
                <Text style={styles.actionText}>
                  {` · ${detail}`}
                  {canEditGoal && !data.scorer_name ? " · Tap to add scorer" : ""}
                </Text>
              </Text>
            </View>

            {/* Edit / Delta / Trailing Score */}
            {(canEditGoal || deltaBadge || rightScore) ? (
              <View style={[styles.rightCol, { flexDirection: "row", alignItems: "center", gap: 6 }]}>
                {canEditGoal && (
                  <Ionicons name="create-outline" size={14} color={ScoreBoardTheme.textMuted} />
                )}
                {deltaBadge ? (
                  <View style={styles.deltaBadge}>
                    <Text style={styles.deltaText}>{deltaBadge}</Text>
                  </View>
                ) : null}
                {rightScore ? (
                  <Text style={styles.scoreDigital}>{rightScore}</Text>
                ) : null}
              </View>
            ) : null}
          </View>
        );

        return canEditGoal ? (
          <TouchableOpacity key={ev.id || idx} onPress={() => onEditGoalEvent?.(ev)} activeOpacity={0.7}>
            {rowContent}
          </TouchableOpacity>
        ) : (
          <React.Fragment key={ev.id || idx}>{rowContent}</React.Fragment>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  emptyCard: {
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    padding: 28,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    color: ScoreBoardTheme.textMuted,
    textAlign: "center",
  },
  tableCard: {
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    paddingVertical: 6,
    overflow: "hidden",
  },
  timelineRow: {
    flexDirection: "row",
    alignItems: "stretch",
    paddingHorizontal: 12,
    minHeight: 40,
    gap: 8,
  },
  leftCol: {
    width: 44,
    justifyContent: "center",
    alignItems: "flex-end",
    paddingVertical: 6,
  },
  scoreLeftMono: {
    fontFamily: "Digital7Mono",
    fontSize: 15,
    color: ScoreBoardTheme.onSurface,
    fontVariant: ["tabular-nums"],
  },
  railCol: {
    width: 24,
    alignItems: "center",
  },
  railLineTop: {
    width: 1,
    flex: 1,
    backgroundColor: ScoreBoardTheme.borderSubtle,
  },
  railLineBottom: {
    width: 1,
    flex: 1,
    backgroundColor: ScoreBoardTheme.borderSubtle,
  },
  railLineHidden: {
    backgroundColor: "transparent",
  },
  iconBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  iconBadgeActive: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderColor: ScoreBoardTheme.onSurfaceVariant,
  },
  cardGlyph: {
    width: 7,
    height: 10,
    borderRadius: 1.5,
  },
  scoreDigital: {
    fontFamily: "Digital7Mono",
    fontSize: 18,
    color: ScoreBoardTheme.onSurface,
    fontVariant: ["tabular-nums"],
  },
  timeMono: {
    fontSize: 12,
    fontWeight: "600",
    color: ScoreBoardTheme.textMuted,
    fontVariant: ["tabular-nums"],
  },
  centerCol: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
    paddingVertical: 7,
  },
  inlineLine: {
    fontSize: 13,
  },
  teamLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurface,
  },
  actionText: {
    fontSize: 12,
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  cardPill: {
    width: 10,
    height: 14,
    borderRadius: 2,
  },
  cardYellow: {
    backgroundColor: "#facc15",
  },
  cardRed: {
    backgroundColor: "#ef4444",
  },
  rightCol: {
    alignItems: "flex-end",
  },
  deltaBadge: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  deltaText: {
    fontFamily: "Digital7Mono",
    fontSize: 14,
    color: ScoreBoardTheme.onSurface,
    fontVariant: ["tabular-nums"],
  },
  timeSmall: {
    fontSize: 11,
    color: ScoreBoardTheme.textMuted,
    fontVariant: ["tabular-nums"],
  },
});
