import React, { useState } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Keyboard,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLanguage, getSportTranslation } from "@/lib/i18n";
import { getDefaultTournamentRules, SUPPORTED_SPORTS } from "@/lib/sports";
import { SportIcon } from "@/components/SportIcon";
import { ScoreBoardTheme } from "@/constants/theme";
import { supabase } from "@/lib/supabase/client";
import { DropdownSelect } from "@/components/common/DropdownSelect";
import { FeedbackModal } from "@/components/common/FeedbackModal";

export interface CreateTournamentModalProps {
  visible: boolean;
  onClose: () => void;
  onCreateSuccess: (tournamentId: string) => void;
  userId: string;
}

import { SUPPORTED_SPORT_VALUES } from "@/lib/sports";

const SPORTS = SUPPORTED_SPORT_VALUES;

const STAGE_TYPES: Array<{
  key: "bracket" | "groups" | "double_elimination" | "league" | "americano" | "mexicano";
  labelPt: string;
  labelEn: string;
  descPt: string;
  descEn: string;
  padelOnly?: boolean;
}> = [
  {
    key: "bracket",
    labelPt: "Eliminatória",
    labelEn: "Single Elimination",
    descPt: "Quem perde é eliminado da prova",
    descEn: "Standard knockout bracket",
  },
  {
    key: "groups",
    labelPt: "Fase de Grupos",
    labelEn: "Group Stage",
    descPt: "Todos contra todos no grupo",
    descEn: "Round robin group matches",
  },
  {
    key: "league",
    labelPt: "Liga",
    labelEn: "League (Round Robin)",
    descPt: "Tabela única todos contra todos",
    descEn: "Single round-robin standings table",
  },
  {
    key: "double_elimination",
    labelPt: "Dupla Eliminatória",
    labelEn: "Double Elimination",
    descPt: "Quadro com repescagem de derrotados",
    descEn: "Winners & losers brackets",
  },
  {
    key: "americano",
    labelPt: "Padel Americano",
    labelEn: "Padel Americano",
    descPt: "Parceiros rotativos, pontuação individual",
    descEn: "Rotating partners, individual points",
    padelOnly: true,
  },
  {
    key: "mexicano",
    labelPt: "Padel Mexicano",
    labelEn: "Padel Mexicano",
    descPt: "Emparelhamento dinâmico por classificação",
    descEn: "Dynamic pairing by live standings",
    padelOnly: true,
  },
];

const VISIBILITY_OPTIONS: Array<{
  key: "public" | "unlisted" | "private";
  labelPt: string;
  labelEn: string;
  icon: keyof typeof Ionicons.glyphMap;
}> = [
  { key: "public", labelPt: "Público", labelEn: "Public", icon: "globe-outline" },
  { key: "unlisted", labelPt: "Não Listado", labelEn: "Unlisted", icon: "link-outline" },
  { key: "private", labelPt: "Privado", labelEn: "Private", icon: "lock-closed-outline" },
];

const PRESET_TEAMS = [4, 8, 16, 32];

export function CreateTournamentModal({
  visible,
  onClose,
  onCreateSuccess,
  userId,
}: CreateTournamentModalProps) {
  const { t, locale } = useLanguage();
  const isPt = locale === "pt";

  const [name, setName] = useState("");
  const [sport, setSport] = useState<string>(SUPPORTED_SPORTS[0].value);
  const [stage1Type, setStage1Type] = useState<"bracket" | "groups" | "double_elimination" | "league" | "americano" | "mexicano">("bracket");
  const [pointsPerMatch, setPointsPerMatch] = useState<number>(24);
  const [maxTeams, setMaxTeams] = useState<number | "">(16);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [locationCity, setLocationCity] = useState("");
  const [locationCountry, setLocationCountry] = useState("");
  const [visibility, setVisibility] = useState<"public" | "unlisted" | "private">("public");
  const [submitting, setSubmitting] = useState(false);
  const [feedbackModalVisible, setFeedbackModalVisible] = useState(false);
  const [createdTournamentId, setCreatedTournamentId] = useState<string | null>(null);

  const resetForm = () => {
    setName("");
    setSport(SUPPORTED_SPORTS[0].value);
    setStage1Type("bracket");
    setPointsPerMatch(24);
    setMaxTeams(16);
    setStartDate("");
    setEndDate("");
    setLocationCity("");
    setLocationCountry("");
    setVisibility("public");
    setSubmitting(false);
    setFeedbackModalVisible(false);
    setCreatedTournamentId(null);
  };

  const handleClose = () => {
    if (!submitting) {
      resetForm();
      onClose();
    }
  };

  const handleSubmit = async () => {
    if (!userId) {
      Alert.alert(
        isPt ? "Autenticação Necessária" : "Authentication Required",
        isPt ? "Precisa de ter sessão iniciada." : "Please sign in to create an event."
      );
      return;
    }

    const trimmedName = name.trim();
    if (!trimmedName) {
      Alert.alert(
        isPt ? "Campo Obrigatório" : "Required Field",
        isPt ? "Por favor introduza o nome do torneio." : "Please enter a tournament name."
      );
      return;
    }

    const trimmedStart = startDate.trim();
    const trimmedEnd = endDate.trim();

    if (trimmedStart && isNaN(Date.parse(trimmedStart))) {
      Alert.alert(
        isPt ? "Data Inválida" : "Invalid Date",
        isPt
          ? "A data de início deve estar no formato AAAA-MM-DD."
          : "Start date must be in YYYY-MM-DD format."
      );
      return;
    }

    if (trimmedEnd && isNaN(Date.parse(trimmedEnd))) {
      Alert.alert(
        isPt ? "Data Inválida" : "Invalid Date",
        isPt
          ? "A data de fim deve estar no formato AAAA-MM-DD."
          : "End date must be in YYYY-MM-DD format."
      );
      return;
    }

    if (trimmedStart && trimmedEnd && new Date(trimmedStart) > new Date(trimmedEnd)) {
      Alert.alert(
        isPt ? "Data Inválida" : "Invalid Date",
        isPt
          ? "A data de início não pode ser posterior à data de fim."
          : "Tournament Start Date cannot be after the End Date."
      );
      return;
    }

    // Default sport-specific scoring settings (par with web)
    const defaultSettings: Record<string, any> = { ...getDefaultTournamentRules(sport) };
    if (sport === "Padel") {
      defaultSettings.set_type = "tiebreak";
    }
    if (sport === "Football" || sport === "Futsal") {
      defaultSettings.duration = sport === "Futsal" ? 40 : 90;
      defaultSettings.format = "halves";
    }
    if (sport === "Basketball") {
      defaultSettings.quarter_minutes = 10;
      defaultSettings.shot_clock_seconds = 24;
    }

    const rawMax = typeof maxTeams === "number" ? maxTeams : 16;
    const resolvedMax =
      stage1Type === "league" || stage1Type === "americano" || stage1Type === "mexicano"
        ? Math.min(rawMax, 32)
        : rawMax;

    const settings = {
      max_teams: resolvedMax,
      default: defaultSettings,
      stage_1: {
        type: stage1Type,
        ...((stage1Type === "americano" || stage1Type === "mexicano") && {
          points_per_match: pointsPerMatch,
        }),
        ...(stage1Type === "groups" && {
          advance_per_group: 2,
          advance_best_thirds: 0,
        }),
      },
    };

    setSubmitting(true);
    try {
      const { data, error } = await supabase
        .from("tournaments")
        .insert({
          name: trimmedName,
          sport_type: sport,
          organizer_id: userId,
          status: "pending",
          settings: settings,
          start_date: trimmedStart || null,
          end_date: trimmedEnd || null,
          location_city: locationCity.trim() || null,
          location_country: locationCountry.trim() || null,
          visibility: visibility,
        })
        .select("id")
        .single();

      if (error) {
        throw error;
      }

      if (data?.id) {
        setCreatedTournamentId(data.id);
        setFeedbackModalVisible(true);
      }
    } catch (err: any) {
      Alert.alert(
        isPt ? "Erro ao Criar Torneio" : "Error Creating Tournament",
        err?.message || (isPt ? "Ocorreu um erro inesperado." : "An unexpected error occurred.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Modal
        visible={visible}
        animationType="slide"
        transparent={true}
        onRequestClose={handleClose}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.overlay}
        >
          <View style={styles.modalContainer}>
            {/* Header */}
            <TouchableOpacity
              activeOpacity={1}
              onPress={Keyboard.dismiss}
              style={styles.header}
            >
              <View style={styles.headerTitleRow}>
                <View style={styles.headerIconContainer}>
                  <Ionicons name="trophy" size={20} color={ScoreBoardTheme.onSurfaceVariant} />
                </View>
                <View>
                  <Text style={styles.headerTitle}>
                    {isPt ? "Criar Novo Torneio" : "Create New Tournament"}
                  </Text>
                  <Text style={styles.headerSubtitle}>
                    {isPt ? "Configure a sua competição" : "Configure your competition"}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={handleClose}
                style={styles.closeBtn}
                testID="close-create-tournament-modal"
                disabled={submitting}
              >
                <Ionicons name="close" size={22} color="#94a3b8" />
              </TouchableOpacity>
            </TouchableOpacity>

            <ScrollView
              style={styles.body}
              contentContainerStyle={styles.bodyContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Tournament Name */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>
                  {isPt ? "Nome do Torneio *" : "Tournament Name *"}
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder={isPt ? "Ex: Torneio de Padel Primavera 2026" : "e.g., Spring Padel Open 2026"}
                  placeholderTextColor="#64748b"
                  value={name}
                  onChangeText={setName}
                  autoFocus={true}
                  editable={!submitting}
                  returnKeyType="done"
                  onSubmitEditing={Keyboard.dismiss}
                  testID="tournament-name-input"
                />
              </View>

              {/* Sport Selector Dropdown */}
              <DropdownSelect
                label={isPt ? "Modalidade Desportiva" : "Sport"}
                value={sport}
                options={SPORTS.map((s) => ({
                  value: s,
                  label: getSportTranslation(s, t),
                  icon: <SportIcon sport={s} size={18} />,
                  testID: `sport-select-${s.toLowerCase().replace(/\s+/g, "-")}`,
                }))}
                onSelect={setSport}
                testID="tournament-sport-dropdown"
                disabled={submitting}
              />

              {/* Stage 1 Format Dropdown */}
              <DropdownSelect
                label={isPt ? "Formato da 1ª Fase" : "1st Stage Format"}
                value={stage1Type}
                options={STAGE_TYPES.filter((st) => !st.padelOnly || sport === "Padel").map((st) => ({
                  value: st.key,
                  label: isPt ? st.labelPt : st.labelEn,
                  desc: isPt ? st.descPt : st.descEn,
                  icon: (
                    <Ionicons
                      name={
                        st.key === "bracket"
                          ? "git-network-outline"
                          : st.key === "groups"
                          ? "grid-outline"
                          : st.key === "americano" || st.key === "mexicano"
                          ? "shuffle-outline"
                          : "repeat-outline"
                      }
                      size={18}
                      color={ScoreBoardTheme.onSurfaceVariant}
                    />
                  ),
                  testID: `stage-select-${st.key}`,
                }))}
                onSelect={(val) => setStage1Type(val as any)}
                testID="tournament-format-dropdown"
                disabled={submitting}
              />

            {(stage1Type === "americano" || stage1Type === "mexicano") && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>
                  {isPt ? "Pontos por Jogo" : "Points per Match"}
                </Text>
                <View style={styles.presetRow}>
                  {[16, 21, 24, 32].map((pts) => {
                    const isSelected = pointsPerMatch === pts;
                    return (
                      <TouchableOpacity
                        key={pts}
                        style={[styles.presetPill, isSelected && styles.presetPillActive]}
                        onPress={() => setPointsPerMatch(pts)}
                        disabled={submitting}
                      >
                        <Text
                          style={[
                            styles.presetPillText,
                            isSelected && styles.presetPillTextActive,
                          ]}
                        >
                          {pts}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Max Teams */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>
                {isPt ? "Número Máximo de Equipas" : "Max Teams"}
              </Text>
              <View style={styles.presetRow}>
                {PRESET_TEAMS.map((num) => {
                  const isSelected = maxTeams === num;
                  return (
                    <TouchableOpacity
                      key={num}
                      style={[styles.presetPill, isSelected && styles.presetPillActive]}
                      onPress={() => setMaxTeams(num)}
                      disabled={submitting}
                    >
                      <Text
                        style={[
                          styles.presetPillText,
                          isSelected && styles.presetPillTextActive,
                        ]}
                      >
                        {num}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Dates (Start & End) */}
            <View style={styles.datesRow}>
              <View style={[styles.fieldGroup, { flex: 1 }]}>
                <Text style={styles.label}>
                  {isPt ? "Data de Início" : "Start Date"}
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor="#64748b"
                  value={startDate}
                  onChangeText={setStartDate}
                  editable={!submitting}
                  testID="start-date-input"
                />
              </View>
              <View style={[styles.fieldGroup, { flex: 1 }]}>
                <Text style={styles.label}>
                  {isPt ? "Data de Fim" : "End Date"}
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor="#64748b"
                  value={endDate}
                  onChangeText={setEndDate}
                  editable={!submitting}
                  testID="end-date-input"
                />
              </View>
            </View>

            {/* Visibility */}
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={[styles.fieldGroup, { flex: 1 }]}>
                <Text style={styles.label}>
                  {isPt ? "Cidade (Opcional)" : "City (Optional)"}
                </Text>
                <TextInput
                  style={styles.input}
                  value={locationCity}
                  onChangeText={setLocationCity}
                  placeholder={isPt ? "ex. Lisboa" : "e.g. Lisbon"}
                  placeholderTextColor="#64748b"
                  editable={!submitting}
                  maxLength={80}
                />
              </View>
              <View style={[styles.fieldGroup, { flex: 1 }]}>
                <Text style={styles.label}>
                  {isPt ? "País (Opcional)" : "Country (Optional)"}
                </Text>
                <TextInput
                  style={styles.input}
                  value={locationCountry}
                  onChangeText={setLocationCountry}
                  placeholder={isPt ? "ex. Portugal" : "e.g. Portugal"}
                  placeholderTextColor="#64748b"
                  editable={!submitting}
                  maxLength={80}
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>
                {isPt ? "Visibilidade" : "Visibility"}
              </Text>
              <View style={styles.visibilityRow}>
                {VISIBILITY_OPTIONS.map((v) => {
                  const isSelected = visibility === v.key;
                  return (
                    <TouchableOpacity
                      key={v.key}
                      style={[styles.visibilityPill, isSelected && styles.visibilityPillActive]}
                      onPress={() => setVisibility(v.key)}
                      disabled={submitting}
                      testID={`visibility-select-${v.key}`}
                    >
                      <Ionicons
                        name={v.icon}
                        size={15}
                        color={isSelected ? ScoreBoardTheme.surfaceContainerLowest : ScoreBoardTheme.onSurfaceVariant}
                        style={{ marginRight: 6 }}
                      />
                      <Text
                        style={[
                          styles.visibilityPillText,
                          isSelected && styles.visibilityPillTextActive,
                        ]}
                      >
                        {isPt ? v.labelPt : v.labelEn}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </ScrollView>

          {/* Footer Actions */}
          <View style={styles.footer}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={handleClose}
              disabled={submitting}
              testID="cancel-create-btn"
            >
              <Text style={styles.cancelBtnText}>
                {isPt ? "Cancelar" : "Cancel"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.submitBtn, submitting && styles.submitBtnDisabled]}
              onPress={handleSubmit}
              disabled={submitting}
              testID="submit-create-btn"
            >
              {submitting ? (
                <ActivityIndicator size="small" color={ScoreBoardTheme.surfaceContainerLowest} />
              ) : (
                <>
                  <Ionicons
                    name="checkmark"
                    size={18}
                    color={ScoreBoardTheme.surfaceContainerLowest}
                    style={{ marginRight: 6 }}
                  />
                  <Text style={styles.submitBtnText}>
                    {isPt ? "Criar Torneio" : "Create Tournament"}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

      <FeedbackModal
        inline
        visible={feedbackModalVisible}
        type="success"
        title={isPt ? "Sucesso" : "Success"}
        message={isPt ? "Torneio criado com sucesso!" : "Tournament created successfully!"}
        confirmText="OK"
        testID="success-modal-confirm-btn"
        onConfirm={() => {
          setFeedbackModalVisible(false);
          const id = createdTournamentId;
          resetForm();
          if (id) {
            onCreateSuccess(id);
          }
        }}
      />
    </Modal>
  </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.75)",
    justifyContent: "flex-end",
  },
  modalContainer: {
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    maxHeight: "90%",
    paddingTop: 16,
    paddingBottom: Platform.OS === "ios" ? 36 : 44,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: ScoreBoardTheme.borderSubtle,
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  headerIconContainer: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: ScoreBoardTheme.surfaceContainerHighest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: ScoreBoardTheme.onSurface,
  },
  headerSubtitle: {
    fontSize: 12,
    color: ScoreBoardTheme.onSurfaceVariant,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
  },
  body: {
    maxHeight: 520,
  },
  bodyContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  fieldGroup: {
    marginBottom: 18,
  },
  label: {
    fontSize: 12,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurfaceVariant,
    marginBottom: 8,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: ScoreBoardTheme.onSurface,
    fontSize: 14,
  },
  sportsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  sportCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
    gap: 8,
  },
  sportCardActive: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHighest,
    borderColor: ScoreBoardTheme.onSurfaceVariant,
  },
  sportCardText: {
    fontSize: 13,
    color: ScoreBoardTheme.onSurfaceVariant,
    fontWeight: "500",
  },
  sportCardTextActive: {
    color: ScoreBoardTheme.onSurface,
    fontWeight: "700",
  },
  stageOptionsColumn: {
    gap: 8,
  },
  stageCard: {
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 10,
    padding: 12,
  },
  stageCardActive: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHighest,
    borderColor: ScoreBoardTheme.onSurfaceVariant,
  },
  stageCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  stageCardTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  stageCardTitleActive: {
    color: ScoreBoardTheme.onSurface,
  },
  stageCardDesc: {
    fontSize: 11,
    color: ScoreBoardTheme.textMuted,
    marginTop: 4,
    marginLeft: 26,
  },
  presetRow: {
    flexDirection: "row",
    gap: 10,
  },
  presetPill: {
    flex: 1,
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  presetPillActive: {
    backgroundColor: ScoreBoardTheme.onSurface,
    borderColor: ScoreBoardTheme.onSurface,
  },
  presetPillText: {
    fontSize: 14,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  presetPillTextActive: {
    color: ScoreBoardTheme.surfaceContainerLowest,
    fontWeight: "700",
  },
  datesRow: {
    flexDirection: "row",
    gap: 12,
  },
  visibilityRow: {
    flexDirection: "row",
    gap: 8,
  },
  visibilityPill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  visibilityPillActive: {
    backgroundColor: ScoreBoardTheme.onSurface,
    borderColor: ScoreBoardTheme.onSurface,
  },
  visibilityPillText: {
    fontSize: 12,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  visibilityPillTextActive: {
    color: ScoreBoardTheme.surfaceContainerLowest,
    fontWeight: "700",
  },
  footer: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: ScoreBoardTheme.borderSubtle,
    gap: 12,
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: ScoreBoardTheme.surfaceContainerHighest,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: {
    color: ScoreBoardTheme.onSurfaceVariant,
    fontSize: 14,
    fontWeight: "600",
  },
  submitBtn: {
    flex: 1.6,
    backgroundColor: ScoreBoardTheme.onSurface,
    borderRadius: 10,
    paddingVertical: 13,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  submitBtnDisabled: {
    opacity: 0.6,
  },
  submitBtnText: {
    color: ScoreBoardTheme.surfaceContainerLowest,
    fontSize: 14,
    fontWeight: "700",
  },
});
