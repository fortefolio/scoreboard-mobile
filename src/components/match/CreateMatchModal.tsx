import React, { useState, useEffect, useRef } from "react";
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
import { SUPPORTED_SPORTS } from "@/lib/sports";
import { SportIcon } from "@/components/SportIcon";
import { ScoreBoardTheme } from "@/constants/theme";
import { supabase } from "@/lib/supabase/client";
import { DropdownSelect } from "@/components/common/DropdownSelect";
import { DateTimePickerModal } from "@/components/common/DateTimePickerModal";
import { FeedbackModal } from "@/components/common/FeedbackModal";
import { SavedTeamsModal } from "@/components/rosters/SavedTeamsModal";
import { buildMatchParticipantFromSavedTeam, type SavedTeam } from "@/lib/rosters/savedTeams";

export interface CreateMatchModalProps {
  visible: boolean;
  onClose: () => void;
  onCreateSuccess: (matchId?: string) => void;
  userId: string;
}

import { SUPPORTED_SPORT_VALUES } from "@/lib/sports";

const SPORTS = SUPPORTED_SPORT_VALUES;

export function CreateMatchModal({
  visible,
  onClose,
  onCreateSuccess,
  userId,
}: CreateMatchModalProps) {
  const { t, locale } = useLanguage();
  const isPt = locale === "pt";

  const [team1, setTeam1] = useState("");
  const [team2, setTeam2] = useState("");
  const [savedTeam1, setSavedTeam1] = useState<SavedTeam | null>(null);
  const [savedTeam2, setSavedTeam2] = useState<SavedTeam | null>(null);
  const [savedPickerTarget, setSavedPickerTarget] = useState<1 | 2 | null>(null);
  const [sport, setSport] = useState<string>(SUPPORTED_SPORTS[0].value);
  const [matchDate, setMatchDate] = useState("");
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [locationCity, setLocationCity] = useState("");
  const [locationCountry, setLocationCountry] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedbackModalVisible, setFeedbackModalVisible] = useState(false);
  const [createdMatchId, setCreatedMatchId] = useState<string | null>(null);
  const scrollRef = useRef<any>(null);

  const scrollToBottom = () => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150);
  };

  const resetForm = () => {
    setTeam1("");
    setTeam2("");
    setSavedTeam1(null);
    setSavedTeam2(null);
    setSavedPickerTarget(null);
    setSport(SUPPORTED_SPORTS[0].value);
    setMatchDate("");
    setLocationCity("");
    setLocationCountry("");
    setSubmitting(false);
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
        isPt ? "Precisa de ter sessão iniciada." : "Please sign in to create a match."
      );
      return;
    }

    const trimmedTeam1 = team1.trim();
    const trimmedTeam2 = team2.trim();

    if (!trimmedTeam1 || !trimmedTeam2) {
      Alert.alert(
        isPt ? "Campos Obrigatórios" : "Required Fields",
        isPt
          ? "Por favor introduza o nome de ambas as equipas/jogadores."
          : "Please enter both team/player names."
      );
      return;
    }

    let finalDate = new Date().toISOString();
    const trimmedDate = matchDate.trim();
    if (trimmedDate) {
      const parsedDate = new Date(trimmedDate);
      if (isNaN(parsedDate.getTime())) {
        Alert.alert(
          isPt ? "Data Inválida" : "Invalid Date",
          isPt
            ? "Formato de data inválido. Use AAAA-MM-DD ou AAAA-MM-DD HH:mm."
            : "Invalid date format. Use YYYY-MM-DD or YYYY-MM-DD HH:mm."
        );
        return;
      }
      finalDate = parsedDate.toISOString();
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase
        .from("matches")
        .insert({
          organizer_id: userId,
          umpire_id: userId,
          umpire_invite_status: "accepted",
          sport_type: sport,
          participants: [
            buildMatchParticipantFromSavedTeam(trimmedTeam1, savedTeam1),
            buildMatchParticipantFromSavedTeam(trimmedTeam2, savedTeam2),
          ],
          tournament_id: null,
          status: "scheduled",
          scheduled_at: finalDate,
          location_city: locationCity.trim() || null,
          location_country: locationCountry.trim() || null,
        })
        .select()
        .single();

      if (error) throw error;

      if (data?.id) {
        setCreatedMatchId(data.id);
        setFeedbackModalVisible(true);
      }
    } catch (err: any) {
      Alert.alert(
        isPt ? "Erro ao Criar Jogo" : "Error Creating Match",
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
          behavior={Platform.OS === "ios" ? "padding" : "height"}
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
                  <Ionicons name="tennisball" size={20} color={ScoreBoardTheme.onSurfaceVariant} />
                </View>
                <View>
                  <Text style={styles.headerTitle}>
                    {isPt ? "Criar Novo Jogo" : "Create New Match"}
                  </Text>
                  <Text style={styles.headerSubtitle}>
                    {isPt ? "Agende um jogo individual" : "Schedule a standalone match"}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={handleClose}
                style={styles.closeBtn}
                testID="close-create-match-modal"
                disabled={submitting}
              >
                <Ionicons name="close" size={22} color="#94a3b8" />
              </TouchableOpacity>
            </TouchableOpacity>

            <ScrollView
              ref={scrollRef}
              style={styles.body}
              contentContainerStyle={styles.bodyContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
            >
              {/* Team 1 & Team 2 */}
              <View style={styles.teamsRow}>
                <View style={[styles.fieldGroup, { flex: 1 }]}>
                  <Text style={styles.label}>
                    {isPt ? "Equipa / Jogador 1 *" : "Team / Player 1 *"}
                  </Text>
                  <TextInput
                    style={styles.input}
                    placeholder={isPt ? "Ex: Equipa Alfa" : "e.g., Team Alpha"}
                    placeholderTextColor="#64748b"
                    value={team1}
                    onChangeText={(v) => {
                      setTeam1(v);
                      if (savedTeam1) setSavedTeam1(null);
                    }}
                    autoFocus={true}
                    editable={!submitting}
                    returnKeyType="done"
                    onSubmitEditing={Keyboard.dismiss}
                    testID="match-team1-input"
                  />
                  <TouchableOpacity
                    onPress={() => setSavedPickerTarget(1)}
                    disabled={submitting}
                    style={{ marginTop: 4 }}
                  >
                    <Text style={{ color: "#94a3b8", fontSize: 11, fontWeight: "600" }}>
                      {isPt ? "Usar equipa guardada" : "Pick saved team"}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={[styles.fieldGroup, { flex: 1 }]}>
                  <Text style={styles.label}>
                    {isPt ? "Equipa / Jogador 2 *" : "Team / Player 2 *"}
                  </Text>
                  <TextInput
                    style={styles.input}
                    placeholder={isPt ? "Ex: Equipa Beta" : "e.g., Team Beta"}
                    placeholderTextColor="#64748b"
                    value={team2}
                    onChangeText={(v) => {
                      setTeam2(v);
                      if (savedTeam2) setSavedTeam2(null);
                    }}
                    editable={!submitting}
                    returnKeyType="done"
                    onSubmitEditing={Keyboard.dismiss}
                    testID="match-team2-input"
                  />
                  <TouchableOpacity
                    onPress={() => setSavedPickerTarget(2)}
                    disabled={submitting}
                    style={{ marginTop: 4 }}
                  >
                    <Text style={{ color: "#94a3b8", fontSize: 11, fontWeight: "600" }}>
                      {isPt ? "Usar equipa guardada" : "Pick saved team"}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Sport Selector Dropdown */}
              <DropdownSelect
                label={isPt ? "Modalidade Desportiva" : "Sport"}
                value={sport}
                options={SPORTS.map((s) => ({
                  value: s,
                  label: getSportTranslation(s, t),
                  icon: <SportIcon sport={s} size={18} />,
                  testID: `match-sport-select-${s.toLowerCase().replace(/\s+/g, "-")}`,
                }))}
                onSelect={setSport}
                testID="match-sport-dropdown"
                disabled={submitting}
              />

            {/* Scheduled Date */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>
                {isPt ? "Data e Hora Agendada" : "Scheduled Date & Time"}
              </Text>
              <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder={isPt ? "AAAA-MM-DD HH:mm (opcional)" : "YYYY-MM-DD HH:mm (optional)"}
                  placeholderTextColor="#64748b"
                  value={matchDate}
                  onChangeText={setMatchDate}
                  editable={!submitting}
                  testID="match-date-input"
                />
                <TouchableOpacity
                  style={{
                    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
                    borderWidth: 1,
                    borderColor: ScoreBoardTheme.borderSubtle,
                    borderRadius: 12,
                    paddingHorizontal: 14,
                    paddingVertical: 12,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                  onPress={() => {
                    Keyboard.dismiss();
                    setDatePickerVisible(true);
                  }}
                  disabled={submitting}
                  testID="match-date-picker-btn"
                  accessibilityLabel={isPt ? "Escolher data e hora" : "Pick date and time"}
                >
                  <Ionicons name="calendar-outline" size={18} color={ScoreBoardTheme.onSurface} />
                </TouchableOpacity>
              </View>
              <Text style={styles.fieldHelper}>
                {isPt
                  ? "Se deixar em branco, o jogo será agendado para o momento atual."
                  : "If left blank, match will be scheduled for the current moment."}
              </Text>
            </View>

            <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
              <View style={[styles.fieldGroup, { flex: 1 }]}>
                <Text style={styles.label}>
                  {isPt ? "Cidade (Opcional)" : "City (Optional)"}
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder={isPt ? "ex. Lisboa" : "e.g. Lisbon"}
                  placeholderTextColor="#64748b"
                  value={locationCity}
                  onChangeText={setLocationCity}
                  onFocus={scrollToBottom}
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
                  placeholder={isPt ? "ex. Portugal" : "e.g. Portugal"}
                  placeholderTextColor="#64748b"
                  value={locationCountry}
                  onChangeText={setLocationCountry}
                  onFocus={scrollToBottom}
                  editable={!submitting}
                  maxLength={80}
                />
              </View>
            </View>
          </ScrollView>

          {/* Footer Actions */}
          <View style={styles.footer}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={handleClose}
              disabled={submitting}
              testID="cancel-create-match-btn"
            >
              <Text style={styles.cancelBtnText}>
                {isPt ? "Cancelar" : "Cancel"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.submitBtn, submitting && styles.submitBtnDisabled]}
              onPress={handleSubmit}
              disabled={submitting}
              testID="submit-create-match-btn"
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
                    {isPt ? "Criar Jogo" : "Create Match"}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

      <SavedTeamsModal
        visible={savedPickerTarget !== null}
        onClose={() => setSavedPickerTarget(null)}
        userId={userId}
        locale={locale}
        onSelectTeam={(picked) => {
          if (savedPickerTarget === 1) {
            setSavedTeam1(picked);
            setTeam1(picked.name);
          } else if (savedPickerTarget === 2) {
            setSavedTeam2(picked);
            setTeam2(picked.name);
          }
        }}
      />

      <DateTimePickerModal
        visible={datePickerVisible}
        initialValue={matchDate}
        locale={locale}
        onClose={() => setDatePickerVisible(false)}
        onConfirm={setMatchDate}
        onClear={() => setMatchDate("")}
      />

      <FeedbackModal
        inline
        visible={feedbackModalVisible}
        type="success"
        title={isPt ? "Jogo criado" : "Match created"}
        message={
          isPt
            ? "O seu jogo está agendado e pronto a pontuar."
            : "Your match is scheduled and ready to score."
        }
        confirmText={isPt ? "Concluir" : "Done"}
        testID="success-modal-confirm-btn"
        onConfirm={() => {
          setFeedbackModalVisible(false);
          const id = createdMatchId;
          resetForm();
          onCreateSuccess(id || undefined);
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
    flexShrink: 1,
  },
  bodyContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
  },
  teamsRow: {
    flexDirection: "row",
    gap: 12,
  },
  fieldGroup: {
    marginBottom: 18,
  },
  label: {
    fontSize: 12,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurfaceVariant,
    marginBottom: 8,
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
  fieldHelper: {
    fontSize: 11,
    color: ScoreBoardTheme.textMuted,
    marginTop: 6,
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
