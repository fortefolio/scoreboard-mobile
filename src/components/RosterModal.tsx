import React, { useEffect, useState } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "@/lib/supabase/client";
import { useLanguage } from "@/lib/i18n";
import { ScoreBoardTheme } from "@/constants/theme";
import {
  MAX_ROSTER_PLAYERS,
  formatRosterPlayerLabel,
  parseBulkRosterText,
  serializeRosterPlayers,
  type RosterPlayer,
} from "@/lib/rosters/roster";

interface RosterModalProps {
  visible: boolean;
  onClose: () => void;
  matchId: string;
  teamNames: [string, string];
  initialRosters: [RosterPlayer[], RosterPlayer[]];
  onSaved?: (teamIndex: 0 | 1, players: RosterPlayer[]) => void;
}

export function RosterModal({
  visible,
  onClose,
  matchId,
  teamNames,
  initialRosters,
  onSaved,
}: RosterModalProps) {
  const { locale } = useLanguage();
  const isPt = locale === "pt";

  const [activeTeam, setActiveTeam] = useState<0 | 1>(0);
  const [textByTeam, setTextByTeam] = useState<[string, string]>([
    serializeRosterPlayers(initialRosters[0] || []),
    serializeRosterPlayers(initialRosters[1] || []),
  ]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setTextByTeam([
        serializeRosterPlayers(initialRosters[0] || []),
        serializeRosterPlayers(initialRosters[1] || []),
      ]);
    }
  }, [visible, initialRosters]);

  const parsedPreview = parseBulkRosterText(textByTeam[activeTeam]);

  const handleSave = async () => {
    const players = parseBulkRosterText(textByTeam[activeTeam]);
    setSaving(true);
    try {
      const { error } = await supabase.rpc("update_match_rosters", {
        p_match_id: matchId,
        p_team_index: activeTeam,
        p_players: players,
      });
      if (error) {
        Alert.alert(isPt ? "Erro" : "Error", error.message);
        return;
      }
      onSaved?.(activeTeam, players);
      onClose();
    } catch (err: any) {
      Alert.alert(isPt ? "Erro" : "Error", err?.message || "Failed to save roster");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>
                {isPt ? "Plantéis das Equipas" : "Team Rosters"}
              </Text>
              <Text style={styles.subtitle}>
                {isPt
                  ? `Cola uma lista (um jogador por linha, ex: "10 Silva" ou "Silva"). Máx ${MAX_ROSTER_PLAYERS}.`
                  : `Paste one player per line (e.g. "10 Silva" or "Silva"). Max ${MAX_ROSTER_PLAYERS}.`}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={ScoreBoardTheme.textMuted} />
            </TouchableOpacity>
          </View>

          <View style={styles.tabs}>
            {([0, 1] as const).map((idx) => (
              <TouchableOpacity
                key={idx}
                onPress={() => setActiveTeam(idx)}
                style={[styles.tab, activeTeam === idx && styles.tabActive]}
              >
                <Text
                  numberOfLines={1}
                  style={[styles.tabText, activeTeam === idx && styles.tabTextActive]}
                >
                  {teamNames[idx] || (idx === 0 ? "Home" : "Away")}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TextInput
            value={textByTeam[activeTeam]}
            onChangeText={(val) =>
              setTextByTeam((prev) =>
                activeTeam === 0 ? [val, prev[1]] : [prev[0], val]
              )
            }
            placeholder={"10 Lionel\n7 Cristiano\nBruno"}
            placeholderTextColor={ScoreBoardTheme.textMuted}
            multiline
            numberOfLines={7}
            style={styles.textarea}
            autoCapitalize="words"
          />

          <View style={styles.previewRow}>
            <Text style={styles.previewLabel}>
              {parsedPreview.length}/{MAX_ROSTER_PLAYERS}{" "}
              {isPt ? "jogadores" : "players"}
            </Text>
          </View>

          {parsedPreview.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll}>
              <View style={styles.chipsWrap}>
                {parsedPreview.map((p, idx) => (
                  <View key={`${p.name}-${idx}`} style={styles.chip}>
                    <Text style={styles.chipText}>{formatRosterPlayerLabel(p)}</Text>
                  </View>
                ))}
              </View>
            </ScrollView>
          )}

          <View style={styles.actions}>
            <TouchableOpacity onPress={onClose} style={styles.cancelBtn} disabled={saving}>
              <Text style={styles.cancelText}>{isPt ? "Cancelar" : "Cancel"}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleSave} style={styles.saveBtn} disabled={saving}>
              {saving ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.saveText}>{isPt ? "Guardar Plantel" : "Save Roster"}</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.75)",
    justifyContent: "center",
    padding: 18,
  },
  card: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginBottom: 12,
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
    color: ScoreBoardTheme.onSurface,
  },
  subtitle: {
    fontSize: 12,
    color: ScoreBoardTheme.textMuted,
    marginTop: 2,
  },
  closeBtn: {
    padding: 4,
  },
  tabs: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 10,
  },
  tab: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    alignItems: "center",
  },
  tabActive: {
    borderColor: ScoreBoardTheme.onSurface,
    backgroundColor: ScoreBoardTheme.surfaceContainer,
  },
  tabText: {
    fontSize: 13,
    fontWeight: "600",
    color: ScoreBoardTheme.textMuted,
  },
  tabTextActive: {
    color: ScoreBoardTheme.onSurface,
  },
  textarea: {
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 10,
    padding: 12,
    color: ScoreBoardTheme.onSurface,
    fontSize: 13,
    minHeight: 130,
    textAlignVertical: "top",
  },
  previewRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
    marginBottom: 6,
  },
  previewLabel: {
    fontSize: 12,
    color: ScoreBoardTheme.textMuted,
  },
  chipsScroll: {
    maxHeight: 38,
    marginBottom: 10,
  },
  chipsWrap: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
  },
  chip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  chipText: {
    fontSize: 11,
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 6,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    alignItems: "center",
  },
  cancelText: {
    fontSize: 13,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  saveBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: "#10b981",
    alignItems: "center",
  },
  saveText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#ffffff",
  },
});
