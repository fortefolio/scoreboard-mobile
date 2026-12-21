import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ScoreBoardTheme } from "@/constants/theme";

interface PlayByPlayTableProps {
  events: any[];
  teamAName: string;
  teamBName: string;
  emptyText: string;
  formatFallback: (teamName: string) => string;
  canEdit?: boolean;
  onEditGoalEvent?: (event: any) => void;
}

export function PlayByPlayTable({
  events,
  teamAName,
  teamBName,
  emptyText,
  formatFallback,
  canEdit = false,
  onEditGoalEvent,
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

  // Reconcile goal undo/correction events chronologically before displaying newest-first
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
          continue;
        }
      }
      active.push(ev);
    }
    return active.reverse();
  })();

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

        const scoreAfter =
          data.score_after ||
          (data.home_score !== undefined && data.away_score !== undefined
            ? `${data.home_score} - ${data.away_score}`
            : null);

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
            data.description.startsWith("Point recorded for "));
        const rawDescription =
          data.description && !isGenericPointDesc
            ? data.description
            : formatFallback(teamName);

        const detail = (() => {
          if (data.type === "substitution") {
            const parts: string[] = [];
            if (data.player_in) parts.push(`↑ ${data.player_in}`);
            if (data.player_out) parts.push(`↓ ${data.player_out}`);
            return parts.length > 0 ? `SUB ${parts.join(" ")}` : "SUB";
          }
          if (data.type === "card") {
            return data.card === "red" ? "Red Card" : "Yellow Card";
          }
          if (data.scorer_name) {
            return `${data.scorer_name}${
              data.assist_name ? ` (ast. ${data.assist_name})` : ""
            }`;
          }
          if (rawDescription === `Point recorded for ${teamName}`) {
            return "Point";
          }
          if (rawDescription === `Ponto registado para ${teamName}`) {
            return "Ponto";
          }
          if (rawDescription.endsWith(` (${teamName})`)) {
            return rawDescription.slice(0, -(` (${teamName})`).length);
          }
          return rawDescription;
        })();

        const canEditGoal = Boolean(canEdit && data.type === "goal" && ev.id && onEditGoalEvent);

        const rowContent = (
          <View
            style={[
              styles.row,
              idx < reconciledEvents.length - 1 && styles.rowBorder,
            ]}
          >
            {/* Match Minute Column (only for clocked events with minute) */}
            {minuteLabel ? (
              <View style={styles.leftCol}>
                <Text style={styles.timeMono}>{minuteLabel}</Text>
              </View>
            ) : null}

            {/* Single-line Team · Detail */}
            <View style={styles.centerCol}>
              <Text numberOfLines={1} ellipsizeMode="tail" style={styles.inlineLine}>
                <Text style={styles.teamLabel}>{teamName}</Text>
                <Text style={styles.actionText}>
                  {` · ${detail}`}
                  {canEditGoal && !data.scorer_name ? " · Tap to add scorer" : ""}
                </Text>
              </Text>
            </View>

            {/* Card / Score / Delta Badge */}
            {(canEditGoal || data.type === "card" || deltaBadge || scoreAfter) ? (
              <View style={[styles.rightCol, { flexDirection: "row", alignItems: "center", gap: 6 }]}>
                {canEditGoal && (
                  <Ionicons name="create-outline" size={14} color={ScoreBoardTheme.textMuted} />
                )}
                {data.type === "card" && (
                  <View
                    style={[
                      styles.cardPill,
                      data.card === "red" ? styles.cardRed : styles.cardYellow,
                    ]}
                  />
                )}
                {deltaBadge ? (
                  <View style={styles.deltaBadge}>
                    <Text style={styles.deltaText}>{deltaBadge}</Text>
                  </View>
                ) : null}
                {scoreAfter ? (
                  <Text style={styles.scoreDigital}>{scoreAfter}</Text>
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
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 9,
    paddingHorizontal: 12,
    gap: 10,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: ScoreBoardTheme.borderSubtle,
  },
  leftCol: {
    minWidth: 30,
    alignItems: "flex-start",
  },
  scoreDigital: {
    fontFamily: "Digital7Mono",
    fontSize: 18,
    color: ScoreBoardTheme.onSurface,
    fontVariant: ["tabular-nums"],
  },
  timeMono: {
    fontSize: 11,
    color: ScoreBoardTheme.textMuted,
    fontVariant: ["tabular-nums"],
  },
  centerCol: {
    flex: 1,
    minWidth: 0,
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
