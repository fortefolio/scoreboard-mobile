import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from "react-native";
import { supabase } from "@/lib/supabase/client";
import { useLanguage } from "@/lib/i18n";
import { ScoreBoardTheme } from "@/constants/theme";

export interface TeamSpiritScores {
  rules: number;
  fouls: number;
  fair: number;
  attitude: number;
  communication: number;
}

export interface MatchSpiritData {
  home?: Partial<TeamSpiritScores>;
  away?: Partial<TeamSpiritScores>;
}

const SPIRIT_CATEGORIES: Array<{
  key: keyof TeamSpiritScores;
  en: string;
  pt: string;
}> = [
  { key: "rules", en: "Rules Knowledge", pt: "Conhecimento das Regras" },
  { key: "fouls", en: "Fouls & Contact", pt: "Faltas e Contacto" },
  { key: "fair", en: "Fair-Mindedness", pt: "Desportivismo" },
  { key: "attitude", en: "Positive Attitude", pt: "Atitude Positiva" },
  { key: "communication", en: "Communication", pt: "Comunicação" },
];

function normalizeSpirit(raw?: Partial<TeamSpiritScores>): TeamSpiritScores {
  const clamp = (val: unknown) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return 2;
    return Math.min(4, Math.max(0, Math.round(n)));
  };
  return {
    rules: clamp(raw?.rules),
    fouls: clamp(raw?.fouls),
    fair: clamp(raw?.fair),
    attitude: clamp(raw?.attitude),
    communication: clamp(raw?.communication),
  };
}

function totalSpirit(s: TeamSpiritScores): number {
  return s.rules + s.fouls + s.fair + s.attitude + s.communication;
}

export interface SpiritScoreCardProps {
  matchId: string;
  matchScores: Record<string, any> | null | undefined;
  teamNames: [string, string];
  canEdit: boolean;
  onSaved?: (nextScores: Record<string, any>) => void;
}

export function SpiritScoreCard({
  matchId,
  matchScores,
  teamNames,
  canEdit,
  onSaved,
}: SpiritScoreCardProps) {
  const { locale } = useLanguage();
  const isPt = locale === "pt";

  const initialSpirit = (matchScores?.spirit || {}) as MatchSpiritData;
  const [homeSpirit, setHomeSpirit] = useState<TeamSpiritScores>(() =>
    normalizeSpirit(initialSpirit.home)
  );
  const [awaySpirit, setAwaySpirit] = useState<TeamSpiritScores>(() =>
    normalizeSpirit(initialSpirit.away)
  );
  const [activeSide, setActiveSide] = useState<"home" | "away">("home");
  const [saving, setSaving] = useState(false);

  const hasSavedSpirit = Boolean(matchScores?.spirit?.home || matchScores?.spirit?.away);
  if (!canEdit && !hasSavedSpirit) return null;

  const current = activeSide === "home" ? homeSpirit : awaySpirit;
  const setScore = (key: keyof TeamSpiritScores, value: number) => {
    if (!canEdit) return;
    if (activeSide === "home") {
      setHomeSpirit((prev) => ({ ...prev, [key]: value }));
    } else {
      setAwaySpirit((prev) => ({ ...prev, [key]: value }));
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const nextScores = {
        ...(matchScores || {}),
        spirit: {
          home: homeSpirit,
          away: awaySpirit,
        },
      };
      const { error } = await supabase
        .from("matches")
        .update({
          scores: nextScores,
          updated_at: new Date().toISOString(),
        })
        .eq("id", matchId);
      if (error) {
        Alert.alert(
          isPt ? "Erro" : "Error",
          error.message || (isPt ? "Erro ao guardar." : "Failed to save spirit score.")
        );
        return;
      }
      onSaved?.(nextScores);
    } finally {
      setSaving(false);
    }
  };

  const homeTotal = totalSpirit(homeSpirit);
  const awayTotal = totalSpirit(awaySpirit);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>Spirit of the Game</Text>
          <Text style={styles.subtitle}>
            {isPt
              ? "Classificação pós-jogo (0–4 por categoria · máx. 20)"
              : "Post-match rating (0–4 per category · max 20)"}
          </Text>
        </View>
        <View style={styles.totalsRow}>
          <View style={styles.totalPill}>
            <Text style={styles.totalText}>{homeTotal}/20</Text>
          </View>
          <Text style={styles.dot}>·</Text>
          <View style={styles.totalPill}>
            <Text style={styles.totalText}>{awayTotal}/20</Text>
          </View>
        </View>
      </View>

      <View style={styles.tabs}>
        {(["home", "away"] as const).map((side, idx) => {
          const isActive = activeSide === side;
          return (
            <TouchableOpacity
              key={side}
              style={[styles.tabBtn, isActive && styles.tabBtnActive]}
              onPress={() => setActiveSide(side)}
              accessibilityRole="button"
              accessibilityLabel={`${teamNames[idx]} (${side === "home" ? homeTotal : awayTotal})`}
            >
              <Text
                numberOfLines={1}
                style={[styles.tabText, isActive && styles.tabTextActive]}
              >
                {teamNames[idx]} ({side === "home" ? homeTotal : awayTotal})
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.helperText}>
        {isPt
          ? `Classificação para ${teamNames[activeSide === "home" ? 0 : 1]} (atribuída por ${teamNames[activeSide === "home" ? 1 : 0]})`
          : `Rating for ${teamNames[activeSide === "home" ? 0 : 1]} (given by ${teamNames[activeSide === "home" ? 1 : 0]})`}
      </Text>

      <View style={styles.list}>
        {SPIRIT_CATEGORIES.map((cat, idx) => (
          <View
            key={cat.key}
            style={[
              styles.row,
              idx === SPIRIT_CATEGORIES.length - 1 && styles.rowLast,
            ]}
          >
            <Text numberOfLines={1} style={styles.catLabel}>
              {isPt ? cat.pt : cat.en}
            </Text>
            <View style={styles.scoreBtns}>
              {[0, 1, 2, 3, 4].map((val) => {
                const selected = current[cat.key] === val;
                return (
                  <TouchableOpacity
                    key={val}
                    disabled={!canEdit}
                    onPress={() => setScore(cat.key, val)}
                    style={[styles.scoreBtn, selected && styles.scoreBtnActive]}
                    accessibilityRole="button"
                    accessibilityLabel={`${cat.en}: ${val}`}
                  >
                    <Text
                      style={[
                        styles.scoreBtnText,
                        selected && styles.scoreBtnTextActive,
                      ]}
                    >
                      {val}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ))}
      </View>

      {canEdit && (
        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
            onPress={handleSave}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel={isPt ? "Guardar Spirit" : "Save Spirit"}
          >
            {saving ? (
              <ActivityIndicator size="small" color={ScoreBoardTheme.background} />
            ) : (
              <Text style={styles.saveBtnText}>
                {isPt ? "Guardar Spirit" : "Save Spirit"}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    padding: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 12,
  },
  headerText: {
    flex: 1,
  },
  title: {
    color: ScoreBoardTheme.onSurface,
    fontSize: 15,
    fontWeight: "600",
  },
  subtitle: {
    color: ScoreBoardTheme.onSurfaceVariant,
    fontSize: 11,
    marginTop: 2,
  },
  totalsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  totalPill: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  totalText: {
    color: ScoreBoardTheme.onSurface,
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  dot: {
    color: ScoreBoardTheme.onSurfaceVariant,
    fontSize: 12,
  },
  tabs: {
    flexDirection: "row",
    backgroundColor: ScoreBoardTheme.surfaceContainerLow,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    padding: 4,
    gap: 4,
    marginBottom: 8,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    alignItems: "center",
  },
  tabBtnActive: {
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  tabText: {
    color: ScoreBoardTheme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "500",
  },
  tabTextActive: {
    color: ScoreBoardTheme.onSurface,
    fontWeight: "600",
  },
  helperText: {
    color: ScoreBoardTheme.onSurfaceVariant,
    fontSize: 11,
    marginBottom: 10,
  },
  list: {
    gap: 2,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: ScoreBoardTheme.borderSubtle,
    gap: 8,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  catLabel: {
    color: ScoreBoardTheme.onSurface,
    fontSize: 12,
    flex: 1,
  },
  scoreBtns: {
    flexDirection: "row",
    gap: 4,
  },
  scoreBtn: {
    width: 30,
    height: 30,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    backgroundColor: ScoreBoardTheme.surfaceContainerLow,
    alignItems: "center",
    justifyContent: "center",
  },
  scoreBtnActive: {
    backgroundColor: ScoreBoardTheme.onSurface,
    borderColor: ScoreBoardTheme.onSurface,
  },
  scoreBtnText: {
    color: ScoreBoardTheme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  scoreBtnTextActive: {
    color: ScoreBoardTheme.background,
  },
  footer: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: ScoreBoardTheme.borderSubtle,
  },
  saveBtn: {
    backgroundColor: ScoreBoardTheme.onSurface,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 9,
    minWidth: 110,
    alignItems: "center",
  },
  saveBtnDisabled: {
    opacity: 0.5,
  },
  saveBtnText: {
    color: ScoreBoardTheme.background,
    fontSize: 13,
    fontWeight: "600",
  },
});
