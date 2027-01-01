import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Share,
  Alert,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useAuth } from "@/components/AuthProvider";
import { useLanguage } from "@/lib/i18n";
import { mapErrorToUserMessage } from "@/lib/errors/mapError";
import { useFollow } from "@/lib/hooks/useFollow";
import { useBlockedUsers } from "@/lib/hooks/useBlockedUsers";
import { TopBar } from "@/components/TopBar";
import { FollowButton, SportFavoriteButton } from "@/components/FollowButton";
import { ShareQrModal } from "@/components/ShareQrModal";
import { ReportModal } from "@/components/ReportModal";
import { RosterModal } from "@/components/RosterModal";
import { ProUpgradeModal } from "@/components/ProUpgradeModal";
import { EventAttributionModal, type EditableGoalEvent } from "@/components/scoreboard/ScoreAttributionBar";
import {
  extractEnteredSubNames,
  getEligibleScorerPlayers,
  isTeamRosterSport,
  splitRosterByRole,
  type RosterPlayer,
} from "@/lib/rosters/roster";
import { RuleModal } from "@/components/RuleModal";
import { MatchAtmosphereBackground } from "@/components/match/MatchAtmosphereBackground";
import { ScoreProgressBreakdown } from "@/components/match/ScoreProgressBreakdown";
import { SpiritScoreCard } from "@/components/match/SpiritScoreCard";
import { StreamOverlayModal } from "@/components/match/StreamOverlayModal";
import { computeMatchStats, computePlayerStats } from "@/lib/stats/computeMatchStats";
import { findMatchScheduleConflicts } from "@/lib/tournaments/scheduleConflicts";
import { getMatchEventName } from "@/lib/utils/matchEventName";
import { formatVersusTitle } from "@/lib/utils/formatName";
import { isGoalBasedSport, isRacketGameSport } from "@/lib/sports";
import { MatchDetailSkeleton } from "@/components/common/Skeleton";
import { supabase } from "@/lib/supabase/client";
import { ScoreBoardTheme, Colors, Spacing } from "@/constants/theme";

function formatMatchFootballClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function formatMatchFootballPeriod(period: string, locale: string): string {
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

function computeLiveFootballElapsed(fb: any, nowMs: number): number {
  const base = typeof fb?.elapsed_seconds === "number" ? fb.elapsed_seconds : 0;
  if (fb?.is_clock_running && typeof fb?.clock_started_at === "number") {
    return base + Math.max(0, Math.floor((nowMs - fb.clock_started_at) / 1000));
  }
  return base;
}

export default function MatchDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t, locale } = useLanguage();
  const { user } = useAuth();
  const { isFollowing, toggleFollow, isMuted, toggleMute } = useFollow();
  const { isBlocked, blockUser, unblockUser } = useBlockedUsers();
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const [match, setMatch] = useState<any | null>(null);

  useEffect(() => {
    if (!isGoalBasedSport(match?.sport_type)) return;
    const fb = match?.scores?.football;
    setFootballClockSeconds(computeLiveFootballElapsed(fb, Date.now()));
    if (
      match?.status === "completed" ||
      !fb?.is_clock_running ||
      typeof fb?.clock_started_at !== "number"
    ) {
      return;
    }
    const interval = setInterval(() => {
      setFootballClockSeconds(computeLiveFootballElapsed(fb, Date.now()));
    }, 1000);
    return () => clearInterval(interval);
  }, [
    match?.sport_type,
    match?.status,
    match?.scores?.football?.elapsed_seconds,
    match?.scores?.football?.is_clock_running,
    match?.scores?.football?.clock_started_at,
    match?.scores?.football?.period,
  ]);
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Tabs: progress, rules, official
  const [activeTab, setActiveTab] = useState<"progress" | "stats" | "lineups" | "rules" | "official" | "spirit">("progress");
  const [subscriptionTier, setSubscriptionTier] = useState<string>("free");
  const [proModalVisible, setProModalVisible] = useState(false);
  const [obsModalVisible, setObsModalVisible] = useState(false);
  const [footballClockSeconds, setFootballClockSeconds] = useState(0);

  useEffect(() => {
    if (!user?.id) {
      setSubscriptionTier("free");
      return;
    }
    let cancelled = false;
    supabase
      .from("users")
      .select("subscription_tier")
      .eq("id", user.id)
      .single()
      .then(({ data }) => {
        if (!cancelled && data?.subscription_tier) {
          setSubscriptionTier(data.subscription_tier);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // Modals & Tools
  const [ruleModalVisible, setRuleModalVisible] = useState(false);
  const [umpireSearch, setUmpireSearch] = useState("");
  const [umpireSearchResults, setUmpireSearchResults] = useState<any[]>([]);
  const [searchingUmpire, setSearchingUmpire] = useState(false);
  const [startingMatch, setStartingMatch] = useState(false);

  const matchIdStr = (Array.isArray(id) ? id[0] : id) || "";
  const following = isFollowing(matchIdStr, "match");
  const [menuOpen, setMenuOpen] = useState(false);
  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [rosterModalVisible, setRosterModalVisible] = useState(false);
  const [editingGoalEvent, setEditingGoalEvent] = useState<EditableGoalEvent | null>(null);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [deletingMatch, setDeletingMatch] = useState(false);
  const tabMetricsRef = useRef({ layoutWidth: 0, contentWidth: 0, offsetX: 0 });
  const [tabScrollFade, setTabScrollFade] = useState({ left: false, right: false });

  const updateTabScrollFade = useCallback(() => {
    const { layoutWidth, contentWidth, offsetX } = tabMetricsRef.current;
    const maxOffset = Math.max(0, contentWidth - layoutWidth);
    const left = offsetX > 4;
    const right = maxOffset > 4 && offsetX < maxOffset - 4;
    setTabScrollFade((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right }
    );
  }, []);

  // Fetch match details and events
  const fetchMatch = useCallback(async () => {
    if (!matchIdStr) return;
    try {
      const [matchRes, eventsRes] = await Promise.all([
        supabase
          .from("matches")
          .select("id, tournament_id, organizer_id, umpire_id, umpire_invite_status, sport_type, status, participants, scores, settings, round_number, match_order, bracket_type, group_label, court, location_city, location_country, scheduled_at, created_at, updated_at, tournaments(name, organizer_id, location_city, location_country), organizer:users!organizer_id(id, username)")
          .eq("id", matchIdStr)
          .single(),
        supabase
          .from("match_events")
          .select("id, match_id, idempotency_key, event_data, created_at")
          .eq("match_id", matchIdStr)
          .order("created_at", { ascending: false }),
      ]);

      if (matchRes.error) {
        console.warn("Failed to fetch match:", matchRes.error);
      }

      if (matchRes.data) {
        let organizerData: { id?: string; username?: string } | null =
          (matchRes.data as any).organizer ?? null;
        const ownerId =
          matchRes.data.organizer_id || (matchRes.data.tournaments as any)?.organizer_id;
        if (!organizerData && ownerId) {
          const { data: oData } = await supabase
            .from("users")
            .select("id, username")
            .eq("id", ownerId)
            .maybeSingle();
          organizerData = oData;
        }
        let umpireData: { id?: string; username?: string } | null = null;
        if (matchRes.data.umpire_id) {
          const { data: uData } = await supabase
            .from("users")
            .select("id, username")
            .eq("id", matchRes.data.umpire_id)
            .maybeSingle();
          umpireData = uData;
        }
        setMatch({ ...matchRes.data, organizer: organizerData, umpire: umpireData });
      }
      if (eventsRes.data) {
        setEvents(eventsRes.data);
      }
    } catch (e) {
      console.warn("Failed to fetch match:", e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [matchIdStr]);

  const hasMountedRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (!hasMountedRef.current) {
        hasMountedRef.current = true;
        return;
      }
      fetchMatch();
    }, [fetchMatch])
  );

  useEffect(() => {
    fetchMatch();
  }, [fetchMatch, user?.id]);

  useEffect(() => {

    // Subscribe to match broadcast & table events in realtime
    const matchChannel = supabase
      .channel(`match:${matchIdStr}`)
      .on(
        "broadcast",
        { event: "score_update" },
        (response: any) => {
          const payload = response?.payload;
          if (payload && payload.match_id === matchIdStr) {
            setMatch((prev: any) => ({
              ...prev,
              scores: payload.scores ?? prev?.scores,
              status: payload.status ?? prev?.status,
            }));
            if (payload.event_data) {
              setEvents((prev) => [
                {
                  id: `broadcast-${Date.now()}-${Math.random()}`,
                  match_id: payload.match_id,
                  event_data: payload.event_data,
                  created_at: new Date().toISOString(),
                },
                ...prev,
              ]);
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(matchChannel);
    };
  }, [fetchMatch, matchIdStr]);

  // Permissions
  const isOrganizer = Boolean(
    user?.id && match?.organizer_id && user.id === match.organizer_id
  );
  const isUmpire = Boolean(
    user?.id && match?.umpire_id === user.id && match?.umpire_invite_status === "accepted"
  );
  const canStart = isOrganizer || isUmpire;
  const isOngoing = match?.status === "ongoing";
  const isCompleted = match?.status === "completed";

  // Share functionality
  const handleShare = async () => {
    try {
      const shareUrl = `https://skorbrd.com/match/${matchIdStr}`;
      await Share.share({
        message: `Acompanha o jogo ${match?.participants?.[0]?.name || "Equipa A"} vs ${
          match?.participants?.[1]?.name || "Equipa B"
        } em direto no ScoreBoard: ${shareUrl}`,
        url: shareUrl,
      });
    } catch (e) {
      console.warn("Share error:", e);
    }
  };

  // Start Scoreboard
  const handleStartScoreboard = async () => {
    if (!canStart) return;
    setStartingMatch(true);
    try {
      if (match.status === "scheduled") {
        const { error } = await supabase
          .from("matches")
          .update({ status: "ongoing" })
          .eq("id", matchIdStr);
        if (error) throw error;
      }
      router.push(`/match/${matchIdStr}/scoreboard` as any);
    } catch (e: any) {
      Alert.alert(
        t("matchDetail.errorTitle"),
        mapErrorToUserMessage(
          e,
          locale,
          t("matchDetail.couldNotStartScoreboard")
        )
      );
    } finally {
      setStartingMatch(false);
    }
  };

  // Search Umpires
  const searchUmpires = async (query: string) => {
    if (!isOrganizer) return;
    setUmpireSearch(query);
    if (query.trim().length < 2) {
      setUmpireSearchResults([]);
      return;
    }
    setSearchingUmpire(true);
    try {
      const trimmed = query.trim();
      if (trimmed.length < 3) {
        setUmpireSearchResults([]);
        return;
      }
      const { data, error } = await supabase.rpc("search_umpires", {
        p_query: trimmed,
      });
      if (!error && data) {
        setUmpireSearchResults(data);
      } else {
        setUmpireSearchResults([]);
      }
    } catch (e) {
      console.warn("Umpire search error:", e);
    } finally {
      setSearchingUmpire(false);
    }
  };

  const warnScheduleConflicts = async (updated: {
    id: string;
    status?: string | null;
    court?: string | null;
    scheduled_at?: string | null;
    umpire_id?: string | null;
    tournament_id?: string | null;
  }) => {
    if (!updated.tournament_id || !updated.scheduled_at) return;
    const { data: siblings } = await supabase
      .from("matches")
      .select("id, status, court, scheduled_at, umpire_id, participants")
      .eq("tournament_id", updated.tournament_id);

    if (!siblings) return;
    const conflicts = findMatchScheduleConflicts(updated, siblings);
    if (conflicts.length === 0) return;

    const first = conflicts[0];
    Alert.alert(
      t("matchDetail.scheduleOverlapTitle"),
      first.type === "court"
        ? t("matchDetail.courtOverlapWarning", {
            court: first.court || "This court",
            match: first.otherMatchLabel,
          })
        : t("matchDetail.refereeOverlapWarning", {
            match: first.otherMatchLabel,
          })
    );
  };

  // Assign Umpire
  const assignUmpire = async (umpireId: string | null) => {
    if (!isOrganizer) return;
    try {
      const { error } = await supabase.rpc("appoint_match_umpire", {
        p_match_id: matchIdStr,
        p_new_umpire_id: umpireId,
      });
      if (error) throw error;
      setUmpireSearch("");
      setUmpireSearchResults([]);
      fetchMatch();
      Alert.alert(
        t("matchDetail.successTitle"),
        umpireId
          ? t("matchDetail.refereeAppointedSuccess")
          : t("match.umpireUnassigned")
      );
      if (umpireId) {
        void warnScheduleConflicts({
          id: matchIdStr,
          status: match?.status,
          court: match?.court,
          scheduled_at: match?.scheduled_at,
          umpire_id: umpireId,
          tournament_id: match?.tournament_id,
        });
      }
    } catch (e: any) {
      Alert.alert(t("matchDetail.errorTitle"), mapErrorToUserMessage(e, locale));
    }
  };

  // Save Rules
  const handleSaveRules = async (
    rules: Record<string, any>,
    court: string | null,
    location?: { city: string | null; country: string | null }
  ) => {
    if (!isOrganizer) return;
    const { error } = await supabase
      .from("matches")
      .update({
        settings: rules,
        court: court,
        ...(location
          ? {
              location_city: location.city,
              location_country: location.country,
            }
          : {}),
      })
      .eq("id", matchIdStr);
    if (error) throw error;
    fetchMatch();
    void warnScheduleConflicts({
      id: matchIdStr,
      status: match?.status,
      court,
      scheduled_at: match?.scheduled_at,
      umpire_id: match?.umpire_id,
      tournament_id: match?.tournament_id,
    });
  };

  // Delete Match
  const handleDeleteMatch = () => {
    if (!isOrganizer) return;
    setDeleteModalVisible(true);
  };

  const confirmDeleteMatch = async () => {
    if (!isOrganizer || deletingMatch) return;
    setDeletingMatch(true);
    try {
      const { error } = await supabase
        .from("matches")
        .delete()
        .eq("id", matchIdStr);
      if (error) throw error;
      setDeleteModalVisible(false);
      router.back();
    } catch (e: any) {
      setDeleteModalVisible(false);
      Alert.alert(
        t("matchDetail.errorTitle"),
        mapErrorToUserMessage(e, locale)
      );
    } finally {
      setDeletingMatch(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <MatchDetailSkeleton />
      </SafeAreaView>
    );
  }

  if (!match) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Ionicons name="alert-circle-outline" size={48} color="#ef4444" />
          <Text style={styles.errorTitle}>{t("match.notFound") || "Jogo não encontrado"}</Text>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
            <Text style={styles.backBtnText}>{t("common.back") || "Voltar"}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const teamAName = match.participants?.[0]?.name || t("common.teamDefault") + " A";
  const teamBName = match.participants?.[1]?.name || t("common.teamDefault") + " B";

  // Score representations
  const getSetPair = (s: any): [number, number] => {
    if (Array.isArray(s)) {
      return [Number(s[0] ?? 0), Number(s[1] ?? 0)];
    }
    if (s && typeof s === "object") {
      return [Number(s.home ?? s.team1 ?? 0), Number(s.away ?? s.team2 ?? 0)];
    }
    return [0, 0];
  };

  const getHeroScoreSummary = () => {
    const scores = match.scores;
    if (scores?.walkover) {
      return {
        scoreA: (scores.winner_index === 0 ? "W.O." : "–") as number | string,
        scoreB: (scores.winner_index === 1 ? "W.O." : "–") as number | string,
        setSummary: null,
      };
    }
    if (isGoalBasedSport(match.sport_type)) {
      const gA = scores?.football?.goals?.[0] ?? scores?.goals?.[0] ?? scores?.current?.home ?? 0;
      const gB = scores?.football?.goals?.[1] ?? scores?.goals?.[1] ?? scores?.current?.away ?? 0;
      return { scoreA: gA, scoreB: gB, setSummary: null };
    }

    if (match.sport_type === "Basketball") {
      const pA = scores?.basketball?.total_points?.[0] ?? scores?.total_points?.[0] ?? scores?.current?.home ?? 0;
      const pB = scores?.basketball?.total_points?.[1] ?? scores?.total_points?.[1] ?? scores?.current?.away ?? 0;
      return { scoreA: pA, scoreB: pB, setSummary: null };
    }

    if (match.sport_type === "Tennis" || match.sport_type === "Padel") {
      const rawSets: any[] = scores?.tennis?.sets || scores?.sets || [];
      const sets: [number, number][] = rawSets.map(getSetPair);
      const games: [number, number] = scores?.tennis?.games || [0, 0];
      const points: [number, number] = scores?.tennis?.points || [scores?.current?.home ?? 0, scores?.current?.away ?? 0];
      const isTiebreak = Boolean(scores?.tennis?.is_tiebreak);
      const TENNIS_PTS = ["0", "15", "30", "40", "AD"];
      const ptA = isTiebreak ? String(points[0] ?? 0) : (TENNIS_PTS[points[0]] ?? String(points[0] ?? 0));
      const ptB = isTiebreak ? String(points[1] ?? 0) : (TENNIS_PTS[points[1]] ?? String(points[1] ?? 0));
      const setsA = sets.filter((s) => s[0] > s[1]).length;
      const setsB = sets.filter((s) => s[1] > s[0]).length;
      const serving = scores?.tennis?.serving_team ?? scores?.serving_index;

      return {
        scoreA: setsA,
        scoreB: setsB,
        setSummary: {
          isTennis: true,
          sets,
          games,
          ptA,
          ptB,
          setsA,
          setsB,
          serving,
        },
      };
    }

    if (
      match.sport_type === "Volleyball" ||
      match.sport_type === "Beach Volleyball" ||
      match.sport_type === "Pickleball" ||
      match.sport_type === "Badminton" ||
      match.sport_type === "Table Tennis"
    ) {
      const rawSets: any[] = scores?.volleyball?.sets || scores?.sets || [];
      const sets: [number, number][] = rawSets.map(getSetPair);
      const pts: [number, number] = scores?.volleyball?.current_points || [scores?.current?.home ?? 0, scores?.current?.away ?? 0];
      const setsA = sets.filter((s) => s[0] > s[1]).length;
      const setsB = sets.filter((s) => s[1] > s[0]).length;
      const serving = scores?.volleyball?.serving_team ?? scores?.serving_index;

      return {
        scoreA: setsA,
        scoreB: setsB,
        setSummary: {
          isTennis: false,
          sets,
          games: null,
          ptA: String(pts[0] ?? 0),
          ptB: String(pts[1] ?? 0),
          setsA,
          setsB,
          serving,
        },
      };
    }

    return {
      scoreA: scores?.current?.home ?? 0,
      scoreB: scores?.current?.away ?? 0,
      setSummary: null,
    };
  };

  const heroSummary = getHeroScoreSummary();
  const formattedMatchDate = (() => {
    const rawDate = match.scheduled_at || match.created_at;
    if (!rawDate) return null;
    try {
      return new Date(rawDate).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return null;
    }
  })();

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <MatchAtmosphereBackground sportType={match.sport_type} mode="spectator" />
      {/* Main Global TopBar */}
      <TopBar />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 16 : 0}
      >
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets={true}
        >
        {/* Match Header Hero Card */}
        <View style={styles.heroCard}>
          {/* Hero Top Bar: Back + @organizer on left, SportFavoriteButton + 3-dots menu on right */}
          <View style={styles.heroTopBar}>
            <View style={[styles.heroTopLeft, { flexDirection: "row", alignItems: "center", gap: 8 }]}>
              <TouchableOpacity
                style={styles.navIconBtn}
                onPress={() => {
                  if (router.canGoBack()) {
                    router.back();
                  } else {
                    router.replace("/(tabs)" as any);
                  }
                }}
                activeOpacity={0.75}
                testID="match-detail-back-btn"
                accessibilityLabel="Back"
              >
                <Ionicons name="arrow-back" size={16} color={ScoreBoardTheme.onSurface} />
              </TouchableOpacity>
              {(match.organizer?.username || match.organizer?.email) ? (
                <TouchableOpacity
                  style={styles.organizerPill}
                  onPress={() => {
                    const uname =
                      match.organizer?.username ||
                      match.organizer?.email?.split("@")[0];
                    if (uname) router.push(`/user/${encodeURIComponent(uname)}` as any);
                  }}
                  activeOpacity={0.75}
                >
                  <Text style={styles.organizerPillText} numberOfLines={1}>
                    @{match.organizer?.username || match.organizer?.email?.split("@")[0]}
                  </Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.sportBadge}>
                  <Text style={styles.sportBadgeText}>{match.sport_type}</Text>
                </View>
              )}
            </View>

            <View style={styles.heroTopRight}>
              <SportFavoriteButton
                entityId={matchIdStr}
                entityType="match"
                sport={match.sport_type}
                size="sm"
              />
              {user && isMuted(matchIdStr, "match") && (
                <TouchableOpacity
                  testID="match-detail-mute-btn"
                  style={styles.navIconBtn}
                  onPress={() => toggleMute(matchIdStr, "match")}
                  activeOpacity={0.75}
                  accessibilityLabel={
                    isMuted(matchIdStr, "match")
                      ? t("matchDetail.unmuteNotifications")
                      : t("matchDetail.muteNotifications")
                  }
                >
                  <Ionicons
                    name="notifications-off-outline"
                    size={16}
                    color={ScoreBoardTheme.textMuted}
                  />
                </TouchableOpacity>
              )}
              <TouchableOpacity
                testID="match-detail-options-btn"
                style={styles.navIconBtn}
                onPress={() => setMenuOpen(true)}
                activeOpacity={0.75}
                accessibilityLabel={t("match.options") || "Options"}
              >
                <Ionicons name="ellipsis-vertical" size={17} color={ScoreBoardTheme.onSurfaceVariant} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Teams vs Score Display */}
          <View style={styles.matchupRow}>
            <View style={styles.teamSide}>
              <View style={styles.scoreBox}>
                <Text style={styles.scoreBoxText}>{heroSummary.scoreA}</Text>
              </View>
              <Text style={styles.teamTitle} numberOfLines={2}>
                {teamAName}
              </Text>
            </View>

            <View style={styles.scoreCenter}>
              <Text style={styles.vsText}>vs</Text>
              {isOngoing ? (
                <View style={styles.liveIndicator}>
                  <View style={styles.livePulse} />
                  <Text style={styles.liveText}>{t("status.live") || "Live"}</Text>
                </View>
              ) : (
                <Text style={styles.statusBadge}>
                  {match.scores?.completion_reason === "expired"
                    ? t("matchDetail.expired")
                    : isCompleted
                    ? t("status.completed") || "Completed"
                    : t("status.scheduled") || "Scheduled"}
                </Text>
              )}
              {isGoalBasedSport(match.sport_type) && match.scores?.football && (
                <View style={styles.clockPill} testID="match-detail-clock">
                  {!isCompleted && match.scores.football.period ? (
                    <Text style={styles.clockPeriodText}>
                      {formatMatchFootballPeriod(match.scores.football.period, locale)} ·{" "}
                    </Text>
                  ) : null}
                  <Text style={styles.clockDigitsText}>
                    {formatMatchFootballClock(footballClockSeconds)}
                  </Text>
                  {(match.scores.football.stoppage_minutes ?? 0) > 0 && (
                    <Text style={styles.clockStoppageText}>
                      {" "}+{match.scores.football.stoppage_minutes}&apos;
                    </Text>
                  )}
                </View>
              )}
              {formattedMatchDate && (
                <Text style={styles.matchDateText}>{formattedMatchDate}</Text>
              )}
              {(() => {
                const locationText = [
                  match.location_city || match.tournaments?.location_city || "",
                  match.location_country || match.tournaments?.location_country || "",
                ]
                  .filter(Boolean)
                  .join(", ");
                if (!locationText) return null;
                return (
                  <Text style={styles.matchLocationText} numberOfLines={3}>
                    {locationText}
                  </Text>
                );
              })()}
            </View>

            <View style={styles.teamSide}>
              <View style={styles.scoreBox}>
                <Text style={styles.scoreBoxText}>{heroSummary.scoreB}</Text>
              </View>
              <Text style={styles.teamTitle} numberOfLines={2}>
                {teamBName}
              </Text>
            </View>
          </View>

          {/* Embedded Set / Game / Points Summary Table for Set-based Sports */}
          {heroSummary.setSummary && (
            <>
              <View style={styles.heroDivider} />
              <View style={styles.summaryTable} testID="match-summary-table">
                <View style={styles.summaryHeaderRow}>
                  <Text style={[styles.summaryHeaderText, styles.summaryTeamCol]} numberOfLines={1}>
                    {t("common.team") || "Team"}
                  </Text>
                  {heroSummary.setSummary.sets.map((_, idx) => (
                    <Text key={`sh-${idx}`} style={[styles.summaryHeaderText, styles.summaryNumCol]} numberOfLines={1}>
                      S{idx + 1}
                    </Text>
                  ))}
                  {heroSummary.setSummary.isTennis && (
                    <Text style={[styles.summaryHeaderText, styles.summaryNumCol]} numberOfLines={1}>
                      {t("common.games") || "Games"}
                    </Text>
                  )}
                  <Text style={[styles.summaryHeaderText, styles.summaryNumCol]} numberOfLines={1}>
                    {t("common.pointsLabel") || "Points"}
                  </Text>
                  <Text style={[styles.summaryHeaderText, styles.summaryNumCol]} numberOfLines={1}>
                    Sets
                  </Text>
                </View>

                {[
                  {
                    name: teamAName,
                    teamIdx: 0,
                    games: heroSummary.setSummary.games?.[0] ?? 0,
                    points: heroSummary.setSummary.ptA,
                    setsWon: heroSummary.setSummary.setsA,
                  },
                  {
                    name: teamBName,
                    teamIdx: 1,
                    games: heroSummary.setSummary.games?.[1] ?? 0,
                    points: heroSummary.setSummary.ptB,
                    setsWon: heroSummary.setSummary.setsB,
                  },
                ].map((row, rIdx) => {
                  const isServing =
                    heroSummary.setSummary?.serving === row.teamIdx ||
                    (row.teamIdx === 0 && heroSummary.setSummary?.serving === "home") ||
                    (row.teamIdx === 1 && heroSummary.setSummary?.serving === "away");
                  return (
                    <View
                      key={`sr-${row.teamIdx}`}
                      style={[styles.summaryRow, rIdx === 0 && styles.summaryRowBorder]}
                    >
                      <View style={[styles.summaryTeamCol, styles.summaryTeamCell]}>
                        <Text style={styles.summaryTeamName} numberOfLines={1}>
                          {row.name}
                        </Text>
                        {isServing && <View style={styles.servingDot} />}
                      </View>
                      {heroSummary.setSummary!.sets.map((s, sIdx) => (
                        <Text key={`sv-${row.teamIdx}-${sIdx}`} style={[styles.summaryCellMuted, styles.summaryNumCol]}>
                          {s[row.teamIdx] ?? 0}
                        </Text>
                      ))}
                      {heroSummary.setSummary!.isTennis && (
                        <Text style={[styles.summaryCellMuted, styles.summaryNumCol]}>
                          {row.games}
                        </Text>
                      )}
                      <Text style={[styles.summaryCellBold, styles.summaryNumCol]}>
                        {row.points}
                      </Text>
                      <Text style={[styles.summaryCellBold, styles.summaryNumCol]}>
                        {row.setsWon}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </>
          )}
        </View>

        {/* Start Scoreboard Handheld Button */}
        {canStart && !isCompleted && (
          <TouchableOpacity
            testID="start-scoreboard-btn"
            style={styles.startScoreboardBtn}
            onPress={handleStartScoreboard}
            disabled={startingMatch}
            activeOpacity={0.85}
          >
            {startingMatch ? (
              <ActivityIndicator color={ScoreBoardTheme.surfaceContainerLowest} />
            ) : (
              <>
                <Ionicons name="play-circle" size={24} color={ScoreBoardTheme.surfaceContainerLowest} />
                <Text style={styles.startScoreboardText}>
                  {match.status === "scheduled"
                    ? t("match.startScoreboard") || "Start Scoreboard"
                    : t("match.openScoreboard") || "Open Referee Console"}
                </Text>
              </>
            )}
          </TouchableOpacity>
        )}

        {/* Tab Navigation */}
        <View style={styles.tabsRow}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabsScrollContent}
            scrollEventThrottle={16}
            onLayout={(e) => {
              tabMetricsRef.current.layoutWidth = e.nativeEvent.layout.width;
              updateTabScrollFade();
            }}
            onContentSizeChange={(contentWidth) => {
              tabMetricsRef.current.contentWidth = contentWidth;
              updateTabScrollFade();
            }}
            onScroll={(e) => {
              tabMetricsRef.current.offsetX = e.nativeEvent.contentOffset.x;
              updateTabScrollFade();
            }}
          >
            <TouchableOpacity
              style={[styles.tabBtn, activeTab === "progress" && styles.tabBtnActive]}
              onPress={() => setActiveTab("progress")}
            >
              <Ionicons
                name="analytics-outline"
                size={14}
                color={activeTab === "progress" ? ScoreBoardTheme.onSurface : ScoreBoardTheme.onSurfaceVariant}
              />
              <Text numberOfLines={1} style={[styles.tabText, activeTab === "progress" && styles.tabTextActive]}>
                {t("match.scoreProgress") || "Progress"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabBtn, activeTab === "stats" && styles.tabBtnActive]}
              onPress={() => setActiveTab("stats")}
            >
              <Ionicons
                name="bar-chart-outline"
                size={14}
                color={activeTab === "stats" ? ScoreBoardTheme.onSurface : ScoreBoardTheme.onSurfaceVariant}
              />
              <Text numberOfLines={1} style={[styles.tabText, activeTab === "stats" && styles.tabTextActive]}>
                {t("matchDetail.statsTab")}
              </Text>
            </TouchableOpacity>

            {match?.sport_type === "Ultimate Frisbee" &&
              (canStart || Boolean(match?.scores?.spirit?.home || match?.scores?.spirit?.away)) && (
                <TouchableOpacity
                  style={[styles.tabBtn, activeTab === "spirit" && styles.tabBtnActive]}
                  onPress={() => setActiveTab("spirit")}
                >
                  <MaterialCommunityIcons
                    name="handshake-outline"
                    size={15}
                    color={activeTab === "spirit" ? ScoreBoardTheme.onSurface : ScoreBoardTheme.onSurfaceVariant}
                  />
                  <Text numberOfLines={1} style={[styles.tabText, activeTab === "spirit" && styles.tabTextActive]}>
                    Spirit
                  </Text>
                </TouchableOpacity>
              )}

            {isTeamRosterSport(match?.sport_type) && (
              <TouchableOpacity
                style={[styles.tabBtn, activeTab === "lineups" && styles.tabBtnActive]}
                onPress={() => setActiveTab("lineups")}
              >
                <Ionicons
                  name="people-outline"
                  size={14}
                  color={activeTab === "lineups" ? ScoreBoardTheme.onSurface : ScoreBoardTheme.onSurfaceVariant}
                />
                <Text numberOfLines={1} style={[styles.tabText, activeTab === "lineups" && styles.tabTextActive]}>
                  {t("matchDetail.lineupsTab")}
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.tabBtn, activeTab === "rules" && styles.tabBtnActive]}
              onPress={() => setActiveTab("rules")}
            >
              <Ionicons
                name="options-outline"
                size={14}
                color={activeTab === "rules" ? ScoreBoardTheme.onSurface : ScoreBoardTheme.onSurfaceVariant}
              />
              <Text numberOfLines={1} style={[styles.tabText, activeTab === "rules" && styles.tabTextActive]}>
                {t("match.matchRules") || "Rules"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabBtn, activeTab === "official" && styles.tabBtnActive]}
              onPress={() => setActiveTab("official")}
            >
              <Ionicons
                name="shield-checkmark-outline"
                size={14}
                color={activeTab === "official" ? ScoreBoardTheme.onSurface : ScoreBoardTheme.onSurfaceVariant}
              />
              <Text numberOfLines={1} style={[styles.tabText, activeTab === "official" && styles.tabTextActive]}>
                {t("match.matchOfficial") || "Official"}
              </Text>
            </TouchableOpacity>
          </ScrollView>
          {tabScrollFade.left && <View pointerEvents="none" style={styles.tabFadeLeft} />}
          {tabScrollFade.right && <View pointerEvents="none" style={styles.tabFadeRight} />}
        </View>

        {/* TAB 1: SCORE PROGRESS & EVENTS */}
        {activeTab === "progress" && (
          <View style={styles.tabContent}>
            <ScoreProgressBreakdown
              match={match}
              events={events}
              teamAName={teamAName}
              teamBName={teamBName}
              emptyText={t("match.noPointsRecorded")}
              formatFallback={(team) =>
                t("match.pointRecordedFor", { team })
              }
              canEdit={canStart}
              onEditGoalEvent={(ev) =>
                setEditingGoalEvent({
                  id: ev.id,
                  side: ev.event_data?.side === "away" ? "away" : "home",
                  minute: ev.event_data?.minute,
                  scorer_name: ev.event_data?.scorer_name,
                  assist_name: ev.event_data?.assist_name,
                  eventType: ev.event_data?.type,
                })
              }
            />

          </View>
        )}

        {/* TAB 2: TEAM LINEUPS */}
        {activeTab === "lineups" && isTeamRosterSport(match?.sport_type) && (() => {
          const homeRoster: RosterPlayer[] = Array.isArray(match?.participants?.[0]?.players)
            ? match.participants[0].players
            : [];
          const awayRoster: RosterPlayer[] = Array.isArray(match?.participants?.[1]?.players)
            ? match.participants[1].players
            : [];
          const teams = [
            { name: teamAName, players: homeRoster },
            { name: teamBName, players: awayRoster },
          ];
          return (
            <View style={styles.tabContent}>
              <View style={[styles.infoCard, { gap: 12 }]}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Ionicons name="people-outline" size={16} color={ScoreBoardTheme.textMuted} />
                    <Text style={styles.sectionTitle}>
                      {t("matchDetail.teamLineups")}
                    </Text>
                  </View>
                  {canStart && (
                    <TouchableOpacity
                      onPress={() => {
                        if (subscriptionTier !== "pro") {
                          setProModalVisible(true);
                          return;
                        }
                        setRosterModalVisible(true);
                      }}
                      style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
                    >
                      {subscriptionTier !== "pro" && (
                        <Ionicons name="lock-closed-outline" size={12} color={ScoreBoardTheme.textMuted} />
                      )}
                      <Text style={{ fontSize: 12, fontWeight: "600", color: ScoreBoardTheme.onSurfaceVariant }}>
                        {homeRoster.length === 0 && awayRoster.length === 0
                          ? t("matchDetail.addRoster")
                          : t("matchDetail.editRoster")}
                        {subscriptionTier !== "pro" ? " · PRO" : ""}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                {teams.map((team, idx) => {
                  const { starters, subs, hasRoles } = splitRosterByRole(team.players);
                  const renderRows = (list: RosterPlayer[]) => (
                    <View
                      style={{
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: ScoreBoardTheme.borderSubtle,
                        overflow: "hidden",
                      }}
                    >
                      {list.map((p, pIdx) => (
                        <View
                          key={p.id || `${p.name}-${pIdx}`}
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 10,
                            paddingHorizontal: 10,
                            paddingVertical: 8,
                            backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
                            borderTopWidth: pIdx > 0 ? 1 : 0,
                            borderTopColor: ScoreBoardTheme.borderSubtle,
                          }}
                        >
                          <Text style={{ width: 28, fontSize: 11, color: ScoreBoardTheme.textMuted }}>
                            {p.number !== undefined ? String(p.number) : "–"}
                          </Text>
                          <Text style={{ fontSize: 12, color: ScoreBoardTheme.onSurface, flex: 1 }} numberOfLines={1}>
                            {p.name}
                          </Text>
                        </View>
                      ))}
                    </View>
                  );

                  return (
                    <View
                      key={idx}
                      style={{
                        backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
                        borderRadius: 10,
                        padding: 10,
                        borderWidth: 1,
                        borderColor: ScoreBoardTheme.borderSubtle,
                        gap: 10,
                      }}
                    >
                      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                        <Text style={{ fontSize: 13, fontWeight: "600", color: ScoreBoardTheme.onSurface }} numberOfLines={1}>
                          {team.name}
                        </Text>
                        <Text style={{ fontSize: 11, color: ScoreBoardTheme.textMuted }}>
                          {team.players.length}
                        </Text>
                      </View>
                      {team.players.length === 0 ? (
                        <Text style={{ fontSize: 11, color: ScoreBoardTheme.textMuted }}>
                          {t("matchDetail.noPlayersAdded")}
                        </Text>
                      ) : hasRoles ? (
                        <View style={{ gap: 10 }}>
                          {starters.length > 0 && (
                            <View style={{ gap: 6 }}>
                              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                                <Text style={{ fontSize: 11, color: ScoreBoardTheme.textMuted }}>
                                  {t("matchDetail.starters")}
                                </Text>
                                <Text style={{ fontSize: 11, color: ScoreBoardTheme.textMuted }}>
                                  {starters.length}
                                </Text>
                              </View>
                              {renderRows(starters)}
                            </View>
                          )}
                          {subs.length > 0 && (
                            <View style={{ gap: 6 }}>
                              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                                <Text style={{ fontSize: 11, color: ScoreBoardTheme.textMuted }}>
                                  {t("matchDetail.substitutes")}
                                </Text>
                                <Text style={{ fontSize: 11, color: ScoreBoardTheme.textMuted }}>
                                  {subs.length}
                                </Text>
                              </View>
                              {renderRows(subs)}
                            </View>
                          )}
                        </View>
                      ) : (
                        renderRows(team.players)
                      )}
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })()}

        {/* TAB 2: MATCH RULES */}
        {activeTab === "rules" && (
          <View style={styles.tabContent}>
            <View style={styles.infoCard}>
              <View style={styles.rulesHeader}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Ionicons name="options-outline" size={17} color={ScoreBoardTheme.textMuted} />
                  <Text style={styles.sectionTitle}>{t("match.matchRules") || "Match Rules"}</Text>
                </View>
                {isOrganizer && (
                  <TouchableOpacity
                    style={styles.editRulesBtn}
                    onPress={() => setRuleModalVisible(true)}
                  >
                    <Ionicons name="create-outline" size={14} color={ScoreBoardTheme.onSurfaceVariant} />
                    <Text style={styles.editRulesBtnText}>
                      {t("match.editRules") || "Edit Rules"}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.rulesGrid}>
                <View style={styles.ruleBox}>
                  <Text style={styles.ruleBoxLabel}>{t("common.format")}</Text>
                  <Text style={styles.ruleBoxVal}>
                    {isGoalBasedSport(match.sport_type)
                      ? t("match.twoHalves", {
                          min:
                            match.settings?.half_minutes ||
                            (match.sport_type === "Futsal" ? 20 : 45),
                        })
                      : match.sport_type === "Basketball"
                      ? `4 × ${match.settings?.quarter_minutes || 10} min`
                      : t("match.bestOfSets", {
                          count: match.settings?.max_sets || 3,
                        })}
                  </Text>
                </View>

                {isGoalBasedSport(match.sport_type) && (
                  <View style={styles.ruleBox}>
                    <Text style={styles.ruleBoxLabel}>{t("match.totalDuration")}</Text>
                    <Text style={styles.ruleBoxVal}>
                      {t("match.stoppageDuration", {
                        min:
                          (match.settings?.half_minutes ||
                            (match.sport_type === "Futsal" ? 20 : 45)) * 2,
                      })}
                    </Text>
                  </View>
                )}

                {match.sport_type === "Basketball" && (
                  <>
                    <View style={styles.ruleBox}>
                      <Text style={styles.ruleBoxLabel}>{t("match.shotClock")}</Text>
                      <Text style={styles.ruleBoxVal}>
                        {t("match.secondsCount", {
                          count: match.settings?.shot_clock_seconds || 24,
                        })}
                      </Text>
                    </View>
                    <View style={styles.ruleBox}>
                      <Text style={styles.ruleBoxLabel}>{t("match.overtime")}</Text>
                      <Text style={styles.ruleBoxVal}>
                        {t("match.minutesCount", {
                          count: match.settings?.overtime_minutes || 5,
                        })}
                      </Text>
                    </View>
                    <View style={styles.ruleBox}>
                      <Text style={styles.ruleBoxLabel}>{t("match.teamFoulsBonus")}</Text>
                      <Text style={styles.ruleBoxVal}>
                        {t("match.foulsPerQuarter", {
                          count: match.settings?.fouls_bonus || 5,
                        })}
                      </Text>
                    </View>
                  </>
                )}

                {!isGoalBasedSport(match.sport_type) && match.sport_type !== "Basketball" && (
                  <View style={styles.ruleBox}>
                    <Text style={styles.ruleBoxLabel}>{t("match.scoreTarget")}</Text>
                    <Text style={styles.ruleBoxVal}>
                      {match.sport_type === "Tennis" || match.sport_type === "Padel"
                        ? t("match.gamesCountTiebreak")
                        : t("match.pointsCount", {
                            count: match.settings?.points_per_set || 21,
                          })}
                    </Text>
                  </View>
                )}

                {isGoalBasedSport(match.sport_type) && (
                  <View style={[styles.ruleBox, styles.ruleBoxFull]}>
                    <Text style={styles.ruleBoxLabel}>{t("matchDetail.tieBreaker")}</Text>
                    <Text style={styles.ruleBoxVal}>
                      {(() => {
                        const tb = match.settings?.tie_breaker || "none";
                        const etMin = match.settings?.extra_time_minutes || 15;
                        if (tb === "extra_time") {
                          return t("matchDetail.extraTimeOnly", { min: etMin });
                        }
                        if (tb === "penalties") {
                          return t("matchDetail.penalties");
                        }
                        if (tb === "extra_time_and_penalties") {
                          return t("matchDetail.extraTimeAndPenalties", { min: etMin });
                        }
                        return t("matchDetail.endsAfterRegularTime");
                      })()}
                    </Text>
                  </View>
                )}

                <View style={styles.ruleBox}>
                  <Text style={styles.ruleBoxLabel}>{t("match.venueCourt")}</Text>
                  <Text style={styles.ruleBoxVal}>{match.court || t("match.notDefined")}</Text>
                </View>

                <View style={styles.ruleBox}>
                  <Text style={styles.ruleBoxLabel}>
                    {locale === "pt" ? "Cidade" : locale === "es" ? "Ciudad" : "City"}
                  </Text>
                  <Text style={styles.ruleBoxVal}>
                    {match.location_city || t("match.notDefined")}
                  </Text>
                </View>

                <View style={styles.ruleBox}>
                  <Text style={styles.ruleBoxLabel}>
                    {locale === "pt" ? "País" : locale === "es" ? "País" : "Country"}
                  </Text>
                  <Text style={styles.ruleBoxVal}>
                    {match.location_country || t("match.notDefined")}
                  </Text>
                </View>

                {match.sport_type === "Padel" && (
                  <View style={[styles.ruleBox, styles.ruleBoxFull]}>
                    <Text style={styles.ruleBoxLabel}>{t("match.advantageRule")}</Text>
                    <Text style={styles.ruleBoxVal}>
                      {match.settings?.no_ad ? "Golden Point (No-Ad)" : t("match.standardAdvantage")}
                    </Text>
                  </View>
                )}

                {(isGoalBasedSport(match?.sport_type) ||
                  match?.sport_type === "Basketball" ||
                  match?.sport_type === "Volleyball") && (
                  <View style={[styles.ruleBox, styles.ruleBoxFull]}>
                    <Text style={styles.ruleBoxLabel}>
                      {match?.sport_type === "Volleyball"
                        ? t("matchDetail.subsPerTeamPerSet")
                        : t("matchDetail.subsPerTeam")}
                    </Text>
                    <Text style={styles.ruleBoxVal}>
                      {typeof match.settings?.max_substitutions === "number" &&
                      match.settings.max_substitutions > 0
                        ? String(match.settings.max_substitutions)
                        : match.settings?.max_substitutions === null
                        ? t("matchDetail.unlimited")
                        : match?.sport_type === "Football"
                        ? "5"
                        : match?.sport_type === "Volleyball"
                        ? "6"
                        : t("matchDetail.unlimited")}
                    </Text>
                  </View>
                )}
              </View>
            </View>
          </View>
        )}

        {/* TAB: STATISTICS (PRO) */}
        {activeTab === "stats" && (() => {
          const isStatsOwnerPro =
            (match as any)?.organizer?.subscription_tier === "pro" ||
            (match as any)?.umpire?.subscription_tier === "pro";
          const hasProStatRecords = Boolean(
            match?.scores?.tennis?.detailed_stats ||
              match?.scores?.tennis?.stats ||
              match?.scores?.volleyball?.current_set_rallies?.some((r: any) => r?.stat_tag || r?.tag) ||
              match?.scores?.sets?.some((s: any) =>
                Array.isArray(s?.rallies_history) && s.rallies_history.some((r: any) => r?.stat_tag || r?.tag)
              ) ||
              events.some((e: any) => e?.event_data?.type === "stat_tag")
          );
          const canViewStats =
            isStatsOwnerPro ||
            (canStart && subscriptionTier === "pro") ||
            hasProStatRecords;

          if (!canViewStats) {
            return (
              <View style={styles.tabContent}>
                <View style={[styles.infoCard, { alignItems: "center", paddingVertical: 28, gap: 8 }]}>
                  <Ionicons name="lock-closed-outline" size={24} color={ScoreBoardTheme.onSurfaceVariant} />
                  <Text style={[styles.sectionTitle, { marginBottom: 0, textAlign: "center" }]}>
                    {t("matchStats.proOnlyTitle")}
                  </Text>
                  <Text style={{ fontSize: 12, color: ScoreBoardTheme.onSurfaceVariant, textAlign: "center", lineHeight: 18 }}>
                    {t("matchStats.proOnlyDesc")}
                  </Text>
                  {canStart && (
                    <TouchableOpacity
                      style={{
                        marginTop: 8,
                        paddingHorizontal: 16,
                        paddingVertical: 8,
                        borderRadius: 8,
                        backgroundColor: ScoreBoardTheme.primary,
                      }}
                      onPress={() => setProModalVisible(true)}
                    >
                      <Text style={{ color: "#0B0D12", fontSize: 12, fontWeight: "700" }}>PRO</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          }

          const stats = computeMatchStats(match, events);
          const playerStats = computePlayerStats(match, events);
          const showAssists = playerStats.some((p) => p.assists > 0);
          const showCards = playerStats.some((p) => p.yellowCards > 0 || p.redCards > 0);
          const sportLower = (match.sport_type || "").toLowerCase();
          const isGoalSport =
            sportLower.includes("football") ||
            sportLower.includes("soccer") ||
            sportLower.includes("futsal") ||
            sportLower.includes("ultimate") ||
            sportLower.includes("handball");
          const scoreColLabel = isGoalSport
            ? t("matchStats.goals")
            : t("matchStats.playerPts");
          const playerColLabel =
            locale === "pt" ? "Jogador" : locale === "es" ? "Jugador" : "Player";
          if (!stats.hasData && playerStats.length === 0) {
            return (
              <View style={styles.tabContent}>
                <View style={[styles.infoCard, { alignItems: "center", paddingVertical: 24 }]}>
                  <Text style={{ fontSize: 12, color: ScoreBoardTheme.onSurfaceVariant, textAlign: "center" }}>
                    {t("matchStats.noData")}
                  </Text>
                </View>
              </View>
            );
          }

          return (
            <View style={[styles.tabContent, { gap: 12 }]}>
              {stats.hasData && (
                <View style={[styles.infoCard, { gap: 16 }]}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: ScoreBoardTheme.borderSubtle }}>
                    <Text numberOfLines={1} style={{ flex: 1, fontSize: 13, fontWeight: "600", color: ScoreBoardTheme.onSurface }}>{teamAName}</Text>
                    <Text style={{ fontSize: 11, fontWeight: "500", color: ScoreBoardTheme.textMuted, paddingHorizontal: 8 }}>{t("matchDetail.statsTab")}</Text>
                    <Text numberOfLines={1} style={{ flex: 1, fontSize: 13, fontWeight: "600", color: ScoreBoardTheme.onSurface, textAlign: "right" }}>{teamBName}</Text>
                  </View>
                  {stats.rows.map((row) => {
                    const total = row.homeNum + row.awayNum;
                    const homePct = total > 0 ? Math.round((row.homeNum / total) * 100) : 0;
                    const awayPct = total > 0 ? 100 - homePct : 0;
                    const homeLeads = row.homeNum > row.awayNum;
                    const awayLeads = row.awayNum > row.homeNum;
                    const homeBarColor = homeLeads
                      ? ScoreBoardTheme.onSurface
                      : ScoreBoardTheme.textMuted;
                    const awayBarColor = awayLeads
                      ? ScoreBoardTheme.onSurface
                      : ScoreBoardTheme.textMuted;
                    return (
                      <View key={row.key} style={{ gap: 8 }}>
                        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                          <Text
                            style={{
                              width: 44,
                              fontSize: 13,
                              fontWeight: homeLeads ? "600" : "400",
                              color: homeLeads || total === 0 ? ScoreBoardTheme.onSurface : ScoreBoardTheme.onSurfaceVariant,
                              fontVariant: ["tabular-nums"],
                            }}
                          >
                            {row.home}
                          </Text>
                          <Text style={{ flex: 1, fontSize: 12, color: ScoreBoardTheme.onSurfaceVariant, textAlign: "center" }}>
                            {t(`matchStats.${row.labelKey}` as any)}
                          </Text>
                          <Text
                            style={{
                              width: 44,
                              fontSize: 13,
                              fontWeight: awayLeads ? "600" : "400",
                              color: awayLeads || total === 0 ? ScoreBoardTheme.onSurface : ScoreBoardTheme.onSurfaceVariant,
                              textAlign: "right",
                              fontVariant: ["tabular-nums"],
                            }}
                          >
                            {row.away}
                          </Text>
                        </View>
                        <View
                          style={{
                            height: 4,
                            borderRadius: 2,
                            backgroundColor: ScoreBoardTheme.borderSubtle,
                            overflow: "hidden",
                            flexDirection: "row",
                            gap: homePct > 0 && awayPct > 0 ? 2 : 0,
                          }}
                        >
                          {homePct > 0 && (
                            <View style={{ flex: homePct, height: "100%", backgroundColor: homeBarColor, borderRadius: 2 }} />
                          )}
                          {awayPct > 0 && (
                            <View style={{ flex: awayPct, height: "100%", backgroundColor: awayBarColor, borderRadius: 2 }} />
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}

              {playerStats.length > 0 && (
                <View style={[styles.infoCard, { gap: 4 }]}>
                  <Text style={{ fontSize: 13, fontWeight: "600", color: ScoreBoardTheme.onSurface, marginBottom: 8 }}>
                    {t("matchStats.playerStatsTitle")}
                  </Text>
                  <View style={{ flexDirection: "row", paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: ScoreBoardTheme.borderSubtle }}>
                    <Text style={{ flex: 1, fontSize: 11, fontWeight: "500", color: ScoreBoardTheme.textMuted }}>{playerColLabel}</Text>
                    <Text style={{ width: 52, fontSize: 11, fontWeight: "500", color: ScoreBoardTheme.textMuted, textAlign: "right" }}>{scoreColLabel}</Text>
                    {showAssists && (
                      <Text style={{ width: 44, fontSize: 11, fontWeight: "500", color: ScoreBoardTheme.textMuted, textAlign: "right" }}>{t("matchStats.playerAst")}</Text>
                    )}
                    {showCards && (
                      <Text style={{ width: 56, fontSize: 11, fontWeight: "500", color: ScoreBoardTheme.textMuted, textAlign: "right" }}>{t("matchStats.playerCards")}</Text>
                    )}
                  </View>
                  {playerStats.map((p, idx) => (
                    <View
                      key={`${p.side}-${p.name}`}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        paddingVertical: 10,
                        borderBottomWidth: idx === playerStats.length - 1 ? 0 : 1,
                        borderBottomColor: ScoreBoardTheme.borderGhost,
                      }}
                    >
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "500", color: ScoreBoardTheme.onSurface }}>{p.name}</Text>
                        <Text numberOfLines={1} style={{ fontSize: 11, color: ScoreBoardTheme.textMuted, marginTop: 2 }}>
                          {p.side === "home" ? teamAName : teamBName}
                        </Text>
                      </View>
                      <Text style={{ width: 52, fontSize: 13, fontWeight: "600", color: ScoreBoardTheme.onSurface, textAlign: "right", fontVariant: ["tabular-nums"] }}>{p.points}</Text>
                      {showAssists && (
                        <Text style={{ width: 44, fontSize: 13, color: ScoreBoardTheme.onSurfaceVariant, textAlign: "right", fontVariant: ["tabular-nums"] }}>{p.assists}</Text>
                      )}
                      {showCards && (
                        <Text style={{ width: 56, fontSize: 13, color: ScoreBoardTheme.onSurfaceVariant, textAlign: "right", fontVariant: ["tabular-nums"] }}>{p.yellowCards}/{p.redCards}</Text>
                      )}
                    </View>
                  ))}
                </View>
              )}
            </View>
          );
        })()}

        {/* TAB 3: OFFICIAL & UMPIRE */}
        {activeTab === "official" && (
          <View style={styles.tabContent}>
            <Text style={styles.sectionTitle}>
              {t("match.matchOfficial") || "Árbitro Oficial"}
            </Text>

            <View style={styles.infoCard}>
              <View style={styles.umpireRow}>
                <View style={styles.umpireIconBox}>
                  <Ionicons
                    name={match.umpire_id ? "shield-checkmark-outline" : "shield-outline"}
                    size={20}
                    color={match.umpire_id ? ScoreBoardTheme.onSurface : ScoreBoardTheme.textMuted}
                  />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.umpireName}>
                    {match.umpire_id
                      ? match.umpire?.display_name || (match.umpire?.username ? `@${match.umpire.username}` : null)
                        ? `${match.umpire?.display_name || `@${match.umpire?.username}`}${user?.id === match.umpire_id ? ` (${t("matchDetail.you")})` : ""}`
                        : match.umpire_invite_status === "accepted" || match.umpire_id === match.organizer_id
                        ? t("match.umpireConfirmed")
                        : t("match.inviteSentPending")
                      : t("match.noUmpireAssigned")}
                  </Text>
                  <Text style={styles.umpireSub}>
                    {match.umpire_id
                      ? `${match.umpire?.username ? `@${match.umpire.username} · ` : ""}${
                          match.umpire_invite_status === "accepted" || match.umpire_id === match.organizer_id
                            ? t("match.umpireConfirmed")
                            : t("match.inviteSentPending")
                        }`
                      : t("match.organizerDefaultReferee")}
                  </Text>
                </View>
              </View>
            </View>

            {/* Organizer Tool: Search & Appoint Umpire */}
            {isOrganizer && (
              <View style={styles.appointSection}>
                <Text style={styles.subSectionTitle}>
                  {t("match.appointOtherReferee")}
                </Text>

                {/* Quick Action: Assign Myself as Referee */}
                {user && match.umpire_id !== user.id && (
                  <TouchableOpacity
                    style={styles.selfAssignBtn}
                    onPress={() => assignUmpire(user.id)}
                  >
                    <Ionicons name="person-circle-outline" size={18} color={ScoreBoardTheme.onSurface} />
                    <Text style={styles.selfAssignBtnText}>
                      {t("match.assignMyselfAsReferee")}
                    </Text>
                  </TouchableOpacity>
                )}

                {subscriptionTier !== "pro" ? (
                  <TouchableOpacity
                    style={[styles.selfAssignBtn, { borderColor: ScoreBoardTheme.borderSubtle, backgroundColor: ScoreBoardTheme.surfaceContainerHigh }]}
                    onPress={() => setProModalVisible(true)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="lock-closed-outline" size={16} color={ScoreBoardTheme.textMuted} />
                    <Text style={[styles.selfAssignBtnText, { color: ScoreBoardTheme.onSurfaceVariant }]}>
                      {t("matchDetail.appointOtherOfficialPro")}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <>
                    <TextInput
                      style={styles.searchInput}
                      placeholder={t("match.searchUmpirePlaceholder")}
                      placeholderTextColor={ScoreBoardTheme.textMuted}
                      value={umpireSearch}
                      onChangeText={searchUmpires}
                      onFocus={() => {
                        setTimeout(() => {
                          scrollViewRef.current?.scrollToEnd({ animated: true });
                        }, 150);
                      }}
                    />

                    {searchingUmpire && (
                      <ActivityIndicator color={ScoreBoardTheme.onSurfaceVariant} style={{ margin: 8 }} />
                    )}
                  </>
                )}

                {umpireSearchResults.map((u) => (
                  <TouchableOpacity
                    key={u.id}
                    style={styles.searchUserItem}
                    onPress={() => assignUmpire(u.id)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.searchUserName}>
                        {u.display_name || (u.username ? `@${u.username}` : t("match.noName"))}
                      </Text>
                      {u.display_name &&
                        u.username &&
                        u.display_name.toLowerCase() !== u.username.toLowerCase() && (
                          <Text style={styles.searchUserEmail}>@{u.username}</Text>
                        )}
                    </View>
                    <Ionicons name="person-add-outline" size={18} color={ScoreBoardTheme.onSurfaceVariant} />
                  </TouchableOpacity>
                ))}

                {match.umpire_id && (
                  <TouchableOpacity
                    style={styles.unassignBtn}
                    onPress={() => assignUmpire(null)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="person-remove-outline" size={16} color={ScoreBoardTheme.error} />
                    <Text style={styles.unassignBtnText}>
                      {t("match.unassignUmpire")}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>
        )}

        {/* TAB 4: SPIRIT OF THE GAME (ULTIMATE FRISBEE) */}
        {activeTab === "spirit" && match?.sport_type === "Ultimate Frisbee" && (
          <View style={styles.tabContent}>
            <SpiritScoreCard
              matchId={match.id}
              matchScores={match.scores}
              teamNames={[teamAName, teamBName]}
              canEdit={canStart}
              onSaved={(nextScores) =>
                setMatch((prev: any) => (prev ? { ...prev, scores: nextScores } : prev))
              }
            />
          </View>
        )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Rules Modal (Organizer only) */}
      {isOrganizer && (
        <RuleModal
          visible={ruleModalVisible}
          onClose={() => setRuleModalVisible(false)}
          onSave={handleSaveRules}
          sportType={match.sport_type}
          initialRules={match.settings}
          initialCourt={match.court}
          initialCity={match.location_city}
          initialCountry={match.location_country}
          canEditLocation={!match.tournament_id}
        />
      )}

      {/* 3-Dots Options Menu Modal */}
      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <TouchableOpacity
          style={styles.menuOverlay}
          activeOpacity={1}
          onPress={() => setMenuOpen(false)}
        >
          <View style={styles.menuCard}>
            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => {
                setMenuOpen(false);
                setQrModalVisible(true);
              }}
            >
              <Ionicons name="share-outline" size={17} color={ScoreBoardTheme.onSurfaceVariant} />
              <Text style={styles.menuItemText}>
                {t("match.shareLink") || "Share Link"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.menuItem, styles.menuItemDivider]}
              onPress={() => {
                setMenuOpen(false);
                if (canStart || subscriptionTier === "pro") {
                  setObsModalVisible(true);
                } else {
                  setProModalVisible(true);
                }
              }}
            >
              <Ionicons name="tv-outline" size={17} color={ScoreBoardTheme.onSurfaceVariant} />
              <Text style={styles.menuItemText}>
                {t("match.streamOverlay")}
              </Text>
            </TouchableOpacity>

            {user && isFollowing(matchIdStr, "match") && (
              <TouchableOpacity
                style={[styles.menuItem, styles.menuItemDivider]}
                onPress={() => {
                  setMenuOpen(false);
                  toggleMute(matchIdStr, "match");
                }}
              >
                <Ionicons
                  name={isMuted(matchIdStr, "match") ? "notifications-outline" : "notifications-off-outline"}
                  size={17}
                  color={ScoreBoardTheme.onSurfaceVariant}
                />
                <Text style={styles.menuItemText}>
                  {isMuted(matchIdStr, "match")
                    ? t("matchDetail.unmuteNotifications")
                    : t("matchDetail.muteNotifications")}
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.menuItem, styles.menuItemDivider]}
              onPress={() => {
                setMenuOpen(false);
                setReportModalVisible(true);
              }}
            >
              <Ionicons name="flag-outline" size={17} color={ScoreBoardTheme.onSurfaceVariant} />
              <Text style={styles.menuItemText}>
                {t("matchDetail.report")}
              </Text>
            </TouchableOpacity>

            {user?.id && match?.organizer_id && match.organizer_id !== user.id && (
              <TouchableOpacity
                style={[styles.menuItem, styles.menuItemDivider]}
                onPress={() => {
                  const targetId = match.organizer_id as string;
                  const alreadyBlocked = isBlocked(targetId);
                  setMenuOpen(false);
                  if (alreadyBlocked) {
                    Alert.alert(
                      "Unblock user?",
                      "You will see matches and tournaments from this user again.",
                      [
                        { text: "Cancel", style: "cancel" },
                        {
                          text: "Unblock",
                          onPress: async () => {
                            const { error } = await unblockUser(targetId);
                            if (error) {
                              Alert.alert("Error", "Could not unblock user.");
                            }
                          },
                        },
                      ]
                    );
                  } else {
                    Alert.alert(
                      "Block user?",
                      "You won't see matches or tournaments created by this user.",
                      [
                        { text: "Cancel", style: "cancel" },
                        {
                          text: "Block user",
                          style: "destructive",
                          onPress: async () => {
                            const { error } = await blockUser(targetId);
                            if (error) {
                              Alert.alert("Error", "Could not block user.");
                            } else {
                              router.back();
                            }
                          },
                        },
                      ]
                    );
                  }
                }}
              >
                <Ionicons
                  name="ban-outline"
                  size={17}
                  color={isBlocked(match.organizer_id) ? ScoreBoardTheme.onSurfaceVariant : "#ef4444"}
                />
                <Text
                  style={[
                    styles.menuItemText,
                    !isBlocked(match.organizer_id) && { color: "#ef4444" },
                  ]}
                >
                  {isBlocked(match.organizer_id) ? "Unblock user" : "Block user"}
                </Text>
              </TouchableOpacity>
            )}

            {canStart && isTeamRosterSport(match?.sport_type) && (
              <TouchableOpacity
                style={[styles.menuItem, styles.menuItemDivider]}
                onPress={() => {
                  setMenuOpen(false);
                  setRosterModalVisible(true);
                }}
              >
                <Ionicons name="people-outline" size={17} color={ScoreBoardTheme.onSurfaceVariant} />
                <Text style={styles.menuItemText}>
                  {t("matchDetail.teamRosters")}
                </Text>
              </TouchableOpacity>
            )}

            {canStart && !isCompleted && match.status !== "cancelled" && (
              <TouchableOpacity
                style={[styles.menuItem, styles.menuItemDivider]}
                onPress={() => {
                  setMenuOpen(false);
                  const teamA = match?.participants?.[0]?.name || "Team A";
                  const teamB = match?.participants?.[1]?.name || "Team B";
                  const award = async (winnerIndex: 0 | 1) => {
                    const { error } = await supabase.functions.invoke("finalize-match", {
                      body: { matchId: matchIdStr, walkover: true, winnerIndex },
                    });
                    if (error) {
                      Alert.alert(t("matchDetail.errorTitle"), error.message);
                    } else {
                      fetchMatch();
                    }
                  };
                  Alert.alert(
                    t("matchDetail.walkoverTitle"),
                    t("matchDetail.walkoverSelectWinnerShort"),
                    [
                      { text: teamA, onPress: () => award(0) },
                      { text: teamB, onPress: () => award(1) },
                      { text: t("common.cancel"), style: "cancel" },
                    ]
                  );
                }}
              >
                <Ionicons name="ribbon-outline" size={17} color={ScoreBoardTheme.onSurfaceVariant} />
                <Text style={styles.menuItemText}>
                  {t("matchDetail.walkoverTitle")}
                </Text>
              </TouchableOpacity>
            )}

            {isOrganizer && (
              <>
                <TouchableOpacity
                  style={[styles.menuItem, styles.menuItemDivider]}
                  onPress={() => {
                    setMenuOpen(false);
                    setRuleModalVisible(true);
                  }}
                >
                  <Ionicons name="options-outline" size={17} color={ScoreBoardTheme.onSurfaceVariant} />
                  <Text style={styles.menuItemText}>
                    {t("match.matchRules")}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  testID="match-detail-delete-btn"
                  style={[styles.menuItem, styles.menuItemDivider]}
                  onPress={() => {
                    setMenuOpen(false);
                    handleDeleteMatch();
                  }}
                >
                  <Ionicons name="trash-outline" size={17} color="#ef4444" />
                  <Text style={[styles.menuItemText, { color: "#ef4444" }]}>
                    {t("match.deleteMatch")}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Delete Match Confirmation Modal */}
      <Modal
        visible={deleteModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deletingMatch) setDeleteModalVisible(false);
        }}
      >
        <TouchableOpacity
          style={styles.menuOverlay}
          activeOpacity={1}
          onPress={() => !deletingMatch && setDeleteModalVisible(false)}
        >
          <View
            style={styles.confirmModalCard}
            onStartShouldSetResponder={() => true}
            testID="delete-match-confirm-modal"
          >
            <Text style={styles.confirmModalTitle}>
              {t("match.deleteMatch")}
            </Text>
            <Text style={styles.confirmModalBody}>
              {t("match.deleteMatchConfirm")}
            </Text>
            <View style={styles.confirmModalActions}>
              <TouchableOpacity
                style={styles.confirmCancelBtn}
                onPress={() => setDeleteModalVisible(false)}
                disabled={deletingMatch}
                activeOpacity={0.75}
              >
                <Text style={styles.confirmCancelText}>
                  {t("common.cancel")}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmDeleteBtn}
                onPress={confirmDeleteMatch}
                disabled={deletingMatch}
                activeOpacity={0.75}
                testID="confirm-delete-match-btn"
              >
                {deletingMatch ? (
                  <ActivityIndicator size="small" color="#f87171" />
                ) : (
                  <Text style={styles.confirmDeleteText}>
                    {t("match.deleteMatch")}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      <ShareQrModal
        visible={qrModalVisible}
        onClose={() => setQrModalVisible(false)}
        url={`https://skorbrd.com/match/${matchIdStr}`}
        title={formatVersusTitle(
          `${match?.participants?.[0]?.name || "Team A"} vs ${match?.participants?.[1]?.name || "Team B"}`
        )}
        onShare={handleShare}
      />

      <ReportModal
        visible={reportModalVisible}
        onClose={() => setReportModalVisible(false)}
        entityType="match"
        entityId={matchIdStr}
        entityLabel={`${match?.participants?.[0]?.name || "Team A"} vs ${match?.participants?.[1]?.name || "Team B"}`}
      />

      <ProUpgradeModal
        visible={proModalVisible}
        onClose={() => setProModalVisible(false)}
        onUpgraded={() => setSubscriptionTier("pro")}
      />

      {match?.id && (
        <StreamOverlayModal
          visible={obsModalVisible}
          onClose={() => setObsModalVisible(false)}
          matchId={match.id}
        />
      )}

      <RosterModal
        visible={rosterModalVisible}
        onClose={() => setRosterModalVisible(false)}
        matchId={matchIdStr}
        teamNames={[
          match?.participants?.[0]?.name || "Team A",
          match?.participants?.[1]?.name || "Team B",
        ]}
        initialRosters={[
          (match?.participants?.[0]?.players as RosterPlayer[]) || [],
          (match?.participants?.[1]?.players as RosterPlayer[]) || [],
        ]}
        onSaved={(teamIndex, players) => {
          setMatch((prev: any) => {
            if (!prev?.participants) return prev;
            const nextParticipants = prev.participants.map((p: any, idx: number) =>
              idx === teamIndex ? { ...p, players } : p
            );
            return { ...prev, participants: nextParticipants };
          });
        }}
      />

      <EventAttributionModal
        visible={Boolean(editingGoalEvent)}
        onClose={() => setEditingGoalEvent(null)}
        matchId={matchIdStr}
        sportType={match?.sport_type}
        event={editingGoalEvent}
        teamName={
          editingGoalEvent
            ? editingGoalEvent.side === "home"
              ? teamAName
              : teamBName
            : ""
        }
        players={
          editingGoalEvent
            ? getEligibleScorerPlayers(
                (match?.participants?.[editingGoalEvent.side === "home" ? 0 : 1]?.players as RosterPlayer[]) || [],
                extractEnteredSubNames(events, editingGoalEvent.side)
              )
            : []
        }
        onSaved={(eventId, attribution) => {
          setEvents((prev) =>
            prev.map((ev) =>
              ev.id === eventId
                ? { ...ev, event_data: { ...(ev.event_data || {}), ...attribution } }
                : ev
            )
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: ScoreBoardTheme.background,
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  loadingText: {
    marginTop: 12,
    color: ScoreBoardTheme.onSurfaceVariant,
    fontSize: 14,
  },
  errorTitle: {
    fontSize: 16,
    color: ScoreBoardTheme.onSurface,
    fontWeight: "700",
    marginTop: 12,
    marginBottom: 16,
  },
  backBtn: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHighest,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  backBtnText: {
    color: ScoreBoardTheme.onSurface,
    fontWeight: "600",
  },
  topNav: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  navCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
    minWidth: 0,
  },
  navSpacer: {
    width: 32,
  },
  tournamentPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    maxWidth: "100%",
  },
  tournamentPillText: {
    fontSize: 12,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  navTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurfaceVariant,
    textAlign: "center",
  },
  navIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: {
    padding: 16,
    paddingTop: 4,
    paddingBottom: 40,
  },
  heroCard: {
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    padding: 16,
    marginBottom: 16,
  },
  heroTopBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
    gap: 8,
  },
  heroTopLeft: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  heroTopRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  organizerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 28,
    paddingHorizontal: 9,
    borderRadius: 6,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    maxWidth: 160,
  },
  organizerPillText: {
    fontSize: 12,
    fontWeight: "500",
    color: ScoreBoardTheme.textMuted,
  },
  menuOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  menuCard: {
    width: "100%",
    maxWidth: 260,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    overflow: "hidden",
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  menuItemDivider: {
    borderTopWidth: 1,
    borderTopColor: ScoreBoardTheme.borderSubtle,
  },
  menuItemText: {
    fontSize: 14,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurface,
  },
  confirmModalCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    padding: 20,
  },
  confirmModalTitle: {
    fontSize: 17,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurface,
    marginBottom: 8,
  },
  confirmModalBody: {
    fontSize: 13,
    lineHeight: 19,
    color: ScoreBoardTheme.textMuted,
    marginBottom: 20,
  },
  confirmModalActions: {
    flexDirection: "row",
    gap: 10,
  },
  confirmCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: ScoreBoardTheme.surfaceContainerLow,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmCancelText: {
    fontSize: 13,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  confirmDeleteBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: "rgba(239, 68, 68, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(239, 68, 68, 0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  confirmDeleteText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#f87171",
  },
  sportBadge: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  sportBadgeText: {
    fontSize: 11,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  liveIndicator: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  clockPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    marginTop: 2,
  },
  clockPeriodText: {
    fontSize: 10,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  clockDigitsText: {
    fontFamily: "Digital7Mono",
    fontSize: 13,
    color: ScoreBoardTheme.onSurface,
  },
  clockStoppageText: {
    fontSize: 10,
    fontWeight: "600",
    color: "#f59e0b",
  },
  livePulse: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: ScoreBoardTheme.liveCrimson,
  },
  liveText: {
    fontSize: 11,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurface,
  },
  statusBadge: {
    fontSize: 11,
    fontWeight: "400",
    color: ScoreBoardTheme.textMuted,
  },
  courtBadge: {
    fontSize: 11,
    color: ScoreBoardTheme.textMuted,
  },
  matchupRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  teamSide: {
    flex: 1,
    alignItems: "center",
  },
  teamAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  avatarLetter: {
    fontSize: 18,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  teamTitle: {
    fontSize: 14,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurface,
    textAlign: "center",
    lineHeight: 18,
  },
  scoreCenter: {
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    maxWidth: "38%",
    flexShrink: 1,
  },
  scoreBox: {
    width: 72,
    height: 72,
    borderRadius: 14,
    backgroundColor: ScoreBoardTheme.surfaceContainerLow,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  scoreBoxText: {
    fontFamily: "Digital7Mono",
    fontSize: 40,
    color: ScoreBoardTheme.onSurface,
    fontVariant: ["tabular-nums"],
  },
  vsText: {
    fontSize: 12,
    fontWeight: "500",
    color: ScoreBoardTheme.textMuted,
  },
  matchDateText: {
    fontSize: 11,
    color: ScoreBoardTheme.textMuted,
    fontVariant: ["tabular-nums"],
  },
  matchLocationRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "center",
    gap: 3,
    maxWidth: "100%",
  },
  matchLocationText: {
    fontSize: 11,
    lineHeight: 14,
    color: ScoreBoardTheme.textMuted,
    textAlign: "center",
    flexShrink: 1,
  },
  heroDivider: {
    height: 1,
    backgroundColor: ScoreBoardTheme.borderSubtle,
    marginVertical: 16,
  },
  summaryTable: {
    backgroundColor: ScoreBoardTheme.surfaceContainerLow,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    overflow: "hidden",
  },
  summaryHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: ScoreBoardTheme.borderSubtle,
  },
  summaryHeaderText: {
    fontSize: 11,
    fontWeight: "500",
    color: ScoreBoardTheme.textMuted,
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  summaryRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: ScoreBoardTheme.borderSubtle,
  },
  summaryTeamCol: {
    flex: 1,
    paddingRight: 8,
  },
  summaryTeamCell: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  summaryTeamName: {
    fontSize: 13,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurface,
    flexShrink: 1,
  },
  servingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: ScoreBoardTheme.onSurface,
  },
  summaryNumCol: {
    width: 48,
    textAlign: "center",
  },
  summaryCellMuted: {
    fontFamily: "Digital7Mono",
    fontSize: 14,
    color: ScoreBoardTheme.textMuted,
    fontVariant: ["tabular-nums"],
  },
  summaryCellBold: {
    fontFamily: "Digital7Mono",
    fontSize: 14,
    fontWeight: "700",
    color: ScoreBoardTheme.onSurface,
    fontVariant: ["tabular-nums"],
  },
  bigScoreRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  bigScore: {
    fontFamily: "Digital7Mono",
    fontSize: 42,
    color: ScoreBoardTheme.onSurface,
    lineHeight: 46,
    fontVariant: ["tabular-nums"],
  },
  scoreColon: {
    fontFamily: "Digital7Mono",
    fontSize: 32,
    color: ScoreBoardTheme.textMuted,
  },
  setsHeader: {
    fontFamily: "Digital7Mono",
    fontSize: 12,
    color: ScoreBoardTheme.textMuted,
    fontVariant: ["tabular-nums"],
    marginBottom: 4,
  },
  liveGamePoints: {
    fontFamily: "Digital7Mono",
    fontSize: 12,
    color: ScoreBoardTheme.onSurfaceVariant,
    fontWeight: "500",
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  startScoreboardBtn: {
    backgroundColor: ScoreBoardTheme.onSurface,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 10,
    gap: 8,
    marginBottom: 16,
  },
  startScoreboardText: {
    color: ScoreBoardTheme.surfaceContainerLowest,
    fontSize: 14,
    fontWeight: "700",
  },
  tabsRow: {
    position: "relative",
    overflow: "hidden",
    backgroundColor: ScoreBoardTheme.surfaceContainerLow,
    borderRadius: 10,
    padding: 3,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  tabFadeLeft: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    width: 32,
    borderTopLeftRadius: 9,
    borderBottomLeftRadius: 9,
    experimental_backgroundImage:
      "linear-gradient(90deg, rgba(15, 18, 26, 0.96) 0%, rgba(15, 18, 26, 0) 100%)",
  },
  tabFadeRight: {
    position: "absolute",
    top: 0,
    bottom: 0,
    right: 0,
    width: 32,
    borderTopRightRadius: 9,
    borderBottomRightRadius: 9,
    experimental_backgroundImage:
      "linear-gradient(270deg, rgba(15, 18, 26, 0.96) 0%, rgba(15, 18, 26, 0) 100%)",
  },
  tabsScrollContent: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  tabBtn: {
    flexGrow: 1,
    flexDirection: "row",
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 7,
  },
  tabBtnActive: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHighest,
  },
  tabText: {
    fontSize: 12,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  tabTextActive: {
    color: ScoreBoardTheme.onSurface,
    fontWeight: "600",
  },
  tabContent: {
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#f8fafc",
    marginBottom: 12,
  },
  rulesHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  editRulesBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 6,
  },
  editRulesBtnText: {
    color: ScoreBoardTheme.onSurface,
    fontSize: 12,
    fontWeight: "500",
  },
  infoCard: {
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    padding: 18,
  },
  rulesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 8,
  },
  ruleBox: {
    flexBasis: "48%",
    flexGrow: 1,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    padding: 14,
  },
  ruleBoxFull: {
    flexBasis: "100%",
  },
  ruleBoxLabel: {
    fontSize: 11,
    fontWeight: "500",
    color: ScoreBoardTheme.textMuted,
    marginBottom: 4,
  },
  ruleBoxVal: {
    fontSize: 14,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurface,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
  },
  infoLabel: {
    fontSize: 13,
    color: "#94a3b8",
  },
  infoVal: {
    fontSize: 13,
    fontWeight: "700",
    color: "#f8fafc",
  },
  infoDivider: {
    height: 1,
    backgroundColor: "#1e293b",
  },
  umpireRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  umpireIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  umpireName: {
    fontSize: 14,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurface,
  },
  umpireSub: {
    fontSize: 12,
    color: ScoreBoardTheme.textMuted,
    marginTop: 2,
  },
  appointSection: {
    marginTop: 20,
  },
  selfAssignBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 10,
    gap: 8,
  },
  selfAssignBtnText: {
    color: ScoreBoardTheme.onSurface,
    fontSize: 13,
    fontWeight: "500",
  },
  unassignBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: "rgba(229, 72, 77, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(229, 72, 77, 0.25)",
    gap: 8,
  },
  unassignBtnText: {
    color: ScoreBoardTheme.error,
    fontSize: 13,
    fontWeight: "500",
  },
  subSectionTitle: {
    fontSize: 12,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurfaceVariant,
    marginBottom: 8,
  },
  searchInput: {
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: ScoreBoardTheme.onSurface,
    fontSize: 14,
    marginBottom: 8,
  },
  searchUserItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
  searchUserName: {
    fontSize: 13,
    fontWeight: "700",
    color: "#f8fafc",
  },
  searchUserEmail: {
    fontSize: 11,
    color: "#94a3b8",
  },
  emptyCard: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#151b2d",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#232d4b",
    padding: 32,
    gap: 8,
  },
  emptyText: {
    color: ScoreBoardTheme.textMuted,
    fontSize: 13,
    textAlign: "center",
  },
  eventItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#151b2d",
    borderWidth: 1,
    borderColor: "#232d4b",
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    gap: 12,
  },
  eventDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#4edea3",
  },
  eventBody: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  eventText: {
    fontSize: 13,
    color: "#f8fafc",
    fontWeight: "500",
  },
  eventTime: {
    fontSize: 11,
    color: ScoreBoardTheme.textMuted,
  },
});
