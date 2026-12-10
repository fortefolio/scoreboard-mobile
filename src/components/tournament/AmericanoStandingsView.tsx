import React, { useMemo, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ScoreBoardTheme } from "@/constants/theme";
import { useLanguage } from "@/lib/i18n";
import { supabase } from "@/lib/supabase/client";
import { computeIndividualStandings } from "@/lib/tournaments/americano";

interface AmericanoStandingsViewProps {
  tournamentId: string;
  formatType: "americano" | "mexicano";
  participants: Array<{ id?: string; name: string }>;
  matches: any[];
  isOrganizer: boolean;
  onRoundGenerated?: () => void;
}

export function AmericanoStandingsView({
  tournamentId,
  formatType,
  participants,
  matches,
  isOrganizer,
  onRoundGenerated,
}: AmericanoStandingsViewProps) {
  const { locale } = useLanguage();
  const isPt = locale === "pt";
  const [generating, setGenerating] = useState(false);

  const standings = useMemo(
    () => computeIndividualStandings(participants, matches),
    [participants, matches]
  );

  const currentRound = useMemo(
    () => matches.reduce((max, m) => Math.max(max, Number(m.round_number || 0)), 0),
    [matches]
  );

  const canGenerateNext = useMemo(() => {
    if (formatType !== "mexicano" || currentRound === 0) return false;
    const roundMatches = matches.filter((m) => Number(m.round_number) === currentRound);
    return roundMatches.length > 0 && roundMatches.every((m) => m.status === "completed");
  }, [formatType, matches, currentRound]);

  const handleGenerateNextRound = async () => {
    setGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-mexicano-round", {
        body: { tournament_id: tournamentId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      onRoundGenerated?.();
    } catch (err: any) {
      Alert.alert(
        isPt ? "Erro" : "Error",
        err?.message || (isPt ? "Não foi possível gerar a próxima ronda." : "Failed to generate round.")
      );
    } finally {
      setGenerating(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>
            {formatType === "mexicano" ? "Padel Mexicano" : "Padel Americano"}
          </Text>
          <Text style={styles.subtitle}>
            {isPt
              ? "Classificação individual por pontos acumulados"
              : "Individual standings by total points"}
          </Text>
        </View>

        {isOrganizer && formatType === "mexicano" && currentRound > 0 && (
          <TouchableOpacity
            style={[styles.nextRoundBtn, (!canGenerateNext || generating) && { opacity: 0.45 }]}
            onPress={handleGenerateNextRound}
            disabled={!canGenerateNext || generating}
          >
            {generating ? (
              <ActivityIndicator size="small" color={ScoreBoardTheme.surfaceContainerLowest} />
            ) : (
              <>
                <Ionicons name="shuffle-outline" size={14} color={ScoreBoardTheme.surfaceContainerLowest} />
                <Text style={styles.nextRoundBtnText}>
                  {isPt ? `Ronda ${currentRound + 1}` : `Round ${currentRound + 1}`}
                </Text>
              </>
            )}
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.tableCard}>
        <View style={styles.tableHeader}>
          <Text style={[styles.th, { width: 28 }]}>#</Text>
          <Text style={[styles.th, { flex: 1 }]}>{isPt ? "Jogador" : "Player"}</Text>
          <Text style={[styles.th, styles.numCol]}>{isPt ? "J" : "P"}</Text>
          <Text style={[styles.th, styles.numCol]}>{isPt ? "V" : "W"}</Text>
          <Text style={[styles.th, styles.numCol]}>+/-</Text>
          <Text style={[styles.th, styles.ptsCol]}>Pts</Text>
        </View>

        {standings.map((row, idx) => (
          <View key={row.key} style={styles.tableRow}>
            <Text style={[styles.tdMuted, { width: 28 }]}>{idx + 1}</Text>
            <Text style={[styles.tdName, { flex: 1 }]} numberOfLines={1}>
              {row.name}
            </Text>
            <Text style={[styles.tdNum, styles.numCol]}>{row.played}</Text>
            <Text style={[styles.tdNum, styles.numCol]}>{row.wins}</Text>
            <Text style={[styles.tdNum, styles.numCol]}>
              {row.diff > 0 ? `+${row.diff}` : row.diff}
            </Text>
            <Text style={[styles.tdPts, styles.ptsCol]}>{row.points}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  headerCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  title: { fontSize: 15, fontWeight: "700", color: ScoreBoardTheme.onSurface },
  subtitle: { fontSize: 12, color: ScoreBoardTheme.textMuted, marginTop: 2 },
  nextRoundBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: ScoreBoardTheme.onSurface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  nextRoundBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: ScoreBoardTheme.surfaceContainerLowest,
  },
  tableCard: {
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    overflow: "hidden",
  },
  tableHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: ScoreBoardTheme.surfaceContainerLow,
    borderBottomWidth: 1,
    borderBottomColor: ScoreBoardTheme.borderSubtle,
  },
  th: { fontSize: 11, fontWeight: "600", color: ScoreBoardTheme.textMuted, textTransform: "uppercase" },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: ScoreBoardTheme.borderSubtle,
  },
  numCol: { width: 34, textAlign: "center" },
  ptsCol: { width: 42, textAlign: "right" },
  tdMuted: { fontSize: 12, color: ScoreBoardTheme.textMuted },
  tdName: { fontSize: 13, fontWeight: "600", color: ScoreBoardTheme.onSurface, paddingRight: 8 },
  tdNum: { fontSize: 12, color: ScoreBoardTheme.onSurfaceVariant },
  tdPts: { fontSize: 13, fontWeight: "700", color: ScoreBoardTheme.onSurface },
});
