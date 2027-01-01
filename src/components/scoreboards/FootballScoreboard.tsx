import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Modal,
  Animated,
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
  useIsTablet,
} from "@/components/scoreboards/ScoreboardLayout";
import {
  ScoreAttributionBar,
  SubstitutionModal,
  type PendingAttribution,
} from "@/components/scoreboard/ScoreAttributionBar";
import { getEligibleScorerPlayers, type RosterPlayer } from "@/lib/rosters/roster";

function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

interface FootballScoreboardProps {
  matchData: any;
  rules?: any;
  canEdit: boolean;
  isPro?: boolean;
  onScoresUpdated?: (scores: any, status?: string) => void;
}

function formatFootballPeriodLabel(period: string, locale: string): string {
  if (locale === "pt") return period;
  if (locale === "es") {
    const esMap: Record<string, string> = {
      "1ª Parte": "1.ª Parte",
      Intervalo: "Descanso",
      "2ª Parte": "2.ª Parte",
      Prolongamento: "Prórroga",
      Penáltis: "Penaltis",
      "Fim do Jogo": "Final",
    };
    return esMap[period] ?? period;
  }
  const enMap: Record<string, string> = {
    "1ª Parte": "1st Half",
    Intervalo: "Half Time",
    "2ª Parte": "2nd Half",
    Prolongamento: "Extra Time",
    Penáltis: "Penalties",
    "Fim do Jogo": "Full Time",
  };
  return enMap[period] ?? period;
}

export function FootballScoreboard({
  matchData,
  rules,
  canEdit,
  isPro = false,
  onScoresUpdated,
}: FootballScoreboardProps) {
  const { t, locale } = useLanguage();
  const isTablet = useIsTablet();
  const [periodMenuOpen, setPeriodMenuOpen] = useState(false);
  const [statsMode, setStatsMode] = useState(isPro);
  const halfMinutes =
    rules?.half_minutes ??
    rules?.period_duration ??
    matchData?.settings?.half_minutes ??
    (matchData.sport_type === "Futsal" ? 20 : 45);
  const [goals, setGoals] = useState({
    home: matchData.scores?.football?.goals?.[0] ?? matchData.scores?.current?.home ?? 0,
    away: matchData.scores?.football?.goals?.[1] ?? matchData.scores?.current?.away ?? 0,
  });
  const [period, setPeriod] = useState(matchData.scores?.football?.period || "1ª Parte");
  const initialElapsed =
    typeof matchData.scores?.football?.elapsed_seconds === "number"
      ? matchData.scores.football.elapsed_seconds
      : 0;
  const initialStartedAt =
    typeof matchData.scores?.football?.clock_started_at === "number"
      ? matchData.scores.football.clock_started_at
      : null;
  const initialRunning = Boolean(matchData.scores?.football?.is_clock_running);

  const [elapsedSeconds, setElapsedSeconds] = useState(() => {
    if (initialRunning && initialStartedAt !== null) {
      return initialElapsed + Math.max(0, Math.floor((Date.now() - initialStartedAt) / 1000));
    }
    return initialElapsed;
  });
  const [isClockRunning, setIsClockRunning] = useState(initialRunning);
  const [clockStartedAt, setClockStartedAt] = useState<number | null>(initialStartedAt);
  const [stoppageMinutes, setStoppageMinutes] = useState(
    matchData.scores?.football?.stoppage_minutes || 0
  );

  // Stats
  const [yellowCards, setYellowCards] = useState({
    home: matchData.scores?.football?.yellow_cards?.home || 0,
    away: matchData.scores?.football?.yellow_cards?.away || 0,
  });
  const [redCards, setRedCards] = useState({
    home: matchData.scores?.football?.red_cards?.home || 0,
    away: matchData.scores?.football?.red_cards?.away || 0,
  });
  const [corners, setCorners] = useState({
    home: matchData.scores?.football?.corners?.home || 0,
    away: matchData.scores?.football?.corners?.away || 0,
  });
  const [fouls, setFouls] = useState({
    home: matchData.scores?.football?.fouls?.home || 0,
    away: matchData.scores?.football?.fouls?.away || 0,
  });
  const [rosters, setRosters] = useState<[RosterPlayer[], RosterPlayer[]]>([
    (matchData?.participants?.[0]?.players as RosterPlayer[]) || [],
    (matchData?.participants?.[1]?.players as RosterPlayer[]) || [],
  ]);
  const [pendingAttribution, setPendingAttribution] = useState<PendingAttribution | null>(null);
  const [subModalVisible, setSubModalVisible] = useState(false);
  const [substitutionsUsed, setSubstitutionsUsed] = useState<{ home: number; away: number }>(
    matchData.scores?.football?.substitutions_used || { home: 0, away: 0 }
  );
  const isUltimate = matchData?.sport_type === "Ultimate Frisbee";
  const ultimateTarget =
    rules?.points_per_set ?? matchData?.settings?.points_per_set ?? 15;
  const ultimateHalftime = Math.ceil(ultimateTarget / 2);

  const [enteredSubs, setEnteredSubs] = useState<{ home: string[]; away: string[] }>(
    matchData.scores?.football?.entered_subs || { home: [], away: [] }
  );
  const [exitedSubs, setExitedSubs] = useState<{ home: string[]; away: string[] }>(
    matchData.scores?.football?.exited_subs || { home: [], away: [] }
  );
  const [sentOffPlayers, setSentOffPlayers] = useState<{ home: string[]; away: string[] }>(
    matchData.scores?.football?.sent_off || { home: [], away: [] }
  );
  const [timeouts, setTimeouts] = useState<{ home: number; away: number }>(
    matchData.scores?.football?.timeouts || { home: 2, away: 2 }
  );
  const [pullingTeam, setPullingTeam] = useState<"home" | "away">(
    matchData.scores?.football?.pulling_team === "away" ? "away" : "home"
  );
  const [turnovers, setTurnovers] = useState<{ home: number; away: number }>(
    matchData.scores?.football?.turnovers || { home: 0, away: 0 }
  );

  const timerRef = useRef<any>(null);
  const clockBaseElapsedRef = useRef<number>(initialElapsed);
  const latestScoresRef = useRef<any>(matchData?.scores || {});
  const localWriteSeqRef = useRef<number>(0);
  const lastLocalUpdateAtRef = useRef<number>(0);
  const latestStateRef = useRef({
    goals,
    period,
    elapsedSeconds,
    isClockRunning,
    clockStartedAt,
    stoppageMinutes,
    yellowCards,
    redCards,
    corners,
    fouls,
    timeouts,
    pullingTeam,
    turnovers,
  });

  useEffect(() => {
    latestStateRef.current = {
      goals,
      period,
      elapsedSeconds,
      isClockRunning,
      clockStartedAt,
      stoppageMinutes,
      yellowCards,
      redCards,
      corners,
      fouls,
      timeouts,
      pullingTeam,
      turnovers,
    };
  });

  useEffect(() => {
    if (!matchData.scores) return;

    const incomingScores = matchData.scores;
    const fb = incomingScores.football || {};
    const incomingSeq = typeof fb._local_seq === "number" ? fb._local_seq : null;
    const isStaleLocalEcho =
      incomingSeq !== null && incomingSeq < localWriteSeqRef.current;
    const isRecentLocalWrite = Date.now() - lastLocalUpdateAtRef.current < 4000;

    if (isStaleLocalEcho) {
      return;
    }

    // Never wipe local score/clock back to 0 when an incomplete or older broadcast arrives
    const hasIncomingGoals =
      Array.isArray(fb.goals) &&
      typeof fb.goals[0] === "number" &&
      typeof fb.goals[1] === "number";
    const hasIncomingCurrent =
      typeof incomingScores.current?.home === "number" &&
      typeof incomingScores.current?.away === "number";

    if (hasIncomingGoals || hasIncomingCurrent) {
      const nextHome = hasIncomingGoals ? fb.goals[0] : incomingScores.current.home;
      const nextAway = hasIncomingGoals ? fb.goals[1] : incomingScores.current.away;
      if (!isRecentLocalWrite || (nextHome >= latestStateRef.current.goals.home && nextAway >= latestStateRef.current.goals.away)) {
        const nextGoals = { home: nextHome, away: nextAway };
        latestStateRef.current.goals = nextGoals;
        setGoals(nextGoals);
      }
    }

    if (!isRecentLocalWrite) {
      latestScoresRef.current = incomingScores;
      if (fb.period) setPeriod(fb.period);
      const running = typeof fb.is_clock_running === "boolean" ? fb.is_clock_running : false;
      const startedAt = typeof fb.clock_started_at === "number" ? fb.clock_started_at : null;
      if (typeof fb.is_clock_running === "boolean") setIsClockRunning(running);
      setClockStartedAt(startedAt);
      if (typeof fb.elapsed_seconds === "number" || (running && startedAt !== null)) {
        const base = typeof fb.elapsed_seconds === "number" ? fb.elapsed_seconds : 0;
        clockBaseElapsedRef.current = base;
        const computed =
          running && startedAt !== null
            ? base + Math.max(0, Math.floor((Date.now() - startedAt) / 1000))
            : base;
        setElapsedSeconds(computed);
      }
      if (typeof fb.stoppage_minutes === "number") setStoppageMinutes(fb.stoppage_minutes);
      if (fb.yellow_cards) setYellowCards(fb.yellow_cards);
      if (fb.red_cards) setRedCards(fb.red_cards);
      if (fb.corners) setCorners(fb.corners);
      if (fb.fouls) setFouls(fb.fouls);
      if (fb.timeouts) setTimeouts(fb.timeouts);
      if (fb.pulling_team === "home" || fb.pulling_team === "away") {
        setPullingTeam(fb.pulling_team);
      }
      if (fb.turnovers) setTurnovers(fb.turnovers);
    }
  }, [matchData.scores]);

  // Local Clock Interval (wall-clock based so app backgrounding/reload never resets or drifts)
  useEffect(() => {
    if (!isClockRunning) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    const syncFromWallClock = () => {
      if (typeof clockStartedAt !== "number") {
        setElapsedSeconds((prev: number) => prev + 1);
        return;
      }
      const next =
        clockBaseElapsedRef.current + Math.max(0, Math.floor((Date.now() - clockStartedAt) / 1000));
      setElapsedSeconds(next);
    };

    if (typeof clockStartedAt === "number") {
      syncFromWallClock();
    }
    timerRef.current = setInterval(syncFromWallClock, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isClockRunning, clockStartedAt]);

  const teamA = matchData.participants?.[0]?.name || "Equipa A";
  const teamB = matchData.participants?.[1]?.name || "Equipa B";

  const formatTime = (totalSecs: number) => {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const formatStoppageElapsed = (extraSecs: number) => {
    const mins = Math.floor(extraSecs / 60);
    const secs = extraSecs % 60;
    return `+${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const regulationEndSeconds =
    matchData?.sport_type !== "Futsal" && !isUltimate
      ? period === "1ª Parte" || period === "1st Half"
        ? 45 * 60
        : period === "2ª Parte" || period === "2nd Half"
        ? 90 * 60
        : null
      : null;
  const isInStoppageTime =
    regulationEndSeconds !== null && elapsedSeconds > regulationEndSeconds;
  const isPeriodComplete =
    matchData?.sport_type === "Futsal" && !isUltimate
      ? (period === "1ª Parte" || period === "1st Half"
          ? elapsedSeconds >= halfMinutes * 60
          : period === "2ª Parte" || period === "2nd Half"
          ? elapsedSeconds >= halfMinutes * 2 * 60
          : false)
      : regulationEndSeconds !== null && elapsedSeconds >= regulationEndSeconds;

  const [periodPulseAnim] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!isPeriodComplete || !canEdit) {
      periodPulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(periodPulseAnim, {
          toValue: 0.65,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(periodPulseAnim, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
      periodPulseAnim.setValue(1);
    };
  }, [isPeriodComplete, canEdit, periodPulseAnim]);
  const stoppageElapsedSeconds = isInStoppageTime
    ? elapsedSeconds - regulationEndSeconds
    : 0;

  const persistFootballState = async (
    updates: any,
    eventData?: Record<string, any>,
    idempotencyKey?: string,
    newStatus?: string
  ) => {
    const snap = latestStateRef.current;
    const currentScores = latestScoresRef.current || matchData?.scores || {};
    const fb = currentScores.football || {};
    const nextGoals: [number, number] = Array.isArray(updates.goals)
      ? [updates.goals[0], updates.goals[1]]
      : [snap.goals.home, snap.goals.away];
    const resolvedRunning =
      typeof updates.is_clock_running === "boolean" ? updates.is_clock_running : snap.isClockRunning;
    const resolvedElapsed =
      typeof updates.elapsed_seconds === "number"
        ? updates.elapsed_seconds
        : resolvedRunning && snap.clockStartedAt !== null
        ? clockBaseElapsedRef.current
        : snap.elapsedSeconds;
    const resolvedStartedAt =
      updates.clock_started_at !== undefined
        ? updates.clock_started_at
        : resolvedRunning
        ? snap.clockStartedAt
        : null;

    localWriteSeqRef.current += 1;
    lastLocalUpdateAtRef.current = Date.now();
    const seq = localWriteSeqRef.current;

    const updated = {
      ...currentScores,
      current: { home: nextGoals[0], away: nextGoals[1] },
      goals: nextGoals,
      football: {
        ...fb,
        goals: nextGoals,
        period: updates.period ?? snap.period,
        elapsed_seconds: resolvedElapsed,
        is_clock_running: resolvedRunning,
        clock_started_at: resolvedStartedAt,
        stoppage_minutes: updates.stoppage_minutes ?? snap.stoppageMinutes,
        yellow_cards: updates.yellow_cards ?? snap.yellowCards,
        red_cards: updates.red_cards ?? snap.redCards,
        corners: updates.corners ?? snap.corners,
        fouls: updates.fouls ?? snap.fouls,
        ...(isUltimate
          ? {
              timeouts: updates.timeouts ?? snap.timeouts,
              pulling_team: updates.pulling_team ?? snap.pullingTeam,
              turnovers: updates.turnovers ?? snap.turnovers,
            }
          : {}),
        ...updates,
        _local_seq: seq,
      },
    };

    latestScoresRef.current = updated;
    onScoresUpdated?.(updated, newStatus);

    if (eventData) {
      const res = await recordMatchEventAtomic(supabase, {
        matchId: matchData.id,
        newScores: updated,
        ...(newStatus ? { newStatus } : {}),
        eventData,
        idempotencyKey,
      });
      if (res?.error) {
        console.warn("[FootballScoreboard] recordMatchEventAtomic failed:", res.error);
        Alert.alert(
          t("common.error") || "Error",
          t("scoreboard.saveError") || "Could not save match update. Please check your connection and try again."
        );
        return res;
      }
      if (res?.data?.scores) {
        latestScoresRef.current = res.data.scores;
        onScoresUpdated?.(res.data.scores, res.data.status);
      }
      return res;
    } else {
      const res = await supabase
        .from("matches")
        .update({ scores: updated, updated_at: new Date().toISOString() })
        .eq("id", matchData.id);
      if (res?.error) {
        console.warn("[FootballScoreboard] direct score update failed:", res.error);
      }
      return res;
    }
  };

  const handleGoal = async (side: "home" | "away") => {
    if (!canEdit) return;
    triggerHaptic("success");
    playSound("tap");

    const updatedGoals = {
      ...latestStateRef.current.goals,
      [side]: latestStateRef.current.goals[side] + 1,
    };
    latestStateRef.current.goals = updatedGoals;
    setGoals(updatedGoals);
    const minute = Math.floor(elapsedSeconds / 60) + 1;
    const idempotencyKey = createIdempotencyKey();

    const nextPullingTeam = isUltimate ? side : pullingTeam;
    if (isUltimate) {
      setPullingTeam(nextPullingTeam);
    }

    try {
      await persistFootballState(
        {
          goals: [updatedGoals.home, updatedGoals.away],
          ...(isUltimate ? { pulling_team: nextPullingTeam } : {}),
        },
        {
          type: "goal",
          side,
          period,
          minute,
          description: isUltimate
            ? `Score by ${side === "home" ? teamA : teamB}`
            : locale === "pt"
            ? `Golo de ${side === "home" ? teamA : teamB}`
            : locale === "es"
            ? `Gol de ${side === "home" ? teamA : teamB}`
            : `Goal by ${side === "home" ? teamA : teamB}`,
        },
        idempotencyKey
      );
      if (isPro && statsMode) {
        setPendingAttribution({
          idempotencyKey,
          side,
          label: isUltimate
            ? `Score (${side === "home" ? teamA : teamB})`
            : `GOAL (${side === "home" ? teamA : teamB})`,
        });
      }
    } catch (e: any) {
      Alert.alert("Erro", "Falha ao registar golo: " + e.message);
    }
  };

  const handleCorrectGoal = async (side: "home" | "away") => {
    if (!canEdit || latestStateRef.current.goals[side] <= 0) return;
    triggerHaptic("light");

    const updatedGoal = Math.max(0, latestStateRef.current.goals[side] - 1);
    const updatedGoals = { ...latestStateRef.current.goals, [side]: updatedGoal };
    latestStateRef.current.goals = updatedGoals;
    setGoals(updatedGoals);

    await persistFootballState(
      { goals: [updatedGoals.home, updatedGoals.away] },
      {
        type: "correct_goal",
        side,
        goals: [updatedGoals.home, updatedGoals.away],
      }
    );
  };

  const handleCard = async (side: "home" | "away", cardType: "yellow" | "red") => {
    if (!canEdit) return;
    triggerHaptic("heavy");
    playSound("chime");
    const minute = Math.floor(elapsedSeconds / 60) + 1;
    const idempotencyKey = createIdempotencyKey();

    if (cardType === "yellow") {
      const updated = {
        ...latestStateRef.current.yellowCards,
        [side]: latestStateRef.current.yellowCards[side] + 1,
      };
      latestStateRef.current.yellowCards = updated;
      setYellowCards(updated);
      await persistFootballState(
        { yellow_cards: updated },
        { type: "card", card: "yellow", side, period: latestStateRef.current.period, minute },
        undefined,
        idempotencyKey
      );
    } else {
      const updated = {
        ...latestStateRef.current.redCards,
        [side]: latestStateRef.current.redCards[side] + 1,
      };
      latestStateRef.current.redCards = updated;
      setRedCards(updated);
      await persistFootballState(
        { red_cards: updated },
        { type: "card", card: "red", side, period: latestStateRef.current.period, minute },
        undefined,
        idempotencyKey
      );
    }

    if (isPro && statsMode) {
      setPendingAttribution({
        idempotencyKey,
        side,
        label: `${cardType === "red" ? "Red Card" : "Yellow Card"} (${side === "home" ? teamA : teamB})`,
        noAssist: true,
        kind: "card",
        card: cardType,
      });
    }
  };

  const handleStat = async (side: "home" | "away", statType: "corner" | "foul") => {
    if (!canEdit) return;
    triggerHaptic("light");
    const minute = Math.floor(elapsedSeconds / 60) + 1;

    if (statType === "corner") {
      const updated = {
        ...latestStateRef.current.corners,
        [side]: latestStateRef.current.corners[side] + 1,
      };
      latestStateRef.current.corners = updated;
      setCorners(updated);
      await persistFootballState(
        { corners: updated },
        { type: "corner", side, period: latestStateRef.current.period, minute }
      );
    } else {
      const updated = {
        ...latestStateRef.current.fouls,
        [side]: latestStateRef.current.fouls[side] + 1,
      };
      latestStateRef.current.fouls = updated;
      setFouls(updated);
      await persistFootballState(
        { fouls: updated },
        { type: "foul", side, period: latestStateRef.current.period, minute }
      );
    }
  };

  const toggleClock = async () => {
    if (!canEdit) return;
    triggerHaptic("medium");
    playSound("chime");

    const nextRunning = !latestStateRef.current.isClockRunning;
    const nextElapsed = latestStateRef.current.elapsedSeconds;
    const nextStartedAt = nextRunning ? Date.now() : null;
    clockBaseElapsedRef.current = nextElapsed;
    latestStateRef.current.isClockRunning = nextRunning;
    latestStateRef.current.clockStartedAt = nextStartedAt;
    setIsClockRunning(nextRunning);
    setClockStartedAt(nextStartedAt);
    await persistFootballState(
      {
        is_clock_running: nextRunning,
        elapsed_seconds: nextElapsed,
        clock_started_at: nextStartedAt,
      },
      {
        type: "clock_toggle",
        is_running: nextRunning,
        elapsed_seconds: nextElapsed,
        timer_started_at: nextStartedAt,
      },
      undefined,
      nextRunning && matchData?.status === "scheduled" ? "ongoing" : undefined
    );
  };

  const addStoppage = async () => {
    if (!canEdit) return;
    triggerHaptic("light");
    const next = latestStateRef.current.stoppageMinutes + 1;
    latestStateRef.current.stoppageMinutes = next;
    setStoppageMinutes(next);
    await persistFootballState(
      { stoppage_minutes: next },
      { type: "stoppage_update", stoppage_minutes: next }
    );
  };

  const availablePeriods = isUltimate
    ? ["1ª Parte", "Intervalo", "2ª Parte"]
    : ["1ª Parte", "Intervalo", "2ª Parte", "Prolongamento", "Penáltis"];

  const handleSelectPeriod = async (nextPeriod: string) => {
    if (!canEdit) return;
    setPeriodMenuOpen(false);
    triggerHaptic("medium");
    playSound("chime");

    const halfMins = rules?.half_minutes ?? (matchData?.sport_type === "Futsal" ? 20 : 45);
    setPeriod(nextPeriod);
    let nextElapsed = elapsedSeconds;
    let nextStoppage = stoppageMinutes;
    let nextRunning = isClockRunning;
    let nextClockStartedAt: number | null = nextRunning ? Date.now() : null;
    if (nextPeriod === "Intervalo" || nextPeriod === "Penáltis" || nextPeriod === "Fim do Jogo") {
      nextRunning = false;
      nextClockStartedAt = null;
      setIsClockRunning(false);
    } else if (nextPeriod === "2ª Parte") {
      nextElapsed = halfMins * 60;
      nextStoppage = 0;
      setElapsedSeconds(nextElapsed);
      setStoppageMinutes(0);
    }
    clockBaseElapsedRef.current = nextElapsed;
    setClockStartedAt(nextClockStartedAt);
    await persistFootballState(
      {
        period: nextPeriod,
        elapsed_seconds: nextElapsed,
        stoppage_minutes: nextStoppage,
        is_clock_running: nextRunning,
        clock_started_at: nextClockStartedAt,
      },
      {
        type: "period_change",
        period: nextPeriod,
        elapsed_seconds: nextElapsed,
      }
    );
  };

  const handlePeriodCycle = async () => {
    if (!canEdit) return;
    setPeriodMenuOpen(true);
  };

  const handleFinalizeMatch = () => {
    if (!canEdit) return;
    Alert.alert(
      t("scoreboard.endMatchTitle") || "Terminar Jogo",
      t("scoreboard.endMatchConfirm", { sport: "Futebol" }) || "Tens a certeza que queres terminar este jogo de Futebol?",
      [
        { text: t("common.cancel") || "Cancelar", style: "cancel" },
        {
          text: t("scoreboard.endMatch") || "Terminar",
          style: "destructive",
          onPress: async () => {
            setIsClockRunning(false);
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

  const handleTurnover = async (side: "home" | "away") => {
    if (!canEdit || !isUltimate) return;
    triggerHaptic("light");
    const updated = { ...turnovers, [side]: turnovers[side] + 1 };
    setTurnovers(updated);
    const minute = Math.floor(elapsedSeconds / 60) + 1;
    await persistFootballState(
      { turnovers: updated },
      { type: "turnover", side, period, minute }
    );
  };

  const handleUltimateTimeout = async (side: "home" | "away") => {
    if (!canEdit || !isUltimate || timeouts[side] <= 0) return;
    triggerHaptic("medium");
    const updated = { ...timeouts, [side]: Math.max(0, timeouts[side] - 1) };
    setTimeouts(updated);
    const minute = Math.floor(elapsedSeconds / 60) + 1;
    await persistFootballState(
      { timeouts: updated },
      { type: "timeout", side, period, minute }
    );
  };

  const handleTogglePull = async (side: "home" | "away") => {
    if (!canEdit || !isUltimate) return;
    triggerHaptic("light");
    setPullingTeam(side);
    await persistFootballState(
      { pulling_team: side },
      { type: "pull_change", side, period }
    );
  };

  const btnStyle = isTablet ? styles.railBtnTablet : styles.railBtnCompact;
  const periodLabel = formatFootballPeriodLabel(period, locale);

  const renderPullBadge = (side: "home" | "away") =>
    isUltimate ? (
      <TouchableOpacity
        testID={`btn-pull-${side}`}
        style={[
          styles.badgePill,
          pullingTeam === side && styles.pullActivePill,
        ]}
        onPress={() => handleTogglePull(side)}
        disabled={!canEdit}
        activeOpacity={0.75}
      >
        <Text
          style={[
            styles.badgeText,
            pullingTeam === side && styles.pullActiveText,
          ]}
        >
          {pullingTeam === side
            ? `● ${t("scoreboard.football.pulling")}`
            : t("scoreboard.football.offense")}
        </Text>
      </TouchableOpacity>
    ) : null;

  const renderSideActions = (side: "home" | "away") =>
    canEdit ? (
      <>
        <ScoreboardActionButton
          testID={`btn-goal-${side}`}
          variant="primary"
          icon="add"
          label={isUltimate ? t("scoreboard.football.pointShort") : t("scoreboard.football.goalShort")}
          onPress={() => handleGoal(side)}
          style={btnStyle}
        />
        <ScoreboardActionButton
          testID={`btn-undo-${side}`}
          variant="secondary"
          icon="arrow-undo"
          label={t("scoreboard.undo") || "-1"}
          onPress={() => handleCorrectGoal(side)}
          style={btnStyle}
        />
        {isUltimate ? (
          <>
            <ScoreboardActionButton
              testID={`btn-turnover-${side}`}
              variant="secondary"
              icon="repeat"
              label={t("scoreboard.football.turnoverShort")}
              onPress={() => handleTurnover(side)}
              style={btnStyle}
            />
            <ScoreboardActionButton
              testID={`btn-timeout-${side}`}
              variant="secondary"
              icon="timer-outline"
              label={t("scoreboard.football.timeoutShortLabel")}
              disabled={timeouts[side] <= 0}
              onPress={() => handleUltimateTimeout(side)}
              style={btnStyle}
            />
          </>
        ) : (
          <>
            <ScoreboardActionButton
              testID={`btn-yc-${side}`}
              variant="warning"
              label={t("scoreboard.football.ycShort")}
              onPress={() => handleCard(side, "yellow")}
              style={btnStyle}
            />
            <ScoreboardActionButton
              testID={`btn-rc-${side}`}
              variant="danger"
              label={t("scoreboard.football.rcShort")}
              onPress={() => handleCard(side, "red")}
              style={btnStyle}
            />
            <ScoreboardActionButton
              testID={`btn-corner-${side}`}
              variant="secondary"
              label={"+C"}
              onPress={() => handleStat(side, "corner")}
              style={btnStyle}
            />
            <ScoreboardActionButton
              testID={`btn-foul-${side}`}
              variant="secondary"
              label={"+F"}
              onPress={() => handleStat(side, "foul")}
              style={btnStyle}
            />
          </>
        )}
      </>
    ) : undefined;

  const renderTeamPills = (side: "home" | "away") =>
    isUltimate ? (
      <>
        <View style={styles.badgePill}>
          <Text style={styles.badgeText}>
            TO: <Text style={styles.digitalBadgeNum}>{timeouts[side]}/2</Text>
          </Text>
        </View>
        <View style={styles.badgePill}>
          <Text style={styles.badgeText}>
            Turnovers:{" "}
            <Text style={styles.digitalBadgeNum}>{turnovers[side]}</Text>
          </Text>
        </View>
      </>
    ) : (
      <>
        {yellowCards[side] > 0 && (
          <View style={[styles.badgePill, styles.yellowPill]}>
            <Text style={styles.yellowText}>
              YC: <Text style={styles.digitalBadgeNum}>{yellowCards[side]}</Text>
            </Text>
          </View>
        )}
        {redCards[side] > 0 && (
          <View style={[styles.badgePill, styles.redPill]}>
            <Text style={styles.redText}>
              RC: <Text style={styles.digitalBadgeNum}>{redCards[side]}</Text>
            </Text>
          </View>
        )}
        <View style={styles.badgePill}>
          <Text style={styles.badgeText}>
            {t("scoreboard.football.corners")}:{" "}
            <Text style={styles.digitalBadgeNum}>{corners[side]}</Text>
          </Text>
        </View>
        <View style={styles.badgePill}>
          <Text style={styles.badgeText}>
            {t("scoreboard.football.fouls")}:{" "}
            <Text style={styles.digitalBadgeNum}>{fouls[side]}</Text>
          </Text>
        </View>
      </>
    );

  return (
    <View style={{ flex: 1 }}>
      <ScoreboardMainCard
        compactHeader={{
          sportType: matchData.sport_type,
          sportLabel: getSportTranslation(matchData.sport_type, t),
          eventName,
          headerActions:
            canEdit && isPro ? (
              <TouchableOpacity
                testID="stats-toggle-btn"
                style={[
                  styles.headerStatsBtn,
                  isTablet && styles.headerStatsBtnTablet,
                  statsMode && styles.headerStatsBtnActive,
                ]}
                onPress={() => setStatsMode((prev) => !prev)}
                activeOpacity={0.75}
              >
                <Ionicons
                  name="stats-chart"
                  size={isTablet ? 14 : 12}
                  color={statsMode ? ScoreBoardTheme.surfaceContainerLowest : ScoreBoardTheme.onSurfaceVariant}
                />
                <Text
                  style={[
                    styles.headerStatsText,
                    isTablet && styles.headerStatsTextTablet,
                    statsMode && styles.headerStatsTextActive,
                  ]}
                >
                  {statsMode ? "Stats: ON" : "Stats: OFF"}
                </Text>
              </TouchableOpacity>
            ) : undefined,
          onFinish: canEdit ? handleFinalizeMatch : undefined,
          finishLabel: t("scoreboard.endMatch") || "Terminar",
        }}
        leftActions={renderSideActions("home")}
      left={
        <ScoreboardTeamColumn
          teamName={teamA}
          subLabel={renderPullBadge("home")}
          score={goals.home}
          pills={renderTeamPills("home")}
        />
      }
      center={
        <View style={styles.centerColumn}>
          <Animated.View style={{ opacity: isPeriodComplete && canEdit ? periodPulseAnim : 1 }}>
            <TouchableOpacity
              testID="period-cycle-btn"
              style={[styles.periodPill, isPeriodComplete && canEdit && styles.periodPillAlert]}
              onPress={handlePeriodCycle}
              disabled={!canEdit}
              activeOpacity={0.75}
            >
              <Text style={[styles.periodPillText, isPeriodComplete && canEdit && styles.periodPillTextAlert]}>
                {periodLabel}
              </Text>
              <Ionicons
                name="chevron-down"
                size={12}
                color={isPeriodComplete && canEdit ? "#ffffff" : ScoreBoardTheme.onSurfaceVariant}
              />
            </TouchableOpacity>
          </Animated.View>

          {isUltimate && (
            <View style={styles.targetBadge}>
              <Text style={styles.targetBadgeText}>
                {locale === "pt"
                  ? `Até ${ultimateTarget} · Int ${ultimateHalftime}`
                  : `First to ${ultimateTarget} · HT ${ultimateHalftime}`}
              </Text>
            </View>
          )}

          <TouchableOpacity
            style={[styles.clockBox, isClockRunning && styles.clockBoxRunning]}
            onPress={toggleClock}
            disabled={!canEdit}
            activeOpacity={0.75}
          >
            <Text
              style={[
                styles.clockDigital,
                isClockRunning && styles.clockDigitalRunning,
                isInStoppageTime && styles.clockDigitalStoppage,
              ]}
            >
              {isInStoppageTime && regulationEndSeconds !== null
                ? formatTime(regulationEndSeconds)
                : formatTime(elapsedSeconds)}
            </Text>
            {isInStoppageTime && (
              <Text style={styles.clockStoppageElapsed}>
                {formatStoppageElapsed(stoppageElapsedSeconds)}
              </Text>
            )}
          </TouchableOpacity>

          <View style={styles.clockControlsRow}>
            {canEdit && (
              <TouchableOpacity
                style={styles.clockToggleBtn}
                onPress={toggleClock}
                activeOpacity={0.75}
              >
                <Ionicons
                  name={isClockRunning ? "pause" : "play"}
                  size={12}
                  color={ScoreBoardTheme.onSurface}
                />
                <Text style={styles.clockToggleText}>
                  {isClockRunning
                    ? t("scoreboard.football.pauseClock")
                    : t("scoreboard.football.startClock")}
                </Text>
              </TouchableOpacity>
            )}

            {!isUltimate && (
              <TouchableOpacity
                style={styles.stoppagePill}
                onPress={addStoppage}
                disabled={!canEdit}
                activeOpacity={0.75}
              >
                <Text style={styles.stoppageText}>
                  {t("scoreboard.football.stoppageShort", {
                    min: stoppageMinutes,
                  }) || `Comp: +${stoppageMinutes}m`}
                </Text>
              </TouchableOpacity>
            )}

            {canEdit && (
              <TouchableOpacity
                style={styles.stoppagePill}
                onPress={() => setSubModalVisible(true)}
                activeOpacity={0.75}
              >
                <Text style={styles.stoppageText}>Sub</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      }
      right={
        <ScoreboardTeamColumn
          teamName={teamB}
          subLabel={renderPullBadge("away")}
          score={goals.away}
          pills={renderTeamPills("away")}
        />
      }
      rightActions={renderSideActions("away")}
      />

      {canEdit && (
        <ScoreAttributionBar
          matchId={matchData.id}
          sportType={matchData.sport_type || "Football"}
          pending={pendingAttribution}
          players={
            pendingAttribution
              ? getEligibleScorerPlayers(
                  rosters[pendingAttribution.side === "home" ? 0 : 1],
                  enteredSubs[pendingAttribution.side]
                )
              : []
          }
          onDismiss={() => setPendingAttribution(null)}
          onAttributed={(p, playerName) => {
            if (p.kind === "card" && p.card === "red") {
              const nextSentOff = {
                ...sentOffPlayers,
                [p.side]: Array.from(new Set([...sentOffPlayers[p.side], playerName])),
              };
              setSentOffPlayers(nextSentOff);
              void persistFootballState({ sent_off: nextSentOff });
            }
          }}
          onPlayerAdded={(side, player) => {
            const idx = side === "home" ? 0 : 1;
            setRosters((prev) => {
              const next: [RosterPlayer[], RosterPlayer[]] = [prev[0], prev[1]];
              if (!next[idx].some((p) => p.name.toLowerCase() === player.name.toLowerCase())) {
                next[idx] = [...next[idx], player];
              }
              return next;
            });
          }}
        />
      )}

      <SubstitutionModal
        visible={subModalVisible}
        onClose={() => setSubModalVisible(false)}
        teamNames={[teamA, teamB]}
        rosters={rosters}
        maxSubstitutions={rules?.max_substitutions ?? matchData?.settings?.max_substitutions ?? null}
        substitutionsUsed={substitutionsUsed}
        enteredSubs={enteredSubs}
        exitedSubs={exitedSubs}
        sentOffPlayers={sentOffPlayers}
        onSubmit={(side, playerOut, playerIn) => {
          const minute = Math.floor(elapsedSeconds / 60) + 1;
          const nextSubs = { ...substitutionsUsed, [side]: substitutionsUsed[side] + 1 };
          const nextEntered = {
            ...enteredSubs,
            [side]: Array.from(new Set([...enteredSubs[side], playerIn])),
          };
          const nextExited = {
            ...exitedSubs,
            [side]: Array.from(new Set([...exitedSubs[side], playerOut])),
          };
          setSubstitutionsUsed(nextSubs);
          setEnteredSubs(nextEntered);
          setExitedSubs(nextExited);
          void persistFootballState(
            {
              substitutions_used: nextSubs,
              entered_subs: nextEntered,
              exited_subs: nextExited,
            },
            {
              type: "substitution",
              side,
              period,
              minute,
              player_out: playerOut,
              player_in: playerIn,
            }
          );
        }}
      />

      <Modal
        visible={periodMenuOpen}
        transparent
        animationType="fade"
        supportedOrientations={["portrait", "portrait-upside-down", "landscape", "landscape-left", "landscape-right"]}
        onRequestClose={() => setPeriodMenuOpen(false)}
      >
        <TouchableOpacity
          style={styles.periodModalOverlay}
          activeOpacity={1}
          onPress={() => setPeriodMenuOpen(false)}
        >
          <View style={styles.periodModalCard}>
            <Text style={styles.periodModalTitle}>
              {locale === "pt" ? "Período" : locale === "es" ? "Periodo" : "Period"}
            </Text>
            {availablePeriods.map((p) => {
              const selected = p === period;
              return (
                <TouchableOpacity
                  key={p}
                  style={[styles.periodOption, selected && styles.periodOptionActive]}
                  onPress={() => void handleSelectPeriod(p)}
                >
                  <Text
                    style={[
                      styles.periodOptionText,
                      selected && styles.periodOptionTextActive,
                    ]}
                  >
                    {formatFootballPeriodLabel(p, locale)}
                  </Text>
                  {selected && (
                    <Ionicons name="checkmark" size={16} color={ScoreBoardTheme.onSurface} />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  railBtnCompact: {
    minWidth: 46,
    height: 36,
    paddingHorizontal: 6,
  },
  railBtnTablet: {
    minWidth: 68,
    height: 58,
    paddingHorizontal: 10,
    borderRadius: 14,
  },
  headerStatsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
  },
  headerStatsBtnTablet: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
  },
  headerStatsBtnActive: {
    backgroundColor: ScoreBoardTheme.onSurface,
    borderColor: ScoreBoardTheme.onSurface,
  },
  headerStatsText: {
    fontSize: 11,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  headerStatsTextTablet: {
    fontSize: 12,
  },
  headerStatsTextActive: {
    color: ScoreBoardTheme.surfaceContainerLowest,
  },
  periodModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  periodModalCard: {
    width: "100%",
    maxWidth: 280,
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    padding: 12,
    gap: 4,
  },
  periodModalTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: ScoreBoardTheme.textMuted,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  periodOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
  },
  periodOptionActive: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
  },
  periodOptionText: {
    fontSize: 14,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  periodOptionTextActive: {
    color: ScoreBoardTheme.onSurface,
    fontWeight: "600",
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
  yellowPill: {
    borderColor: "rgba(251, 191, 36, 0.3)",
  },
  yellowText: {
    fontSize: 10,
    color: "#fcd34d",
    fontWeight: "700",
  },
  redPill: {
    borderColor: "rgba(244, 63, 94, 0.3)",
  },
  redText: {
    fontSize: 10,
    color: "#fda4af",
    fontWeight: "700",
  },
  centerColumn: {
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 4,
  },
  periodPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  periodPillText: {
    fontSize: 11,
    fontWeight: "700",
    color: ScoreBoardTheme.onSurface,
  },
  periodPillAlert: {
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    borderColor: "rgba(255, 255, 255, 0.85)",
    shadowColor: "#ffffff",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  periodPillTextAlert: {
    color: "#ffffff",
  },
  clockBox: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  clockBoxRunning: {
    borderColor: ScoreBoardTheme.onSurfaceVariant,
  },
  clockDigital: {
    fontFamily: "Digital7Mono",
    fontSize: 30,
    lineHeight: 34,
    color: ScoreBoardTheme.onSurface,
    fontVariant: ["tabular-nums"],
  },
  clockDigitalRunning: {
    color: ScoreBoardTheme.onSurface,
  },
  clockDigitalStoppage: {
    color: ScoreBoardTheme.onSurface,
  },
  clockStoppageElapsed: {
    fontFamily: "Digital7Mono",
    fontSize: 13,
    color: ScoreBoardTheme.tertiary,
    textAlign: "center",
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  clockControlsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  clockToggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  clockToggleText: {
    fontSize: 11,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurface,
  },
  stoppagePill: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  stoppageText: {
    fontSize: 10,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  pullActivePill: {
    backgroundColor: ScoreBoardTheme.onSurface,
    borderColor: ScoreBoardTheme.onSurface,
  },
  pullActiveText: {
    color: ScoreBoardTheme.surfaceContainerLowest,
    fontWeight: "600",
  },
  targetBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: ScoreBoardTheme.surfaceContainerLow,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  targetBadgeText: {
    fontSize: 10,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurfaceVariant,
    fontVariant: ["tabular-nums"],
  },
});
