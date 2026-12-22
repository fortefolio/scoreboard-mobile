import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "@/lib/i18n";
import { SportFavoriteButton } from "@/components/FollowButton";
import { SportIcon } from "@/components/SportIcon";
import { countSetsWon, extractSetsData } from "@/lib/scoring/sets";
import { formatTeamOrPlayerName } from "@/lib/utils/formatName";
import { ScoreBoardTheme } from "@/constants/theme";

export interface MatchListItemProps {
  match: any;
  onAuthRequired?: () => void;
  inGroup?: boolean;
  rightActions?: React.ReactNode;
  showFavorite?: boolean;
  showMeta?: boolean;
}

export function MatchListItem({
  match,
  onAuthRequired,
  inGroup = false,
  rightActions,
  showFavorite = true,
  showMeta = true,
}: MatchListItemProps) {
  const { t, locale } = useTranslation();
  const router = useRouter();

  const rawSetData = extractSetsData(match.scores);
  const setsWon = [countSetsWon(rawSetData, 0), countSetsWon(rawSetData, 1)];

  const getMainScore = (idx: number) => {
    if (match.sport_type === "Football") {
      return (
        match.scores?.football?.goals?.[idx] ??
        match.scores?.goals?.[idx] ??
        match.scores?.current?.[idx === 0 ? "home" : "away"] ??
        0
      );
    }
    if (match.sport_type === "Basketball") {
      return (
        match.scores?.basketball?.total_points?.[idx] ??
        match.scores?.total_points?.[idx] ??
        match.scores?.current?.[idx === 0 ? "home" : "away"] ??
        0
      );
    }
    return setsWon[idx];
  };

  const name0 =
    formatTeamOrPlayerName(match.participants?.[0]?.name) ||
    t("common.teamDefault", { num: "A" });
  const name1 =
    formatTeamOrPlayerName(match.participants?.[1]?.name) ||
    t("common.teamDefault", { num: "B" });

  const city = match.location_city || match.tournaments?.location_city || "";
  const country = match.location_country || match.tournaments?.location_country || "";
  const locationText = [city, country].filter(Boolean).join(", ");
  const organizerUsername = match.organizer?.username || null;
  const metaParts = [
    organizerUsername ? `@${organizerUsername}` : null,
    locationText || null,
  ].filter(Boolean);

  const isLive = match.status === "live" || match.status === "ongoing";
  const isScheduled = match.status === "scheduled" || match.status === "upcoming";
  const isFinished = match.status === "completed" || match.status === "finished";
  const isCancelled = match.status === "cancelled";
  const isAbandoned = match.status === "abandoned";

  const score0 = isScheduled ? "-" : getMainScore(0);
  const score1 = isScheduled ? "-" : getMainScore(1);

  const isSetSport = match.sport_type !== "Football" && match.sport_type !== "Futsal" && match.sport_type !== "Basketball";
  const setEntries: Array<{ s0: number; s1: number; isCurrent?: boolean }> =
    !isScheduled && isSetSport && Array.isArray(rawSetData)
      ? rawSetData
          .filter((s: any) => s && typeof s === "object")
          .map((s: any) => ({
            s0: Number(s.team1 ?? s.home ?? 0),
            s1: Number(s.team2 ?? s.away ?? 0),
          }))
      : [];
  if (!isScheduled && isSetSport && isLive) {
    const cur = match.scores?.tennis?.games ?? match.scores?.games ?? match.scores?.current;
    if (cur && typeof cur === "object") {
      const c0 = Number(Array.isArray(cur) ? cur[0] ?? 0 : cur.home ?? cur.team1 ?? 0);
      const c1 = Number(Array.isArray(cur) ? cur[1] ?? 0 : cur.away ?? cur.team2 ?? 0);
      if (c0 > 0 || c1 > 0) {
        setEntries.push({ s0: c0, s1: c1, isCurrent: true });
      }
    }
  }

  const statusText = isLive
    ? t("status.live") || (locale === "pt" ? "Direto" : "Live")
    : isFinished
    ? t("status.finished") || (locale === "pt" ? "Terminado" : "Final")
    : isCancelled
    ? t("status.cancelled") || (locale === "pt" ? "Cancelado" : "Cancelled")
    : isAbandoned
    ? t("status.abandoned") || (locale === "pt" ? "Abandonado" : "Abandoned")
    : t("status.scheduled") || (locale === "pt" ? "Agendado" : "Scheduled");

  return (
    <TouchableOpacity
      style={[styles.container, inGroup && styles.containerGrouped]}
      onPress={() => router.push(`/match/${match.id}` as any)}
      activeOpacity={0.75}
    >
      {/* Small Header: @organizer · City, Country (left) + Live/Status (right) */}
      <View style={styles.headerRow}>
        <View style={styles.metaRow}>
          {showMeta && organizerUsername ? (
            <Text
              style={[styles.metaText, (city || country) ? styles.metaOwnerCap : null]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              @{organizerUsername}
            </Text>
          ) : null}
          {showMeta && organizerUsername && (city || country) ? (
            <Text style={styles.metaSep}> · </Text>
          ) : null}
          {showMeta && city ? (
            <Text
              style={[styles.metaText, country ? styles.metaCityCap : null]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {city}
            </Text>
          ) : null}
          {showMeta && city && country ? (
            <Text style={styles.metaSep}>, </Text>
          ) : null}
          {showMeta && country ? (
            <Text
              style={[styles.metaText, styles.metaCountryCap]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {country}
            </Text>
          ) : null}
        </View>
        <View style={styles.statusCol}>
          {isLive && <View style={styles.liveDot} />}
          <Text style={[styles.statusText, isLive && styles.statusTextLive]} numberOfLines={1}>
            {statusText}
          </Text>
        </View>
      </View>

      {/* Main Row: Sport Icon + Teams + Scores */}
      <View style={styles.mainRow}>
        {/* Sport Icon (with optional Favorite Badge) */}
        {showFavorite ? (
          <SportFavoriteButton
            entityId={match.id}
            entityType="match"
            sport={match.sport_type}
            size="sm"
            onAuthRequired={onAuthRequired}
          />
        ) : (
          <View style={styles.plainSportBox}>
            <SportIcon
              sport={match.sport_type}
              size={22}
              color={ScoreBoardTheme.onSurface}
            />
          </View>
        )}

        {/* Teams */}
        <View style={styles.contentCol}>
          <View style={styles.teamRow}>
            <Text style={styles.teamName} numberOfLines={1}>
              {name0}
            </Text>
          </View>
          <View style={styles.teamRow}>
            <Text style={styles.teamName} numberOfLines={1}>
              {name1}
            </Text>
          </View>
        </View>

        <View style={styles.scoresGroup}>
          {setEntries.length > 0 && (
            <View style={styles.setsRow}>
              {setEntries.map((s, idx) => (
                <View key={idx} style={styles.setCol}>
                  <Text
                    style={[
                      styles.setScoreText,
                      (s.isCurrent || s.s0 > s.s1) && styles.setScoreHighlight,
                    ]}
                  >
                    {s.s0}
                  </Text>
                  <Text
                    style={[
                      styles.setScoreText,
                      (s.isCurrent || s.s1 > s.s0) && styles.setScoreHighlight,
                    ]}
                  >
                    {s.s1}
                  </Text>
                </View>
              ))}
            </View>
          )}
          <View style={styles.scoresCol}>
            <Text style={[styles.scoreText, isScheduled && styles.scoreTextMuted]}>{score0}</Text>
            <Text style={[styles.scoreText, isScheduled && styles.scoreTextMuted]}>{score1}</Text>
          </View>
        </View>

        {rightActions && <View style={styles.rightActionsWrap}>{rightActions}</View>}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "column",
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    experimental_backgroundImage:
      "linear-gradient(180deg, rgba(255, 255, 255, 0.045) 0%, rgba(255, 255, 255, 0) 68%)",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    overflow: "hidden",
    marginBottom: 6,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 8,
    paddingBottom: 4,
    paddingHorizontal: 12,
  },
  metaRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
  },
  metaOwnerCap: {
    maxWidth: "38%",
  },
  metaCityCap: {
    maxWidth: "42%",
  },
  metaCountryCap: {
    maxWidth: "34%",
    flexShrink: 0,
  },
  metaSep: {
    fontSize: 11,
    color: ScoreBoardTheme.textMuted,
    flexShrink: 0,
  },
  mainRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 4,
    paddingBottom: 10,
    paddingHorizontal: 12,
  },
  containerGrouped: {
    backgroundColor: "transparent",
    borderRadius: 0,
    borderWidth: 0,
    marginBottom: 0,
  },
  plainSportBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#161a24",
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  contentCol: {
    flex: 1,
    gap: 4,
    minWidth: 0,
  },
  teamRow: {
    height: 18,
    flexDirection: "row",
    alignItems: "center",
  },
  teamName: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurface,
  },
  metaText: {
    flexShrink: 1,
    fontSize: 11,
    color: ScoreBoardTheme.textMuted,
  },
  statusCol: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 4,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#f43f5e",
  },
  statusText: {
    fontSize: 11,
    fontWeight: "500",
    color: ScoreBoardTheme.textMuted,
  },
  statusTextLive: {
    color: ScoreBoardTheme.onSurface,
    fontWeight: "600",
  },
  scoresGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  setsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  setCol: {
    alignItems: "center",
    gap: 4,
    minWidth: 14,
  },
  setScoreText: {
    fontFamily: "Digital7Mono",
    fontSize: 13,
    height: 18,
    lineHeight: 18,
    color: ScoreBoardTheme.textMuted,
    fontVariant: ["tabular-nums"],
  },
  setScoreHighlight: {
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  scoresCol: {
    alignItems: "flex-end",
    gap: 4,
    minWidth: 24,
    paddingLeft: 8,
    borderLeftWidth: 1,
    borderLeftColor: ScoreBoardTheme.borderSubtle,
  },
  scoreText: {
    fontFamily: "Digital7Mono",
    fontSize: 18,
    height: 18,
    lineHeight: 18,
    color: ScoreBoardTheme.onSurface,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
  scoreTextMuted: {
    color: ScoreBoardTheme.textMuted,
  },
  rightActionsWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginLeft: 4,
  },
});
