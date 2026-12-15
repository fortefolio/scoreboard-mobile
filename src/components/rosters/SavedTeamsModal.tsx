import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "@/lib/supabase/client";
import { ScoreBoardTheme } from "@/constants/theme";
import {
  formatSavedTeamPlayersText,
  parseSavedTeamPlayersText,
  type SavedTeam,
} from "@/lib/rosters/savedTeams";

interface SavedTeamsModalProps {
  visible: boolean;
  onClose: () => void;
  userId: string;
  locale: string;
  onSelectTeam?: (team: SavedTeam) => void;
  onTeamsUpdated?: (teams: SavedTeam[]) => void;
}

export function SavedTeamsModal({
  visible,
  onClose,
  userId,
  locale,
  onSelectTeam,
  onTeamsUpdated,
}: SavedTeamsModalProps) {
  const isPt = locale === "pt";
  const [teams, setTeams] = useState<SavedTeam[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [playersText, setPlayersText] = useState("");
  const [saving, setSaving] = useState(false);

  const loadTeams = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("saved_teams")
        .select("*")
        .eq("owner_id", userId)
        .order("updated_at", { ascending: false });

      if (!error && Array.isArray(data)) {
        const normalized = data as SavedTeam[];
        setTeams(normalized);
        onTeamsUpdated?.(normalized);
      }
    } finally {
      setLoading(false);
    }
  }, [userId, onTeamsUpdated]);

  useEffect(() => {
    if (visible && userId) {
      loadTeams();
    }
  }, [visible, userId, loadTeams]);

  const resetEditor = () => {
    setEditingId(null);
    setName("");
    setPlayersText("");
  };

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert(isPt ? "Erro" : "Error", isPt ? "Introduz o nome da equipa." : "Enter a team name.");
      return;
    }

    const players = parseSavedTeamPlayersText(playersText);
    setSaving(true);
    try {
      if (editingId) {
        const { error } = await supabase
          .from("saved_teams")
          .update({
            name: trimmed,
            players,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingId)
          .eq("owner_id", userId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("saved_teams").insert({
          owner_id: userId,
          name: trimmed,
          players,
        });
        if (error) throw error;
      }
      resetEditor();
      await loadTeams();
    } catch (err: any) {
      Alert.alert(isPt ? "Erro" : "Error", err?.message || "Failed to save team");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase
      .from("saved_teams")
      .delete()
      .eq("id", id)
      .eq("owner_id", userId);
    if (error) {
      Alert.alert(isPt ? "Erro" : "Error", error.message);
      return;
    }
    if (editingId === id) resetEditor();
    await loadTeams();
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {isPt ? "Equipas Guardadas" : "Saved Teams"}
            </Text>
            <TouchableOpacity
              onPress={() => {
                resetEditor();
                onClose();
              }}
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={22} color="#94a3b8" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View style={styles.editorBox}>
              <Text style={styles.sectionLabel}>
                {editingId
                  ? isPt ? "Editar Equipa" : "Edit Team"
                  : isPt ? "Nova Equipa" : "New Saved Team"}
              </Text>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder={isPt ? "Nome da equipa" : "Team name"}
                placeholderTextColor="#64748b"
                maxLength={80}
              />
              <TextInput
                style={[styles.input, { minHeight: 74, textAlignVertical: "top" }]}
                value={playersText}
                onChangeText={setPlayersText}
                placeholder={"10, João Neves\n27, Rafa Silva"}
                placeholderTextColor="#64748b"
                multiline
              />
              <View style={styles.editorActions}>
                {editingId && (
                  <TouchableOpacity onPress={resetEditor} style={styles.cancelBtn}>
                    <Text style={styles.cancelBtnText}>{isPt ? "Cancelar" : "Cancel"}</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  onPress={handleSave}
                  disabled={saving}
                  style={[styles.saveBtn, saving && { opacity: 0.5 }]}
                >
                  {saving ? (
                    <ActivityIndicator color={ScoreBoardTheme.surfaceContainerLowest} />
                  ) : (
                    <Text style={styles.saveBtnText}>
                      {editingId
                        ? isPt ? "Atualizar" : "Update"
                        : isPt ? "Guardar" : "Save Team"}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>

            <Text style={styles.listHeading}>
              {isPt ? "As Tuas Equipas" : "Your Saved Teams"} ({teams.length})
            </Text>

            {loading ? (
              <ActivityIndicator color={ScoreBoardTheme.onSurface} style={{ marginVertical: 20 }} />
            ) : teams.length === 0 ? (
              <Text style={styles.emptyText}>
                {isPt ? "Ainda não tens equipas guardadas." : "No saved teams yet."}
              </Text>
            ) : (
              <View style={styles.listBox}>
                {teams.map((team) => (
                  <View key={team.id} style={styles.teamRow}>
                    <TouchableOpacity
                      style={{ flex: 1 }}
                      disabled={!onSelectTeam}
                      onPress={() => {
                        onSelectTeam?.(team);
                        onClose();
                      }}
                    >
                      <Text style={styles.teamName} numberOfLines={1}>
                        {team.name}
                      </Text>
                      <Text style={styles.teamMeta}>
                        {team.players?.length || 0} {isPt ? "jogadores" : "players"}
                        {onSelectTeam ? (isPt ? " · Tocar para usar" : " · Tap to pick") : ""}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => {
                        setEditingId(team.id);
                        setName(team.name);
                        setPlayersText(formatSavedTeamPlayersText(team.players || []));
                      }}
                      style={styles.iconBtn}
                    >
                      <Ionicons name="create-outline" size={16} color={ScoreBoardTheme.onSurfaceVariant} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleDelete(team.id)}
                      style={styles.iconBtn}
                    >
                      <Ionicons name="trash-outline" size={16} color="#ef4444" />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.75)",
    justifyContent: "center",
    padding: 18,
  },
  card: {
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    padding: 18,
    maxHeight: "88%",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  title: {
    color: ScoreBoardTheme.onSurface,
    fontSize: 18,
    fontWeight: "700",
  },
  closeBtn: {
    padding: 4,
  },
  editorBox: {
    backgroundColor: ScoreBoardTheme.surfaceContainerLow,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    padding: 12,
    gap: 10,
    marginBottom: 16,
  },
  sectionLabel: {
    color: ScoreBoardTheme.onSurface,
    fontSize: 12,
    fontWeight: "700",
  },
  input: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: ScoreBoardTheme.onSurface,
    fontSize: 13,
  },
  editorActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
  },
  cancelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    justifyContent: "center",
  },
  cancelBtnText: {
    color: ScoreBoardTheme.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  saveBtn: {
    backgroundColor: ScoreBoardTheme.onSurface,
    borderRadius: 9,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  saveBtnText: {
    color: ScoreBoardTheme.surfaceContainerLowest,
    fontSize: 12,
    fontWeight: "700",
  },
  listHeading: {
    color: ScoreBoardTheme.textMuted,
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    marginBottom: 8,
  },
  emptyText: {
    color: ScoreBoardTheme.textMuted,
    fontSize: 13,
    textAlign: "center",
    paddingVertical: 18,
  },
  listBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    backgroundColor: ScoreBoardTheme.surfaceContainerLow,
    overflow: "hidden",
  },
  teamRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: ScoreBoardTheme.borderSubtle,
  },
  teamName: {
    color: ScoreBoardTheme.onSurface,
    fontSize: 14,
    fontWeight: "600",
  },
  teamMeta: {
    color: ScoreBoardTheme.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  iconBtn: {
    padding: 6,
  },
});
