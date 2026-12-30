import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from "react-native";
import { triggerHaptic } from "@/lib/feedback/haptics";
import { playSound } from "@/lib/feedback/sound";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "@/lib/supabase/client";
import { useLanguage, getSportTranslation } from "@/lib/i18n";
import { recordMatchEventAtomic } from "@/lib/scoring/atomicScoring";
import { ScoreBoardTheme } from "@/constants/theme";
import {
  ScoreboardMainCard,
  ScoreboardTeamColumn,
  ScoreboardActionButton,
  useScoreboardChrome,
} from "@/components/scoreboards/ScoreboardLayout";
import { getDefaultTournamentRules } from "@/lib/sports";
import { calculateVolleyballScore, type VolleyballScoresState } from "@/lib/scoring/volleyball-engine";
import { SubstitutionModal } from "@/components/scoreboard/ScoreAttributionBar";
import {
  supportsSubstitutions,
  type RosterPlayer,
  type SetSubstitutionEntry,
} from "@/lib/rosters/roster";

interface VolleyballScoreboardProps {
  matchData: any;
  rules?: any;
  canEdit: boolean;
  isPro?: boolean;
  onScoresUpdated?: (scores: any, status?: string) => void;
}

export function VolleyballScoreboard({
  matchData,
  rules,
  canEdit,
  isPro = false,
  onScoresUpdated,
}: VolleyballScoreboardProps) {
  const { t, locale } = useLanguage();
  const { onBack } = useScoreboardChrome();
  const isBeachVolleyball = matchData.sport_type === "Beach Volleyball";
  const isBadminton = matchData.sport_type === "Badminton";
  const isTableTennis = matchData.sport_type === "Table Tennis";
  const isPickleball = matchData.sport_type === "Pickleball";
  const defaultTimeouts = isBeachVolleyball || isTableTennis ? 1 : 2;
  const sportDefaults = getDefaultTournamentRules(matchData.sport_type || "Volleyball");
  const defaultMaxSets = rules?.max_sets || sportDefaults.max_sets || 5;
  const defaultPointsPerSet = rules?.points_per_set || sportDefaults.points_per_set || 25;
  const defaultDecidingPoints = rules?.deciding_set_points || sportDefaults.deciding_set_points || 15;
  const pointCap = rules?.point_cap ?? sportDefaults.point_cap ?? null;

  const [currentPoints, setCurrentPoints] = useState<[number, number]>(
    matchData.scores?.volleyball?.current_points || [
      matchData.scores?.current?.home || 0,
      matchData.scores?.current?.away || 0,
    ]
  );
  const [sets, setSets] = useState<any[]>(
    (Array.isArray(matchData.scores?.sets) && matchData.scores.sets.length > 0
      ? matchData.scores.sets
      : null) ||
      matchData.scores?.volleyball?.sets ||
      matchData.scores?.set_scores ||
      []
  );
  const [serverIdx, setServerIdx] = useState<number | null>(
    matchData.scores?.serving_index ?? null
  );
  const [serverNumber, setServerNumber] = useState<1 | 2 | undefined>(
    matchData.scores?.server_number
  );
  const [timeouts, setTimeouts] = useState({
    home: matchData.scores?.volleyball?.timeouts?.home ?? defaultTimeouts,
    away: matchData.scores?.volleyball?.timeouts?.away ?? defaultTimeouts,
  });
  const [undoStack, setUndoStack] = useState<any[]>([]);
  const [changeEndsAlert, setChangeEndsAlert] = useState(false);
  const [tossing, setTossing] = useState(false);
  const [subModalVisible, setSubModalVisible] = useState(false);
  const [rosters] = useState<[RosterPlayer[], RosterPlayer[]]>([
    (matchData?.participants?.[0]?.players as RosterPlayer[]) || [],
    (matchData?.participants?.[1]?.players as RosterPlayer[]) || [],
  ]);
  const [setSubsHistory, setSetSubsHistory] = useState<
    Record<number, { home: SetSubstitutionEntry[]; away: SetSubstitutionEntry[] }>
  >(matchData?.scores?.volleyball?.set_subs || {});
  const [detailedStatsEnabled, setDetailedStatsEnabled] = useState(false);
  const [lastScoresSnapshot, setLastScoresSnapshot] = useState<any>(null);
  const [pendingStatTag, setPendingStatTag] = useState<{
    teamName: string;
    side: "home" | "away";
    scoreLabel: string;
    setAdvanced: boolean;
  } | null>(null);

  const isVolleySport = !isBadminton && !isTableTennis && !isPickleball;
  const statTagOptions = isVolleySport
    ? [
        { key: "Spike", label: t("volleyballBoard.statSpike") },
        { key: "Block", label: t("volleyballBoard.statBlock") },
        { key: "Ace", label: t("volleyballBoard.statAce") },
        { key: "Opp. Error", label: t("volleyballBoard.statOppError") },
      ]
    : [
        { key: "Winner", label: "Winner" },
        { key: "Ace", label: t("volleyballBoard.statAce") },
        { key: "Forced Error", label: t("volleyballBoard.statForcedError") },
        { key: "Unforced Error", label: t("volleyballBoard.statUnforcedError") },
      ];

  useEffect(() => {
    if (matchData.scores) {
      if (matchData.scores.volleyball?.current_points) {
        setCurrentPoints(matchData.scores.volleyball.current_points);
      } else if (matchData.scores.current) {
        setCurrentPoints([matchData.scores.current.home || 0, matchData.scores.current.away || 0]);
      }
      setSets(
        (Array.isArray(matchData.scores.sets) && matchData.scores.sets.length > 0
          ? matchData.scores.sets
          : null) ||
          matchData.scores.volleyball?.sets ||
          matchData.scores.set_scores ||
          []
      );
      setServerIdx(matchData.scores.serving_index ?? null);
      if (matchData.scores.volleyball?.timeouts) {
        setTimeouts(matchData.scores.volleyball.timeouts);
      }
    }
  }, [matchData.scores]);

  const teamA = matchData.participants?.[0]?.name || "Equipa A";
  const teamB = matchData.participants?.[1]?.name || "Equipa B";

  const setsWonA = sets.filter((s: any) =>
    Array.isArray(s) ? s[0] > s[1] : (s.team1 ?? s.home ?? 0) > (s.team2 ?? s.away ?? 0)
  ).length;
  const setsWonB = sets.filter((s: any) =>
    Array.isArray(s) ? s[1] > s[0] : (s.team2 ?? s.away ?? 0) > (s.team1 ?? s.home ?? 0)
  ).length;

  const currentSetNum = sets.length + 1;
  const isDecidingSet = currentSetNum === defaultMaxSets;
  const activeLimit = isDecidingSet ? defaultDecidingPoints : defaultPointsPerSet;

  // Alerts logic
  const isDeuce =
    currentPoints[0] >= activeLimit - 1 &&
    currentPoints[1] >= activeLimit - 1 &&
    currentPoints[0] === currentPoints[1] &&
    (!pointCap || currentPoints[0] < pointCap - 1);

  const maxPoints = Math.max(currentPoints[0], currentPoints[1]);
  const isCourtSwitch =
    changeEndsAlert ||
    (isBeachVolleyball
      ? (currentPoints[0] + currentPoints[1]) > 0 &&
        (currentPoints[0] + currentPoints[1]) % (isDecidingSet ? 5 : 7) === 0
      : isBadminton
      ? isDecidingSet && maxPoints === 11 && currentPoints[0] !== currentPoints[1]
      : isTableTennis
      ? isDecidingSet && maxPoints === 5 && currentPoints[0] !== currentPoints[1]
      : !isPickleball && isDecidingSet && maxPoints === 8 && currentPoints[0] !== currentPoints[1]);

  const handleToss = async (selectedIdx: number) => {
    if (!canEdit) return;
    triggerHaptic("medium");
    playSound("tap");
    setServerIdx(selectedIdx);
    setTossing(true);

    try {
      await recordMatchEventAtomic(supabase, {
        matchId: matchData.id,
        newScores: {
          ...(matchData?.scores || {}),
          serving_index: selectedIdx,
        },
        newStatus: "ongoing",
        eventData: {
          type: "toss_coin",
          winner_index: selectedIdx,
        },
      });
    } catch (e: any) {
      Alert.alert("Erro", e.message);
    } finally {
      setTossing(false);
    }
  };

  const handlePoint = async (teamIdx: 0 | 1) => {
    if (!canEdit) return;
    if (serverIdx === null) {
      Alert.alert("Serviço", "Selecione primeiro a equipa que serve!");
      return;
    }

    triggerHaptic("heavy");
    playSound("tap");

    const side: "home" | "away" = teamIdx === 0 ? "home" : "away";
    const prevSnapshot = {
      ...(matchData?.scores || {}),
      current: { home: currentPoints[0], away: currentPoints[1] },
      sets,
      set_scores: sets,
      current_set: sets.length + 1,
      serving_index: serverIdx as 0 | 1,
      ...(serverNumber !== undefined ? { server_number: serverNumber } : {}),
      volleyball: {
        ...(matchData?.scores?.volleyball || {}),
        current_points: [...currentPoints],
        timeouts: { ...timeouts },
      },
    };
    setUndoStack((prev) => [...prev.slice(-29), prevSnapshot]);

    const nextEngineState = calculateVolleyballScore(
      prevSnapshot as VolleyballScoresState,
      side,
      {
        sport_type: matchData?.sport_type,
        max_sets: defaultMaxSets,
        points_per_set: defaultPointsPerSet,
        deciding_set_points: defaultDecidingPoints,
        point_cap: pointCap,
        scoring_mode: rules?.scoring_mode,
        is_doubles: rules?.is_doubles,
      }
    );

    const setAdvanced = nextEngineState.sets.length > sets.length;
    const nextTimeouts = setAdvanced ? { home: defaultTimeouts, away: defaultTimeouts } : timeouts;
    if (setAdvanced) {
      setTimeouts(nextTimeouts);
      setSets(nextEngineState.sets);
    }

    const nextPoints: [number, number] = [nextEngineState.current.home, nextEngineState.current.away];
    setCurrentPoints(nextPoints);
    setServerIdx(nextEngineState.serving_index);
    setServerNumber(nextEngineState.server_number);
    setChangeEndsAlert(Boolean(nextEngineState.volleyball.change_ends));

    const newScores = {
      ...prevSnapshot,
      ...nextEngineState,
      volleyball: {
        ...prevSnapshot.volleyball,
        ...nextEngineState.volleyball,
        current_points: nextPoints,
        timeouts: nextTimeouts,
      },
    };

    if (isPro && detailedStatsEnabled) {
      setLastScoresSnapshot(newScores);
      setPendingStatTag({
        teamName: teamIdx === 0 ? teamA : teamB,
        side,
        scoreLabel: `${nextPoints[0]}-${nextPoints[1]}`,
        setAdvanced,
      });
    } else {
      setPendingStatTag(null);
    }

    try {
      const nextStatus = nextEngineState.match_won ? "completed" : undefined;
      onScoresUpdated?.(newScores, nextStatus);
      const { error, data } = await recordMatchEventAtomic(supabase, {
        matchId: matchData.id,
        newScores,
        newStatus: nextStatus,
        eventData: {
          type: "point_won",
          side,
          scoring_side: teamIdx,
          score_after: `${nextPoints[0]} - ${nextPoints[1]}`,
        },
      });
      if (error) throw error;
      if (data?.scores) onScoresUpdated?.(data.scores, data.status);
    } catch (e: any) {
      Alert.alert("Erro", "Falha ao registar ponto: " + e.message);
    }
  };

  const handleTagLastRally = async (tagKey: string) => {
    if (!canEdit || !isPro || !lastScoresSnapshot || !pendingStatTag) return;
    triggerHaptic("light");
    playSound("tap");

    const vball = { ...(lastScoresSnapshot.volleyball || {}) };
    const updatedSets = Array.isArray(lastScoresSnapshot.sets)
      ? [...lastScoresSnapshot.sets]
      : Array.isArray(vball.sets)
      ? [...vball.sets]
      : [];
    const updatedCurrentRallies = Array.isArray(vball.current_set_rallies)
      ? [...vball.current_set_rallies]
      : [];

    if (pendingStatTag.setAdvanced && updatedSets.length > 0) {
      const lastSet = { ...updatedSets[updatedSets.length - 1] };
      const rallies = Array.isArray(lastSet.rallies_history) ? [...lastSet.rallies_history] : [];
      if (rallies.length > 0) {
        rallies[rallies.length - 1] = { ...rallies[rallies.length - 1], stat_tag: tagKey };
        lastSet.rallies_history = rallies;
        updatedSets[updatedSets.length - 1] = lastSet;
      }
    } else if (updatedCurrentRallies.length > 0) {
      updatedCurrentRallies[updatedCurrentRallies.length - 1] = {
        ...updatedCurrentRallies[updatedCurrentRallies.length - 1],
        stat_tag: tagKey,
      };
    }

    const updatedScores = {
      ...lastScoresSnapshot,
      sets: updatedSets,
      set_scores: updatedSets.map((s: any) => ({
        home: s.home ?? s.team1 ?? 0,
        away: s.away ?? s.team2 ?? 0,
      })),
      volleyball: {
        ...vball,
        sets: updatedSets,
        current_set_rallies: updatedCurrentRallies,
      },
    };

    setLastScoresSnapshot(updatedScores);
    setPendingStatTag(null);

    try {
      await recordMatchEventAtomic(supabase, {
        matchId: matchData.id,
        newScores: updatedScores,
        eventData: {
          type: "stat_tag",
          side: pendingStatTag.side,
          stat_tag: tagKey,
        },
      });
    } catch (e: any) {
      console.warn("Failed to tag rally stat:", e);
    }
  };

  const handleCorrectPoint = async (teamIdx: 0 | 1) => {
    if (!canEdit) return;
    if (currentPoints[teamIdx] <= 0 && undoStack.length === 0) return;
    triggerHaptic("light");
    playSound("undo");

    if (undoStack.length > 0) {
      const prev = undoStack[undoStack.length - 1];
      setUndoStack((s) => s.slice(0, -1));
      const prevPts: [number, number] = [prev.current?.home ?? 0, prev.current?.away ?? 0];
      setCurrentPoints(prevPts);
      setSets(prev.sets ?? []);
      setServerIdx(prev.serving_index ?? serverIdx);
      setServerNumber(prev.server_number);
      if (prev.volleyball?.timeouts) setTimeouts(prev.volleyball.timeouts);
      setChangeEndsAlert(false);

      await recordMatchEventAtomic(supabase, {
        matchId: matchData.id,
        newScores: prev,
        eventData: {
          type: "correct_score",
          side: teamIdx === 0 ? "home" : "away",
          points: prevPts,
        },
      });
      return;
    }

    const newPoints: [number, number] = [...currentPoints];
    newPoints[teamIdx] = Math.max(0, newPoints[teamIdx] - 1);
    setCurrentPoints(newPoints);

    const currentScores = matchData?.scores || {};
    const updated = {
      ...currentScores,
      current: {
        ...(currentScores.current || {}),
        [teamIdx === 0 ? "home" : "away"]: newPoints[teamIdx],
      },
      volleyball: {
        ...(currentScores.volleyball || {}),
        current_points: newPoints,
      },
    };

    await recordMatchEventAtomic(supabase, {
      matchId: matchData.id,
      newScores: updated,
      eventData: {
        type: "correct_score",
        side: teamIdx === 0 ? "home" : "away",
        points: newPoints,
      },
    });
  };

  const handleTimeout = async (side: "home" | "away") => {
    if (!canEdit || timeouts[side] <= 0) return;
    triggerHaptic("medium");
    playSound("tap");

    const nextTimeouts = { ...timeouts, [side]: timeouts[side] - 1 };
    setTimeouts(nextTimeouts);

    const currentScores = matchData?.scores || {};
    const updated = {
      ...currentScores,
      volleyball: {
        ...(currentScores.volleyball || {}),
        timeouts: nextTimeouts,
      },
    };

    await recordMatchEventAtomic(supabase, {
      matchId: matchData.id,
      newScores: updated,
      eventData: {
        type: "timeout",
        side,
        set: currentSetNum,
        score_after: { home: currentPoints[0], away: currentPoints[1] },
        timeouts: nextTimeouts,
      },
    });
  };

  const toggleServer = async () => {
    if (!canEdit) return;
    triggerHaptic("light");
    playSound("undo");
    const nextIdx = serverIdx === 0 ? 1 : 0;
    setServerIdx(nextIdx);

    const currentScores = matchData?.scores || {};
    const updated = { ...currentScores, serving_index: nextIdx };

    await recordMatchEventAtomic(supabase, {
      matchId: matchData.id,
      newScores: updated,
      eventData: {
        type: "server_changed",
        serving_index: nextIdx,
      },
    });
  };

  const handleFinalizeMatch = () => {
    if (!canEdit) return;
    Alert.alert(
      t("scoreboard.endMatchTitle") || "Terminar Jogo",
      t("scoreboard.endMatchConfirm", { sport: isBeachVolleyball ? "Vólei de Praia" : "Voleibol" }) ||
        `Tens a certeza que queres terminar este jogo de ${isBeachVolleyball ? "Vólei de Praia" : "Voleibol"}?`,
      [
        { text: t("common.cancel") || "Cancelar", style: "cancel" },
        {
          text: t("scoreboard.endMatch") || "Terminar",
          style: "destructive",
          onPress: async () => {
            await recordMatchEventAtomic(supabase, {
              matchId: matchData.id,
              newStatus: "completed",
              eventData: {
                type: "match_finished",
              },
            });
          },
        },
      ]
    );
  };

  const eventName =
    matchData.tournaments?.name ||
    t("match.singleMatch") ||
    "Single Match";

  const renderServerSubLabel = (isServing: boolean) =>
    isServing ? (
      <View style={styles.servingPill}>
        <View style={styles.servingDot} />
        <Text style={styles.servingPillText}>
          {t("scoreboard.serving") || "SERVING"}
        </Text>
      </View>
    ) : (
      <Text style={styles.receiverText}>
        {t("volleyballBoard.receiving")}
      </Text>
    );

  return (
    <View style={styles.shell}>
      {/* Toss Server Modal */}
      {serverIdx === null && (
        <View style={styles.tossBackdrop}>
          <View style={styles.tossCard}>
            <Text style={styles.tossTitle}>
              {t("scoreboard.volleyball.firstServePrompt") ||
                "QUEM EFETUA O PRIMEIRO SERVIÇO?"}
            </Text>
            <Text style={styles.tossSubtitle}>
              {t("volleyballBoard.chooseFirstServer")}
            </Text>
            <View style={styles.tossButtonsRow}>
              <TouchableOpacity
                testID="toss-home-btn"
                style={styles.tossBtn}
                onPress={() => handleToss(0)}
                disabled={tossing}
                activeOpacity={0.8}
              >
                <Text style={styles.tossBtnText} numberOfLines={1}>
                  {teamA}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="toss-away-btn"
                style={styles.tossBtn}
                onPress={() => handleToss(1)}
                disabled={tossing}
                activeOpacity={0.8}
              >
                <Text style={styles.tossBtnText} numberOfLines={1}>
                  {teamB}
                </Text>
              </TouchableOpacity>
            </View>
            {onBack && (
              <TouchableOpacity
                testID="toss-back-btn"
                onPress={onBack}
                style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 14, paddingVertical: 4 }}
                activeOpacity={0.7}
              >
                <Ionicons name="arrow-back" size={14} color={ScoreBoardTheme.textMuted} />
                <Text style={{ color: ScoreBoardTheme.textMuted, fontSize: 12, fontWeight: "600" }}>
                  {t("volleyballBoard.backToMatch")}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      <ScoreboardMainCard
        compactHeader={{
          sportType: matchData.sport_type,
          sportLabel: getSportTranslation(matchData.sport_type, t),
          eventName,
          statusBadge: isDecidingSet
            ? t("scoreboard.volleyball.setDecider", { set: currentSetNum }) ||
              `Set ${currentSetNum}`
            : `${"Set"} ${currentSetNum}`,
          onFinish: canEdit ? handleFinalizeMatch : undefined,
          finishLabel: t("scoreboard.endMatch") || "Terminar",
        }}
        leftActions={
          canEdit ? (
            <>
              <ScoreboardActionButton
                testID="btn-point-home"
                variant="primary"
                icon="add"
                label={"Pt"}
                onPress={() => handlePoint(0)}
              />
              <ScoreboardActionButton
                testID="btn-undo-home"
                variant="secondary"
                icon="arrow-undo"
                label={t("scoreboard.undo") || "-1"}
                onPress={() => handleCorrectPoint(0)}
              />
              <ScoreboardActionButton
                testID="btn-timeout-home"
                variant="secondary"
                label={t("volleyballBoard.toShort")}
                onPress={() => handleTimeout("home")}
                disabled={timeouts.home <= 0}
                style={timeouts.home <= 0 ? styles.btnDisabled : undefined}
              />
              <ScoreboardActionButton
                testID="btn-srv-home"
                variant="secondary"
                label={t("volleyballBoard.srvShort")}
                onPress={toggleServer}
              />
            </>
          ) : undefined
        }
        left={
          <ScoreboardTeamColumn
            teamName={teamA}
            subLabel={renderServerSubLabel(serverIdx === 0)}
            score={currentPoints[0]}
            pills={
              <>
                <View style={styles.badgePill}>
                  <Text style={styles.badgeText}>
                    {t("scoreboard.setsShort") || "Sets:"}{" "}
                    <Text style={styles.digitalBadgeNum}>{setsWonA}</Text>
                  </Text>
                </View>
                <View style={styles.badgePill}>
                  <Text style={styles.badgeText}>
                    {t("volleyballBoard.toShort")}:{" "}
                    <Text style={styles.digitalBadgeNum}>{timeouts.home}/2</Text>
                  </Text>
                </View>
              </>
            }
          />
        }
        center={
          <View style={styles.centerColumn}>
            <Text style={styles.centerSetText}>
              {isDecidingSet
                ? t("scoreboard.volleyball.setDecider", {
                    set: currentSetNum,
                  }) || `Set ${currentSetNum}`
                : `${"Set"} ${currentSetNum}`}
            </Text>

            <View style={styles.targetBox}>
              <Text style={styles.targetDigital}>{activeLimit}</Text>
            </View>
            <Text style={styles.targetLabel}>
              {t("scoreboard.volleyball.setLimit") || "SET LIMIT"}
            </Text>

            <Text style={styles.rulesMetaText}>
              {t("volleyballBoard.bestOfSets", { n: defaultMaxSets })}{" "}
              • {t("scoreboard.volleyball.deuceAdv2") || "DEUCE (+2 Adv)"}
            </Text>

            {isDeuce && (
              <View style={styles.alertPill}>
                <Text style={styles.alertText}>
                  {t("scoreboard.volleyball.deuceAdv2") || "DEUCE (+2 Adv)"}
                </Text>
              </View>
            )}
            {isCourtSwitch && (
              <View style={styles.alertPill}>
                <Text style={styles.alertText}>
                  {t("scoreboard.courtSwitch") || "COURT SWITCH"}
                </Text>
              </View>
            )}
          </View>
        }
        right={
          <ScoreboardTeamColumn
            teamName={teamB}
            subLabel={renderServerSubLabel(serverIdx === 1)}
            score={currentPoints[1]}
            pills={
              <>
                <View style={styles.badgePill}>
                  <Text style={styles.badgeText}>
                    {t("scoreboard.setsShort") || "Sets:"}{" "}
                    <Text style={styles.digitalBadgeNum}>{setsWonB}</Text>
                  </Text>
                </View>
                <View style={styles.badgePill}>
                  <Text style={styles.badgeText}>
                    {t("volleyballBoard.toShort")}:{" "}
                    <Text style={styles.digitalBadgeNum}>{timeouts.away}/2</Text>
                  </Text>
                </View>
              </>
            }
          />
        }
        rightActions={
          canEdit ? (
            <>
              <ScoreboardActionButton
                testID="btn-point-away"
                variant="primary"
                icon="add"
                label={"Pt"}
                onPress={() => handlePoint(1)}
              />
              <ScoreboardActionButton
                testID="btn-undo-away"
                variant="secondary"
                icon="arrow-undo"
                label={t("scoreboard.undo") || "-1"}
                onPress={() => handleCorrectPoint(1)}
              />
              <ScoreboardActionButton
                testID="btn-timeout-away"
                variant="secondary"
                label={t("volleyballBoard.toShort")}
                onPress={() => handleTimeout("away")}
                disabled={timeouts.away <= 0}
                style={timeouts.away <= 0 ? styles.btnDisabled : undefined}
              />
              <ScoreboardActionButton
                testID="btn-srv-away"
                variant="secondary"
                label={t("volleyballBoard.srvShort")}
                onPress={toggleServer}
              />
              {supportsSubstitutions(matchData?.sport_type) && (
                <ScoreboardActionButton
                  testID="btn-sub-vb"
                  variant="secondary"
                  label="Sub"
                  onPress={() => setSubModalVisible(true)}
                />
              )}
            </>
          ) : undefined
        }
      />

      {canEdit && (
        <View style={styles.statBarRow}>
          <TouchableOpacity
            testID="btn-toggle-detailed-stats"
            style={[
              styles.statModePill,
              isPro && detailedStatsEnabled && styles.statModePillActive,
            ]}
            onPress={() => {
              if (!isPro) {
                Alert.alert(
                  "ScoreBoard PRO",
                  t("volleyballBoard.proStatsInfo")
                );
                return;
              }
              setDetailedStatsEnabled((prev) => {
                if (prev) setPendingStatTag(null);
                return !prev;
              });
            }}
            activeOpacity={0.8}
          >
            <Ionicons
              name={isPro ? "analytics-outline" : "lock-closed-outline"}
              size={12}
              color={isPro && detailedStatsEnabled ? ScoreBoardTheme.surfaceContainerLowest : ScoreBoardTheme.textMuted}
            />
            <Text
              style={[
                styles.statModePillText,
                isPro && detailedStatsEnabled && styles.statModePillTextActive,
              ]}
            >
              {isPro
                ? detailedStatsEnabled
                  ? "Stats: ON"
                  : "Stats: OFF"
                : "Stats · PRO"}
            </Text>
          </TouchableOpacity>

          {isPro && detailedStatsEnabled && pendingStatTag && (
            <View style={styles.quickTagRow}>
              <Text style={styles.quickTagPrompt} numberOfLines={1}>
                {pendingStatTag.scoreLabel}:
              </Text>
              {statTagOptions.map((opt) => (
                <TouchableOpacity
                  key={opt.key}
                  testID={`stat-tag-${opt.key}`}
                  style={styles.quickTagBtn}
                  onPress={() => handleTagLastRally(opt.key)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.quickTagBtnText}>{opt.label}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                onPress={() => setPendingStatTag(null)}
                hitSlop={6}
                style={styles.quickTagDismiss}
              >
                <Ionicons name="close" size={13} color={ScoreBoardTheme.textMuted} />
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      {supportsSubstitutions(matchData?.sport_type) && (
        <SubstitutionModal
          visible={subModalVisible}
          onClose={() => setSubModalVisible(false)}
          teamNames={[teamA, teamB]}
          rosters={rosters}
          maxSubstitutions={
            rules && "max_substitutions" in rules
              ? rules.max_substitutions
              : matchData?.settings && "max_substitutions" in matchData.settings
              ? matchData.settings.max_substitutions
              : 6
          }
          substitutionsUsed={{
            home: setSubsHistory[currentSetNum]?.home?.length || 0,
            away: setSubsHistory[currentSetNum]?.away?.length || 0,
          }}
          volleyballSetSubs={
            setSubsHistory[currentSetNum] || { home: [], away: [] }
          }
          onSubmit={(side, playerOut, playerIn) => {
            const currentSetEntry = setSubsHistory[currentSetNum] || { home: [], away: [] };
            const nextSetEntry = {
              ...currentSetEntry,
              [side]: [...currentSetEntry[side], { player_out: playerOut, player_in: playerIn }],
            };
            const nextHistory = { ...setSubsHistory, [currentSetNum]: nextSetEntry };
            setSetSubsHistory(nextHistory);
            void recordMatchEventAtomic(supabase, {
              matchId: matchData.id,
              newScores: {
                ...matchData.scores,
                volleyball: {
                  ...(matchData.scores?.volleyball || {}),
                  set_subs: nextHistory,
                },
              },
              eventData: {
                type: "substitution",
                side,
                set: currentSetNum,
                player_out: playerOut,
                player_in: playerIn,
              },
            });
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    position: "relative",
  },
  tossBackdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 30,
    backgroundColor: "rgba(7, 8, 13, 0.86)",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  tossCard: {
    width: "90%",
    maxWidth: 400,
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    padding: 20,
    alignItems: "center",
  },
  tossIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  tossTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: ScoreBoardTheme.onSurface,
    textAlign: "center",
    marginBottom: 4,
  },
  tossSubtitle: {
    fontSize: 12,
    color: ScoreBoardTheme.textMuted,
    textAlign: "center",
    marginBottom: 16,
  },
  tossButtonsRow: {
    flexDirection: "row",
    gap: 10,
    width: "100%",
  },
  tossBtn: {
    flex: 1,
    backgroundColor: ScoreBoardTheme.onSurface,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  tossBtnText: {
    color: ScoreBoardTheme.surfaceContainerLowest,
    fontSize: 13,
    fontWeight: "700",
  },
  servingPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  servingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: ScoreBoardTheme.onSurface,
  },
  servingPillText: {
    fontSize: 10,
    fontWeight: "700",
    color: ScoreBoardTheme.onSurface,
    letterSpacing: 0.5,
  },
  receiverText: {
    fontSize: 11,
    color: ScoreBoardTheme.textMuted,
    fontWeight: "500",
  },
  badgePill: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  badgeText: {
    fontSize: 10,
    color: ScoreBoardTheme.textMuted,
    fontWeight: "600",
  },
  digitalBadgeNum: {
    fontFamily: "Digital7Mono",
    fontSize: 12,
    color: ScoreBoardTheme.onSurface,
    fontVariant: ["tabular-nums"],
  },
  btnDisabled: {
    opacity: 0.35,
  },
  centerColumn: {
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 4,
  },
  centerSetText: {
    fontSize: 11,
    fontWeight: "600",
    color: ScoreBoardTheme.textMuted,
    textAlign: "center",
  },
  targetBox: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 10,
  },
  targetDigital: {
    fontFamily: "Digital7Mono",
    fontSize: 24,
    lineHeight: 28,
    color: ScoreBoardTheme.onSurface,
    fontVariant: ["tabular-nums"],
  },
  targetLabel: {
    fontSize: 9,
    color: ScoreBoardTheme.textMuted,
    fontWeight: "700",
    letterSpacing: 0.8,
  },
  rulesMetaText: {
    fontSize: 10,
    color: ScoreBoardTheme.textMuted,
    textAlign: "center",
  },
  alertPill: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  alertText: {
    fontSize: 9,
    fontWeight: "700",
    color: ScoreBoardTheme.onSurface,
    letterSpacing: 0.5,
  },
  statBarRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 6,
    paddingHorizontal: 4,
  },
  statModePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  statModePillActive: {
    backgroundColor: ScoreBoardTheme.onSurface,
    borderColor: ScoreBoardTheme.onSurface,
  },
  statModePillText: {
    fontSize: 11,
    fontWeight: "600",
    color: ScoreBoardTheme.textMuted,
  },
  statModePillTextActive: {
    color: ScoreBoardTheme.surfaceContainerLowest,
  },
  quickTagRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 5,
  },
  quickTagPrompt: {
    fontSize: 11,
    fontWeight: "600",
    color: ScoreBoardTheme.textMuted,
    fontVariant: ["tabular-nums"],
  },
  quickTagBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  quickTagBtnText: {
    fontSize: 11,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurface,
  },
  quickTagDismiss: {
    padding: 3,
  },
});
