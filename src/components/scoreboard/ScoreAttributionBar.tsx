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
  getVolleyballSetConstraints,
  sanitizePlayerName,
  splitRosterByRole,
  supportsAssists,
  type RosterPlayer,
  type SetSubstitutionEntry,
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
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [isInteracting, setIsInteracting] = useState(false);
  const [pickingAssist, setPickingAssist] = useState(false);

  useEffect(() => {
    setScorerName("");
    setAssistName("");
    setCustomInput("");
    setShowCustomInput(false);
    setIsInteracting(false);
    setPickingAssist(false);
  }, [pending?.idempotencyKey]);

  useEffect(() => {
    if (!pending || isInteracting || showCustomInput) return;
    const timer = setTimeout(() => {
      onDismiss();
    }, 9000);
    return () => clearTimeout(timer);
  }, [pending, pickingAssist, isInteracting, showCustomInput, onDismiss]);

  if (!pending) return null;

  const formatCompactChip = (player: RosterPlayer) => {
    const parts = player.name.trim().split(/\s+/);
    const shortName =
      player.name.length > 14 && parts.length > 1
        ? parts[parts.length - 1]
        : player.name;
    return player.number !== undefined ? `#${player.number} ${shortName}` : shortName;
  };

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

  const showingInput = players.length === 0 || showCustomInput;

  return (
    <View
      style={styles.bar}
      onTouchStart={() => setIsInteracting(true)}
      onTouchEnd={() => setIsInteracting(false)}
    >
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
              <Text style={styles.saveNow}>{isPt ? "Guardar" : "Save"}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={onDismiss}>
            <Ionicons name="close" size={18} color={ScoreBoardTheme.textMuted} />
          </TouchableOpacity>
        </View>
      </View>

      {!showingInput ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
          <View style={styles.chipRow}>
            <TouchableOpacity
              onPress={() => setShowCustomInput(true)}
              style={styles.playerChip}
            >
              <Text style={styles.playerChipText}>{isPt ? "+ Nome" : "+ Name"}</Text>
            </TouchableOpacity>
            {players.map((p, idx) => (
              <TouchableOpacity
                key={`${p.name}-${idx}`}
                onPress={() => handleSelectPlayer(p)}
                style={styles.playerChip}
              >
                <Text style={styles.playerChipText} numberOfLines={1}>
                  {formatCompactChip(p)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      ) : (
        <View style={styles.customRow}>
          {players.length > 0 && (
            <TouchableOpacity
              onPress={() => setShowCustomInput(false)}
              style={[styles.playerChip, { justifyContent: "center" }]}
            >
              <Text style={styles.playerChipText}>←</Text>
            </TouchableOpacity>
          )}
          <TextInput
            value={customInput}
            onChangeText={setCustomInput}
            onFocus={() => setIsInteracting(true)}
            onBlur={() => setIsInteracting(false)}
            placeholder={
              pickingAssist
                ? isPt
                  ? "Nome da assistência..."
                  : "Assist player name..."
                : players.length > 0
                ? isPt
                  ? "Ou escreve o nome..."
                  : "Or type player name..."
                : isPt
                ? "Nome do jogador..."
                : "Type player name..."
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
      )}
    </View>
  );
}

interface SubstitutionModalProps {
  visible: boolean;
  onClose: () => void;
  teamNames: [string, string];
  rosters: [RosterPlayer[], RosterPlayer[]];
  maxSubstitutions?: number | null;
  substitutionsUsed?: { home: number; away: number };
  volleyballSetSubs?: { home: SetSubstitutionEntry[]; away: SetSubstitutionEntry[] };
  onSubmit: (side: "home" | "away", playerOut: string, playerIn: string) => void;
}

export function SubstitutionModal({
  visible,
  onClose,
  teamNames,
  rosters,
  maxSubstitutions = null,
  substitutionsUsed,
  volleyballSetSubs,
  onSubmit,
}: SubstitutionModalProps) {
  const { locale } = useLanguage();
  const isPt = locale === "pt";

  const [side, setSide] = useState<"home" | "away">("home");
  const [step, setStep] = useState<"out" | "in">("out");
  const [playerOut, setPlayerOut] = useState("");
  const [playerIn, setPlayerIn] = useState("");
  const [showAllInStep, setShowAllInStep] = useState(false);
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customName, setCustomName] = useState("");
  const [lastLoggedPill, setLastLoggedPill] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setStep("out");
      setPlayerOut("");
      setPlayerIn("");
      setShowAllInStep(false);
      setShowCustomInput(false);
      setCustomName("");
      setLastLoggedPill(null);
    }
  }, [visible]);

  const activeRoster = side === "home" ? rosters[0] : rosters[1];
  const { starters, subs, hasRoles } = splitRosterByRole(activeRoster);
  const usedCount = side === "home" ? (substitutionsUsed?.home ?? 0) : (substitutionsUsed?.away ?? 0);
  const limitReached = typeof maxSubstitutions === "number" && maxSubstitutions > 0 && usedCount >= maxSubstitutions;
  const vbConstraints = volleyballSetSubs
    ? getVolleyballSetConstraints(volleyballSetSubs[side] || [])
    : null;
  const requiredReturnPlayer =
    step === "in" && vbConstraints
      ? vbConstraints.mustReplaceWith.get(playerOut.trim().toLowerCase())
      : undefined;

  const primaryList = !hasRoles
    ? activeRoster
    : step === "out"
    ? starters
    : subs;
  const baseList =
    requiredReturnPlayer || showAllInStep || primaryList.length === 0
      ? activeRoster
      : primaryList;
  const visiblePlayers = baseList.filter(
    (p) => {
      if (step === "in" && p.name.toLowerCase() === playerOut.trim().toLowerCase()) {
        return false;
      }
      if (requiredReturnPlayer) {
        return p.name.toLowerCase() === requiredReturnPlayer.toLowerCase();
      }
      return true;
    }
  );

  const resetForNext = () => {
    setStep("out");
    setPlayerOut("");
    setPlayerIn("");
    setShowAllInStep(false);
    setShowCustomInput(false);
    setCustomName("");
  };

  const handleSelectPlayer = (name: string) => {
    if (step === "out") {
      setPlayerOut(name);
      setPlayerIn("");
      setShowAllInStep(false);
      setShowCustomInput(false);
      setCustomName("");
      setStep("in");
    } else {
      setPlayerIn(name);
      setShowCustomInput(false);
      setCustomName("");
    }
  };

  const handleCustomApply = () => {
    const clean = sanitizePlayerName(customName);
    if (!clean) return;
    handleSelectPlayer(clean);
  };

  const commitSub = (keepOpen: boolean) => {
    const cleanOut = sanitizePlayerName(playerOut);
    const cleanIn = sanitizePlayerName(playerIn);
    if (!cleanOut || !cleanIn) return;
    onSubmit(side, cleanOut, cleanIn);
    if (keepOpen) {
      setLastLoggedPill(`${cleanOut} → ${cleanIn}`);
      resetForNext();
    } else {
      resetForNext();
      onClose();
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      supportedOrientations={["portrait", "portrait-upside-down", "landscape", "landscape-left", "landscape-right"]}
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalCard, { maxHeight: "88%" }]}>
          <View style={styles.barHeader}>
            <Text style={styles.modalTitle}>
              {isPt ? "Registar substituição" : "Log substitution"}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              {typeof maxSubstitutions === "number" && maxSubstitutions > 0 && (
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "600",
                    color: limitReached ? "#fcd34d" : ScoreBoardTheme.textMuted,
                  }}
                >
                  {usedCount}/{maxSubstitutions}
                </Text>
              )}
              <TouchableOpacity onPress={onClose}>
                <Ionicons name="close" size={20} color={ScoreBoardTheme.textMuted} />
              </TouchableOpacity>
            </View>
          </View>

          {limitReached && (
            <Text style={{ fontSize: 11, color: "#fcd34d", marginTop: 6 }}>
              {isPt
                ? `Limite de ${maxSubstitutions} substituições atingido.`
                : `Substitution limit (${maxSubstitutions}) reached.`}
            </Text>
          )}

          {lastLoggedPill && (
            <Text style={{ fontSize: 11, color: "#34d399", marginTop: 6 }}>
              {isPt ? `Registada: ${lastLoggedPill}` : `Logged: ${lastLoggedPill}`}
            </Text>
          )}

          {requiredReturnPlayer && (
            <Text style={{ fontSize: 11, color: "#7dd3fc", marginTop: 6 }}>
              {isPt
                ? `Regra FIVB: ${playerOut} só pode ser substituído por ${requiredReturnPlayer} neste set.`
                : `FIVB rule: ${playerOut} may only be replaced by ${requiredReturnPlayer} this set.`}
            </Text>
          )}

          <View style={styles.teamTabs}>
            {(["home", "away"] as const).map((s, idx) => (
              <TouchableOpacity
                key={s}
                onPress={() => {
                  setSide(s);
                  resetForNext();
                }}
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

          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <Text style={styles.fieldLabel}>
              {step === "out"
                ? isPt ? "1. Quem sai?" : "1. Player Out"
                : isPt ? "2. Quem entra?" : "2. Player In"}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              {step === "in" && playerOut ? (
                <TouchableOpacity
                  onPress={() => {
                    setStep("out");
                    setShowAllInStep(false);
                    setShowCustomInput(false);
                  }}
                >
                  <Text style={{ fontSize: 11, color: "#fda4af", fontWeight: "600" }}>
                    ↓ {playerOut} ×
                  </Text>
                </TouchableOpacity>
              ) : null}
              {hasRoles && activeRoster.length > visiblePlayers.length && (
                <TouchableOpacity onPress={() => setShowAllInStep((v) => !v)}>
                  <Text style={{ fontSize: 11, color: ScoreBoardTheme.textMuted }}>
                    {showAllInStep
                      ? isPt ? "Filtrar" : "Filter"
                      : isPt ? "Mostrar todos" : "Show all"}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          <ScrollView style={{ maxHeight: 210, marginBottom: 10 }}>
            {activeRoster.length > 0 && !showCustomInput ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {visiblePlayers.map((p, idx) => {
                  const isLocked = Boolean(
                    vbConstraints?.lockedPlayers.has(p.name.trim().toLowerCase())
                  );
                  const selected =
                    (step === "out" && playerOut === p.name) ||
                    (step === "in" && playerIn === p.name);
                  return (
                    <TouchableOpacity
                      key={`${p.name}-${idx}`}
                      disabled={isLocked}
                      onPress={() => handleSelectPlayer(p.name)}
                      style={[
                        styles.playerChip,
                        { minWidth: "47%", flexGrow: 1, paddingVertical: 9 },
                        isLocked && { opacity: 0.35 },
                        selected && {
                          borderColor: step === "out" ? "#f43f5e" : "#10b981",
                          backgroundColor: ScoreBoardTheme.surfaceContainer,
                        },
                      ]}
                    >
                      <Text style={styles.playerChipText} numberOfLines={1}>
                        {formatRosterPlayerLabel(p)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
                <TouchableOpacity
                  onPress={() => setShowCustomInput(true)}
                  style={[styles.playerChip, { minWidth: "47%", flexGrow: 1, paddingVertical: 9, borderStyle: "dashed" }]}
                >
                  <Text style={[styles.playerChipText, { color: ScoreBoardTheme.textMuted }]}>
                    {isPt ? "+ Outro nome" : "+ Custom name"}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                {activeRoster.length > 0 && (
                  <TouchableOpacity
                    onPress={() => setShowCustomInput(false)}
                    style={[styles.playerChip, { paddingVertical: 9 }]}
                  >
                    <Text style={styles.playerChipText}>←</Text>
                  </TouchableOpacity>
                )}
                <TextInput
                  value={customName}
                  onChangeText={(val) => {
                    setCustomName(val);
                    if (step === "out") setPlayerOut(val);
                    else setPlayerIn(val);
                  }}
                  placeholder={
                    step === "out"
                      ? isPt ? "Nome do jogador que sai" : "Player leaving"
                      : isPt ? "Nome do jogador que entra" : "Player entering"
                  }
                  placeholderTextColor={ScoreBoardTheme.textMuted}
                  style={[styles.modalInput, { flex: 1, marginBottom: 0 }]}
                  onSubmitEditing={step === "out" ? handleCustomApply : undefined}
                />
                {step === "out" && customName.trim().length > 0 && (
                  <TouchableOpacity onPress={handleCustomApply} style={[styles.okBtn, { paddingVertical: 9 }]}>
                    <Text style={styles.okBtnText}>{isPt ? "Seguinte" : "Next"}</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </ScrollView>

          <View style={styles.teamTabs}>
            <TouchableOpacity onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelText}>{isPt ? "Cancelar" : "Cancel"}</Text>
            </TouchableOpacity>
            {playerOut.trim().length > 0 && playerIn.trim().length > 0 && (
              <TouchableOpacity
                onPress={() => commitSub(true)}
                style={[styles.cancelBtn, { flex: 0, paddingHorizontal: 14 }]}
              >
                <Text style={styles.cancelText}>+1</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={() => commitSub(false)}
              disabled={!playerOut.trim() || !playerIn.trim()}
              style={[
                styles.confirmBtn,
                (!playerOut.trim() || !playerIn.trim()) && { opacity: 0.4 },
              ]}
            >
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

export interface EditableGoalEvent {
  id: string;
  side: "home" | "away";
  minute?: number;
  scorer_name?: string;
  assist_name?: string;
}

interface EventAttributionModalProps {
  visible: boolean;
  onClose: () => void;
  matchId: string;
  sportType?: string | null;
  event: EditableGoalEvent | null;
  teamName: string;
  players: RosterPlayer[];
  onSaved?: (eventId: string, attribution: { scorer_name?: string; assist_name?: string }) => void;
}

export function EventAttributionModal({
  visible,
  onClose,
  matchId,
  sportType,
  event,
  teamName,
  players,
  onSaved,
}: EventAttributionModalProps) {
  const { locale } = useLanguage();
  const isPt = locale === "pt";
  const allowAssist = supportsAssists(sportType);

  const [scorer, setScorer] = useState("");
  const [assist, setAssist] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible && event) {
      setScorer(event.scorer_name || "");
      setAssist(event.assist_name || "");
    }
  }, [visible, event?.id]);

  if (!event) return null;

  const handleSave = async () => {
    const cleanScorer = sanitizePlayerName(scorer);
    const cleanAssist = sanitizePlayerName(assist);
    if (!cleanScorer) return;

    const attribution = {
      scorer_name: cleanScorer,
      ...(cleanAssist ? { assist_name: cleanAssist } : {}),
    };

    setSaving(true);
    try {
      const { error } = await supabase.rpc("update_match_event_attribution", {
        p_match_id: matchId,
        p_event_id: event.id,
        p_attribution: attribution,
      });
      if (!error) {
        onSaved?.(event.id, attribution);
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      supportedOrientations={["portrait", "portrait-upside-down", "landscape", "landscape-left", "landscape-right"]}
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalCard, { maxHeight: "88%" }]}>
          <View style={styles.barHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalTitle}>
                {isPt ? "Atribuir golo" : "Goal attribution"}
              </Text>
              <Text style={{ fontSize: 12, color: ScoreBoardTheme.textMuted, marginTop: 2 }} numberOfLines={1}>
                {event.minute ? `${event.minute}' · ` : ""}
                {teamName}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={20} color={ScoreBoardTheme.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView style={{ maxHeight: 300, marginTop: 12 }}>
            <Text style={styles.fieldLabel}>{isPt ? "Marcador" : "Scorer"}</Text>
            {players.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                <View style={styles.chipRow}>
                  {players.map((p, idx) => (
                    <TouchableOpacity
                      key={`sc-${p.name}-${idx}`}
                      onPress={() => setScorer(p.name)}
                      style={[
                        styles.playerChip,
                        scorer === p.name && { borderColor: ScoreBoardTheme.onSurface },
                      ]}
                    >
                      <Text style={styles.playerChipText}>{formatRosterPlayerLabel(p)}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
            )}
            <TextInput
              value={scorer}
              onChangeText={setScorer}
              placeholder={isPt ? "Nome do marcador" : "Scorer name"}
              placeholderTextColor={ScoreBoardTheme.textMuted}
              style={styles.modalInput}
            />

            {allowAssist && (
              <>
                <Text style={styles.fieldLabel}>
                  {isPt ? "Assistência (opcional)" : "Assist (optional)"}
                </Text>
                {players.length > 0 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                    <View style={styles.chipRow}>
                      {players
                        .filter((p) => p.name.toLowerCase() !== scorer.trim().toLowerCase())
                        .map((p, idx) => (
                          <TouchableOpacity
                            key={`as-${p.name}-${idx}`}
                            onPress={() => setAssist(p.name)}
                            style={[
                              styles.playerChip,
                              assist === p.name && { borderColor: ScoreBoardTheme.onSurface },
                            ]}
                          >
                            <Text style={styles.playerChipText}>{formatRosterPlayerLabel(p)}</Text>
                          </TouchableOpacity>
                        ))}
                    </View>
                  </ScrollView>
                )}
                <TextInput
                  value={assist}
                  onChangeText={setAssist}
                  placeholder={isPt ? "Nome da assistência" : "Assist player name"}
                  placeholderTextColor={ScoreBoardTheme.textMuted}
                  style={styles.modalInput}
                />
              </>
            )}
          </ScrollView>

          <View style={styles.teamTabs}>
            <TouchableOpacity onPress={onClose} style={styles.cancelBtn} disabled={saving}>
              <Text style={styles.cancelText}>{isPt ? "Cancelar" : "Cancel"}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => void handleSave()}
              disabled={saving || !scorer.trim()}
              style={[styles.confirmBtn, (!scorer.trim() || saving) && { opacity: 0.4 }]}
            >
              <Text style={styles.confirmText}>{isPt ? "Guardar" : "Save"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 14,
    zIndex: 50,
    maxWidth: 560,
    alignSelf: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  barHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  barTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurface,
    flex: 1,
  },
  saveNow: {
    fontSize: 12,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurface,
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
    alignItems: "center",
    gap: 8,
    marginTop: 10,
  },
  customInput: {
    flex: 1,
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: ScoreBoardTheme.onSurface,
    fontSize: 13,
  },
  okBtn: {
    paddingHorizontal: 16,
    height: 38,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 10,
    backgroundColor: ScoreBoardTheme.onSurface,
  },
  okBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: ScoreBoardTheme.surfaceContainerLowest,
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
