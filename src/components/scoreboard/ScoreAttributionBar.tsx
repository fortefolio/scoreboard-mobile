import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Modal,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "@/lib/supabase/client";
import { useLanguage } from "@/lib/i18n";
import { ScoreBoardTheme } from "@/constants/theme";
import {
  formatRosterPlayerLabel,
  sanitizePlayerName,
  supportsAssists,
  type RosterPlayer,
} from "@/lib/rosters/roster";

export interface PendingAttribution {
  idempotencyKey: string;
  side: "home" | "away";
  label: string;
}

interface ScoreAttributionBarProps {
  matchId: string;
  sportType?: string | null;
  pending: PendingAttribution | null;
  players: RosterPlayer[];
  onDismiss: () => void;
  onPlayerAdded?: (side: "home" | "away", player: RosterPlayer) => void;
}

export function ScoreAttributionBar({
  matchId,
  sportType,
  pending,
  players,
  onDismiss,
  onPlayerAdded,
}: ScoreAttributionBarProps) {
  const { locale } = useLanguage();
  const isPt = locale === "pt";
  const allowAssists = supportsAssists(sportType);

  const [scorerName, setScorerName] = useState("");
  const [assistName, setAssistName] = useState("");
  const [customInput, setCustomInput] = useState("");
  const [pickingAssist, setPickingAssist] = useState(false);

  useEffect(() => {
    setScorerName("");
    setAssistName("");
    setCustomInput("");
    setPickingAssist(false);
  }, [pending?.idempotencyKey]);

  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => {
      onDismiss();
    }, 12000);
    return () => clearTimeout(timer);
  }, [pending, onDismiss]);

  if (!pending) return null;

  const commitAttribution = async (scorer: string, assist?: string) => {
    const cleanScorer = sanitizePlayerName(scorer);
    const cleanAssist = assist ? sanitizePlayerName(assist) : "";
    if (!cleanScorer && !cleanAssist) {
      onDismiss();
      return;
    }

    const payload: Record<string, string> = {};
    if (cleanScorer) payload.scorer_name = cleanScorer;
    if (cleanAssist) payload.assist_name = cleanAssist;

    onDismiss();
    await supabase.rpc("update_match_event_attribution", {
      p_match_id: matchId,
      p_idempotency_key: pending.idempotencyKey,
      p_attribution: payload,
    });
  };

  const handleSelectPlayer = (player: RosterPlayer) => {
    if (pickingAssist) {
      setAssistName(player.name);
      void commitAttribution(scorerName, player.name);
      return;
    }
    setScorerName(player.name);
    if (allowAssists) {
      setPickingAssist(true);
    } else {
      void commitAttribution(player.name);
    }
  };

  const handleCustomSubmit = () => {
    const clean = sanitizePlayerName(customInput);
    if (!clean) return;
    setCustomInput("");
    if (pickingAssist) {
      void commitAttribution(scorerName, clean);
      return;
    }
    onPlayerAdded?.(pending.side, {
      id: `p-${clean.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12) || "player"}`,
      name: clean,
    });
    setScorerName(clean);
    if (allowAssists) {
      setPickingAssist(true);
    } else {
      void commitAttribution(clean);
    }
  };

  return (
    <View style={styles.bar}>
      <View style={styles.barHeader}>
        <Text style={styles.barTitle} numberOfLines={1}>
          {pending.label} —{" "}
          {pickingAssist
            ? isPt
              ? "Assistência?"
              : "Assist?"
            : isPt
            ? "Quem marcou?"
            : "Who scored?"}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {pickingAssist && (
            <TouchableOpacity onPress={() => void commitAttribution(scorerName)}>
              <Text style={styles.saveNow}>{isPt ? "Guardar sem assist." : "Save"}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={onDismiss}>
            <Ionicons name="close" size={18} color={ScoreBoardTheme.textMuted} />
          </TouchableOpacity>
        </View>
      </View>

      {players.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 6 }}>
          <View style={styles.chipRow}>
            {players.map((p, idx) => (
              <TouchableOpacity
                key={`${p.name}-${idx}`}
                onPress={() => handleSelectPlayer(p)}
                style={styles.playerChip}
              >
                <Text style={styles.playerChipText}>{formatRosterPlayerLabel(p)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      )}

      <View style={styles.customRow}>
        <TextInput
          value={customInput}
          onChangeText={setCustomInput}
          placeholder={
            pickingAssist
              ? isPt
                ? "Nome da assistência..."
                : "Assist player name..."
              : isPt
              ? "Ou escreve o nome..."
              : "Or type player name..."
          }
          placeholderTextColor={ScoreBoardTheme.textMuted}
          style={styles.customInput}
          onSubmitEditing={handleCustomSubmit}
          returnKeyType="done"
        />
        <TouchableOpacity onPress={handleCustomSubmit} style={styles.okBtn}>
          <Text style={styles.okBtnText}>OK</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

interface SubstitutionModalProps {
  visible: boolean;
  onClose: () => void;
  teamNames: [string, string];
  rosters: [RosterPlayer[], RosterPlayer[]];
  onSubmit: (side: "home" | "away", playerOut: string, playerIn: string) => void;
}

export function SubstitutionModal({
  visible,
  onClose,
  teamNames,
  rosters,
  onSubmit,
}: SubstitutionModalProps) {
  const { locale } = useLanguage();
  const isPt = locale === "pt";

  const [side, setSide] = useState<"home" | "away">("home");
  const [playerOut, setPlayerOut] = useState("");
  const [playerIn, setPlayerIn] = useState("");

  const activeRoster = side === "home" ? rosters[0] : rosters[1];

  const handleConfirm = () => {
    const cleanOut = sanitizePlayerName(playerOut);
    const cleanIn = sanitizePlayerName(playerIn);
    if (!cleanOut && !cleanIn) return;
    onSubmit(side, cleanOut, cleanIn);
    setPlayerOut("");
    setPlayerIn("");
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalCard}>
          <View style={styles.barHeader}>
            <Text style={styles.modalTitle}>
              {isPt ? "Substituição" : "Substitution"}
            </Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={20} color={ScoreBoardTheme.textMuted} />
            </TouchableOpacity>
          </View>

          <View style={styles.teamTabs}>
            {(["home", "away"] as const).map((s, idx) => (
              <TouchableOpacity
                key={s}
                onPress={() => setSide(s)}
                style={[styles.teamTab, side === s && styles.teamTabActive]}
              >
                <Text
                  numberOfLines={1}
                  style={[styles.teamTabText, side === s && styles.teamTabTextActive]}
                >
                  {teamNames[idx] || (idx === 0 ? "Home" : "Away")}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.fieldLabel}>{isPt ? "Sai (Out)" : "Player Out"}</Text>
          <TextInput
            value={playerOut}
            onChangeText={setPlayerOut}
            placeholder={isPt ? "Nome ou número..." : "Name or number..."}
            placeholderTextColor={ScoreBoardTheme.textMuted}
            style={styles.modalInput}
          />
          {activeRoster.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
              <View style={styles.chipRow}>
                {activeRoster.map((p, idx) => (
                  <TouchableOpacity
                    key={`out-${p.name}-${idx}`}
                    onPress={() => setPlayerOut(p.name)}
                    style={styles.playerChip}
                  >
                    <Text style={styles.playerChipText}>{formatRosterPlayerLabel(p)}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
          )}

          <Text style={styles.fieldLabel}>{isPt ? "Entra (In)" : "Player In"}</Text>
          <TextInput
            value={playerIn}
            onChangeText={setPlayerIn}
            placeholder={isPt ? "Nome ou número..." : "Name or number..."}
            placeholderTextColor={ScoreBoardTheme.textMuted}
            style={styles.modalInput}
          />
          {activeRoster.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              <View style={styles.chipRow}>
                {activeRoster.map((p, idx) => (
                  <TouchableOpacity
                    key={`in-${p.name}-${idx}`}
                    onPress={() => setPlayerIn(p.name)}
                    style={styles.playerChip}
                  >
                    <Text style={styles.playerChipText}>{formatRosterPlayerLabel(p)}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
          )}

          <View style={styles.teamTabs}>
            <TouchableOpacity onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelText}>{isPt ? "Cancelar" : "Cancel"}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleConfirm} style={styles.confirmBtn}>
              <Text style={styles.confirmText}>
                {isPt ? "Registar Sub" : "Log Sub"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  bar: {
    marginTop: 10,
    marginBottom: 4,
    padding: 12,
    borderRadius: 14,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  barHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  barTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: ScoreBoardTheme.onSurface,
    flex: 1,
  },
  saveNow: {
    fontSize: 12,
    fontWeight: "700",
    color: "#34d399",
  },
  chipRow: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
  },
  playerChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  playerChipText: {
    fontSize: 12,
    color: ScoreBoardTheme.onSurface,
    fontWeight: "500",
  },
  customRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 6,
  },
  customInput: {
    flex: 1,
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    color: ScoreBoardTheme.onSurface,
    fontSize: 13,
  },
  okBtn: {
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: 8,
    backgroundColor: "#10b981",
  },
  okBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#ffffff",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.75)",
    justifyContent: "center",
    padding: 18,
  },
  modalCard: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: ScoreBoardTheme.onSurface,
  },
  teamTabs: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
    marginBottom: 10,
  },
  teamTab: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    alignItems: "center",
  },
  teamTabActive: {
    borderColor: ScoreBoardTheme.onSurface,
    backgroundColor: ScoreBoardTheme.surfaceContainer,
  },
  teamTabText: {
    fontSize: 13,
    fontWeight: "600",
    color: ScoreBoardTheme.textMuted,
  },
  teamTabTextActive: {
    color: ScoreBoardTheme.onSurface,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurfaceVariant,
    marginBottom: 4,
  },
  modalInput: {
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: ScoreBoardTheme.onSurface,
    fontSize: 13,
    marginBottom: 8,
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
  confirmBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: "#10b981",
    alignItems: "center",
  },
  confirmText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#ffffff",
  },
});
