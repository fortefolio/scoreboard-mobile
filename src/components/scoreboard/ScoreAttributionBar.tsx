import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
  noAssist?: boolean;
  kind?: "goal" | "card";
  card?: "yellow" | "red";
}

interface ScoreAttributionBarProps {
  matchId: string;
  sportType?: string | null;
  pending: PendingAttribution | null;
  players: RosterPlayer[];
  onDismiss: () => void;
  onPlayerAdded?: (side: "home" | "away", player: RosterPlayer) => void;
  onAttributed?: (pending: PendingAttribution, playerName: string) => void;
}

export function ScoreAttributionBar({
  matchId,
  sportType,
  pending,
  players,
  onDismiss,
  onPlayerAdded,
  onAttributed,
}: ScoreAttributionBarProps) {
  const { t } = useLanguage();
  const allowAssists = !pending?.noAssist && supportsAssists(sportType);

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

    if (cleanScorer) {
      onAttributed?.(pending, cleanScorer);
    }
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
            ? t("scoreboard.attribution.assistPrompt")
            : t("scoreboard.attribution.whoScored")}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {pickingAssist && (
            <TouchableOpacity onPress={() => void commitAttribution(scorerName)}>
              <Text style={styles.saveNow}>{t("common.save")}</Text>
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
              <Text style={styles.playerChipText}>{t("scoreboard.attribution.addName")}</Text>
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
                ? t("scoreboard.attribution.assistPlaceholder")
                : players.length > 0
                ? t("scoreboard.attribution.orTypePlayerName")
                : t("scoreboard.attribution.typePlayerName")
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
  unavailablePlayers?: { home: string[]; away: string[] };
  sentOffPlayers?: { home: string[]; away: string[] };
  enteredSubs?: { home: string[]; away: string[] };
  exitedSubs?: { home: string[]; away: string[] };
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
  unavailablePlayers,
  sentOffPlayers,
  enteredSubs,
  exitedSubs,
  onSubmit,
}: SubstitutionModalProps) {
  const { t } = useLanguage();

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
  const alwaysBlockedSet = new Set(
    [
      ...(unavailablePlayers?.[side] || []),
      ...(exitedSubs?.[side] || []),
      ...(sentOffPlayers?.[side] || []),
    ].map((name) => name.trim().toLowerCase())
  );
  const enteredSet = new Set(
    (enteredSubs?.[side] || []).map((name) => name.trim().toLowerCase())
  );
  const visiblePlayers = baseList.filter(
    (p) => {
      const lowerName = p.name.trim().toLowerCase();
      if (!vbConstraints) {
        if (alwaysBlockedSet.has(lowerName)) return false;
        if (step === "in" && enteredSet.has(lowerName)) return false;
      }
      if (step === "in" && lowerName === playerOut.trim().toLowerCase()) {
        return false;
      }
      if (requiredReturnPlayer) {
        return lowerName === requiredReturnPlayer.toLowerCase();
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
              {t("scoreboard.attribution.logSub")}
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
              {t("scoreboard.attribution.maxSubsReached", { max: maxSubstitutions ?? 0 })}
            </Text>
          )}

          {lastLoggedPill && (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                marginTop: 8,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 8,
                backgroundColor: ScoreBoardTheme.surfaceContainer,
                borderWidth: 1,
                borderColor: ScoreBoardTheme.borderSubtle,
              }}
            >
              <Ionicons name="checkmark-circle-outline" size={14} color={ScoreBoardTheme.onSurfaceVariant} />
              <Text style={{ fontSize: 12, color: ScoreBoardTheme.onSurfaceVariant, flex: 1 }} numberOfLines={1}>
                {t("scoreboard.attribution.subLogged", { summary: lastLoggedPill })}
              </Text>
            </View>
          )}

          {requiredReturnPlayer && (
            <Text style={{ fontSize: 11, color: "#7dd3fc", marginTop: 6 }}>
              {t("scoreboard.attribution.fivbReturnRule", {
                playerOut,
                playerIn: requiredReturnPlayer,
              })}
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
                ? t("scoreboard.attribution.playerOutStep")
                : t("scoreboard.attribution.playerInStep")}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              {step === "in" && playerOut ? (
                <TouchableOpacity
                  onPress={() => {
                    setStep("out");
                    setShowAllInStep(false);
                    setShowCustomInput(false);
                  }}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 6,
                    backgroundColor: ScoreBoardTheme.surfaceContainer,
                    borderWidth: 1,
                    borderColor: ScoreBoardTheme.borderSubtle,
                  }}
                >
                  <Text style={{ fontSize: 11, color: ScoreBoardTheme.onSurfaceVariant, fontWeight: "500" }}>
                    ↓ {playerOut} ×
                  </Text>
                </TouchableOpacity>
              ) : null}
              {hasRoles && activeRoster.length > visiblePlayers.length && (
                <TouchableOpacity onPress={() => setShowAllInStep((v) => !v)}>
                  <Text style={{ fontSize: 11, color: ScoreBoardTheme.textMuted }}>
                    {showAllInStep
                      ? t("scoreboard.attribution.filter")
                      : t("scoreboard.attribution.showAll")}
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
                        { minWidth: "47%", flexGrow: 1, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12 },
                        isLocked && { opacity: 0.35 },
                        selected && {
                          borderColor: ScoreBoardTheme.onSurface,
                          backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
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
                  style={[styles.playerChip, { minWidth: "47%", flexGrow: 1, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12, borderStyle: "dashed" }]}
                >
                  <Text style={[styles.playerChipText, { color: ScoreBoardTheme.textMuted }]}>
                    {t("scoreboard.attribution.customName")}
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
                      ? t("scoreboard.attribution.playerLeaving")
                      : t("scoreboard.attribution.playerEntering")
                  }
                  placeholderTextColor={ScoreBoardTheme.textMuted}
                  style={[styles.modalInput, { flex: 1, marginBottom: 0 }]}
                  onSubmitEditing={step === "out" ? handleCustomApply : undefined}
                />
                {step === "out" && customName.trim().length > 0 && (
                  <TouchableOpacity onPress={handleCustomApply} style={[styles.okBtn, { paddingVertical: 9 }]}>
                    <Text style={styles.okBtnText}>{t("common.next")}</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </ScrollView>

          <View style={styles.teamTabs}>
            <TouchableOpacity onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelText}>{t("common.cancel")}</Text>
            </TouchableOpacity>
            {playerOut.trim().length > 0 && playerIn.trim().length > 0 && (
              <TouchableOpacity
                onPress={() => commitSub(true)}
                style={[styles.cancelBtn, { flex: 0, paddingHorizontal: 14 }]}
              >
                <Text style={styles.cancelText}>+1 Sub</Text>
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
                {t("scoreboard.attribution.logSubShort")}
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
  eventType?: string;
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
  const { t } = useLanguage();
  const isCardEvent = event?.eventType === "card";
  const allowAssist = !isCardEvent && supportsAssists(sportType);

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
      if (error) {
        Alert.alert(
          t("common.error") || "Error",
          error.message || "Could not save attribution. Please try again."
        );
        return;
      }
      onSaved?.(event.id, attribution);
      onClose();
    } catch (err: any) {
      Alert.alert(
        t("common.error") || "Error",
        err?.message || "Could not save attribution. Please try again."
      );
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
                {isCardEvent
                  ? t("scoreboard.attribution.cardPlayer") || "Assign Player"
                  : t("scoreboard.attribution.goalAttribution")}
              </Text>
              <Text style={{ fontSize: 12, color: ScoreBoardTheme.textMuted, marginTop: 2 }} numberOfLines={1}>
                {event.minute ? `${event.minute}' · ` : ""}
                {teamName}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={20} color={ScoreBoardTheme.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView style={{ maxHeight: 300, marginTop: 12 }}>
            <Text style={styles.fieldLabel}>{t("scoreboard.attribution.scorerLabel")}</Text>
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
              placeholder={t("scoreboard.attribution.scorerNamePlaceholder")}
              placeholderTextColor={ScoreBoardTheme.textMuted}
              style={styles.modalInput}
            />

            {allowAssist && (
              <>
                <Text style={styles.fieldLabel}>
                  {t("scoreboard.attribution.assistOptional")}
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
                  placeholder={t("scoreboard.attribution.assistPlaceholder")}
                  placeholderTextColor={ScoreBoardTheme.textMuted}
                  style={styles.modalInput}
                />
              </>
            )}
          </ScrollView>

          <View style={styles.teamTabs}>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.cancelBtn, saving && { opacity: 0.5 }]}
              disabled={saving}
            >
              <Text style={styles.cancelText}>{t("common.cancel")}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => void handleSave()}
              disabled={saving || !scorer.trim()}
              style={[styles.confirmBtn, (!scorer.trim() || saving) && { opacity: 0.6 }]}
            >
              {saving ? (
                <ActivityIndicator size="small" color={ScoreBoardTheme.surfaceDim} />
              ) : (
                <Text style={styles.confirmText}>{t("common.save")}</Text>
              )}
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
    fontWeight: "500",
    color: ScoreBoardTheme.onSurfaceVariant,
    marginBottom: 6,
  },
  modalInput: {
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: ScoreBoardTheme.onSurface,
    fontSize: 14,
    marginBottom: 12,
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
  confirmBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: ScoreBoardTheme.onSurface,
    alignItems: "center",
  },
  confirmText: {
    fontSize: 13,
    fontWeight: "600",
    color: ScoreBoardTheme.surfaceDim,
  },
});
