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
import * as DocumentPicker from "expo-document-picker";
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
  const { t } = useLanguage();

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

  const handleImportFile = async () => {
    const targetTeam = activeTeam;
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["text/csv", "text/plain", "text/comma-separated-values", "*/*"],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (typeof asset.size === "number" && asset.size > 100 * 1024) {
        Alert.alert(t("twoFactor.errorTitle"), t("rosterModal.fileTooLarge"));
        return;
      }
      const res = await fetch(asset.uri);
      const rawText = await res.text();
      const content = rawText.replace(/^\uFEFF/, "");
      setTextByTeam((prev) =>
        targetTeam === 0 ? [content, prev[1]] : [prev[0], content]
      );
    } catch {
      Alert.alert(t("twoFactor.errorTitle"), t("rosterModal.readFailed"));
    }
  };

  const handleSave = async () => {
    const initialSerialized: [string, string] = [
      serializeRosterPlayers(initialRosters[0] || []),
      serializeRosterPlayers(initialRosters[1] || []),
    ];
    const teamsToSave: (0 | 1)[] = [];
    for (const idx of [0, 1] as const) {
      if (textByTeam[idx].trim() !== initialSerialized[idx].trim()) {
        teamsToSave.push(idx);
      }
    }
    if (teamsToSave.length === 0) {
      teamsToSave.push(activeTeam);
    }

    setSaving(true);
    try {
      for (const idx of teamsToSave) {
        const players = parseBulkRosterText(textByTeam[idx]);
        const { error } = await supabase.rpc("update_match_rosters", {
          p_match_id: matchId,
          p_team_index: idx,
          p_players: players,
        });
        if (error) {
          Alert.alert(t("twoFactor.errorTitle"), error.message);
          return;
        }
        onSaved?.(idx, players);
      }
      onClose();
    } catch (err: any) {
      Alert.alert(t("twoFactor.errorTitle"), err?.message || t("rosterModal.saveFailed"));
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
                {t("rosterModal.title")}
              </Text>
              <Text style={styles.subtitle}>
                {t("rosterModal.pasteListHint", { max: MAX_ROSTER_PLAYERS })}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={ScoreBoardTheme.textMuted} />
            </TouchableOpacity>
          </View>

          <View style={styles.tabs}>
            {([0, 1] as const).map((idx) => {
              const count = parseBulkRosterText(textByTeam[idx]).length;
              const baseLabel = teamNames[idx] || (idx === 0 ? "Home" : "Away");
              return (
                <TouchableOpacity
                  key={idx}
                  onPress={() => setActiveTeam(idx)}
                  style={[styles.tab, activeTeam === idx && styles.tabActive]}
                >
                  <Text
                    numberOfLines={1}
                    style={[styles.tabText, activeTeam === idx && styles.tabTextActive]}
                  >
                    {count > 0 ? `${baseLabel} (${count})` : baseLabel}
                  </Text>
                </TouchableOpacity>
              );
            })}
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
              {t("savedTeams.playerMany")}
            </Text>
            <TouchableOpacity
              testID="roster-import-btn"
              onPress={handleImportFile}
              style={styles.importBtn}
            >
              <Ionicons name="document-text-outline" size={14} color={ScoreBoardTheme.onSurfaceVariant} />
              <Text style={styles.importBtnText}>{t("rosterModal.importBtn")}</Text>
            </TouchableOpacity>
          </View>

          {parsedPreview.length > 0 && (
            <ScrollView style={{ maxHeight: 140, marginBottom: 10 }}>
              <View style={{ borderRadius: 10, borderWidth: 1, borderColor: ScoreBoardTheme.borderSubtle, overflow: "hidden" }}>
                {parsedPreview.map((p, idx) => {
                  const isSub = p.role === "sub";
                  return (
                    <View
                      key={`${p.name}-${idx}`}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                        backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
                        borderTopWidth: idx > 0 ? 1 : 0,
                        borderTopColor: ScoreBoardTheme.borderSubtle,
                      }}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
                        <Text style={{ width: 28, fontSize: 11, color: ScoreBoardTheme.textMuted }}>
                          {p.number !== undefined ? `#${p.number}` : "–"}
                        </Text>
                        <Text style={{ fontSize: 12, color: ScoreBoardTheme.onSurface, flex: 1 }} numberOfLines={1}>
                          {p.name}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => {
                          const updated = parsedPreview.map((item, i) =>
                            i === idx
                              ? { ...item, role: (isSub ? "starter" : "sub") as "starter" | "sub" }
                              : item
                          );
                          const serialized = serializeRosterPlayers(updated);
                          setTextByTeam((prev) =>
                            activeTeam === 0 ? [serialized, prev[1]] : [prev[0], serialized]
                          );
                        }}
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          borderRadius: 6,
                          borderWidth: 1,
                          borderColor: isSub ? ScoreBoardTheme.borderSubtle : ScoreBoardTheme.onSurfaceVariant,
                          backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
                        }}
                      >
                        <Text style={{ fontSize: 11, color: isSub ? ScoreBoardTheme.textMuted : ScoreBoardTheme.onSurface }}>
                          {isSub ? t("rosterModal.sub") : t("rosterModal.starter")}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          )}

          <View style={styles.actions}>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.cancelBtn, saving && { opacity: 0.5 }]}
              disabled={saving}
            >
              <Text style={styles.cancelText}>{t("rosterModal.cancel")}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleSave}
              style={[styles.saveBtn, saving && { opacity: 0.6 }]}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator size="small" color={ScoreBoardTheme.surfaceDim} />
              ) : (
                <Text style={styles.saveText}>{t("rosterModal.saveBtn")}</Text>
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
    alignItems: "center",
    marginTop: 8,
    marginBottom: 8,
  },
  importBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  importBtnText: {
    fontSize: 12,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurfaceVariant,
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
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    alignItems: "center",
  },
  cancelText: {
    fontSize: 13,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  saveBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: ScoreBoardTheme.onSurface,
    alignItems: "center",
  },
  saveText: {
    fontSize: 13,
    fontWeight: "600",
    color: ScoreBoardTheme.surfaceDim,
  },
});
