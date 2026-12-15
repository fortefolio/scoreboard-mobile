import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { TopBar } from "@/components/TopBar";
import { TurnstileModal } from "@/components/TurnstileModal";
import { ScoreBoardTheme } from "@/constants/theme";
import { useLanguage } from "@/lib/i18n";
import { supabase } from "@/lib/supabase/client";

const TURNSTILE_SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY || "";

export default function TournamentSignupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { locale } = useLanguage();
  const isPt = locale === "pt";

  const [tournament, setTournament] = useState<any | null>(null);
  const [participantCount, setParticipantCount] = useState<number>(0);
  const [teamName, setTeamName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [formResponses, setFormResponses] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [requiresConfirmation, setRequiresConfirmation] = useState(false);
  const [turnstileModalVisible, setTurnstileModalVisible] = useState(false);

  const tournamentId = (Array.isArray(id) ? id[0] : id) || "";

  useEffect(() => {
    if (!tournamentId) return;

    const fetchTournament = async () => {
      try {
        const { data, error } = await supabase
          .from("tournaments")
          .select("id, name, sport_type, status, settings, signup_schema")
          .eq("id", tournamentId)
          .single();

        if (error) throw error;
        setTournament(data);

        // Pre-fill initial form fields
        const initialResponses: Record<string, any> = {};
        (data.signup_schema || []).forEach((field: any) => {
          initialResponses[field.id] = field.type === "checkbox" ? false : "";
        });
        setFormResponses(initialResponses);

        const { count } = await supabase
          .from("tournament_participants")
          .select("id", { count: "exact", head: true })
          .eq("tournament_id", tournamentId);

        setParticipantCount(count || 0);
      } catch (e) {
        console.warn("Tournament signup load error:", e);
      } finally {
        setLoading(false);
      }
    };

    fetchTournament();
  }, [tournamentId]);

  const maxTeams = tournament?.settings?.max_teams ?? 16;
  const isFull = participantCount >= maxTeams;

  const submitSignup = async (turnstileToken?: string) => {
    setSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke("tournament-signup", {
        body: {
          tournamentId,
          name: teamName.trim(),
          contactEmail: contactEmail.trim().toLowerCase(),
          formResponses,
          ...(turnstileToken ? { turnstileToken } : {}),
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setRequiresConfirmation(Boolean(data?.requiresConfirmation));
      setSuccess(true);
    } catch (e: any) {
      Alert.alert(
        isPt ? "Erro na Inscrição" : "Registration Error",
        e.message || (isPt ? "Ocorreu um erro ao submeter a inscrição." : "An error occurred while submitting registration.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async () => {
    if (!teamName.trim() || !contactEmail.trim()) {
      Alert.alert(
        isPt ? "Campos Obrigatórios" : "Required Fields",
        isPt ? "Por favor preencha o nome da equipa e o email de contacto." : "Please enter a team name and contact email."
      );
      return;
    }

    if (tournament?.status !== "pending") {
      Alert.alert(
        isPt ? "Inscrições Encerradas" : "Registration Closed",
        isPt ? "As inscrições para este torneio já não se encontram abertas." : "Registration for this tournament is no longer open."
      );
      return;
    }

    if (isFull) {
      Alert.alert(
        isPt ? "Torneio Completo" : "Tournament Full",
        isPt ? "Este torneio atingiu o número máximo de vagas." : "This tournament has reached its maximum number of teams."
      );
      return;
    }

    if (TURNSTILE_SITE_KEY) {
      setTurnstileModalVisible(true);
      return;
    }

    await submitSignup();
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={ScoreBoardTheme.onSurfaceVariant} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      {/* Main Global TopBar */}
      <TopBar />

      <ScrollView contentContainerStyle={styles.scroll}>
        {success ? (
          <View style={styles.successCard}>
            <Ionicons
              name={requiresConfirmation ? "mail-outline" : "checkmark-circle"}
              size={56}
              color="#4edea3"
            />
            <Text style={styles.successTitle}>
              {requiresConfirmation
                ? isPt ? "Verifique o seu Email!" : "Check Your Email!"
                : isPt ? "Inscrição Confirmada!" : "Registration Confirmed!"}
            </Text>
            <Text style={styles.successSubtitle}>
              {requiresConfirmation
                ? isPt
                  ? `Enviámos um link de confirmação para ${contactEmail.trim().toLowerCase()} para concluir a inscrição da equipa `
                  : `We sent a confirmation link to ${contactEmail.trim().toLowerCase()} to complete registration for `
                : isPt ? "A equipa " : "Team "}
              <Text style={{ color: "#f8fafc", fontWeight: "700" }}>{teamName}</Text>
              {requiresConfirmation
                ? isPt ? ` no ${tournament?.name}.` : ` in ${tournament?.name}.`
                : isPt ? ` foi inscrita com sucesso no ${tournament?.name}.` : ` has been successfully registered in ${tournament?.name}.`}
            </Text>
            <TouchableOpacity style={styles.backHomeBtn} onPress={() => router.replace(`/tournament/${tournamentId}` as any)}>
              <Text style={styles.backHomeBtnText}>{isPt ? "Ver Torneio" : "View Tournament"}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* Centered Tournament Header matching Web */}
            <View style={styles.banner}>
              <Text style={styles.bannerSport}>
                {(tournament?.sport_type || "").toUpperCase()} {isPt ? "INSCRIÇÃO" : "REGISTRATION"}
              </Text>
              <Text style={styles.bannerTitle}>{tournament?.name}</Text>
              <View style={styles.slotsRow}>
                <Ionicons name="people-outline" size={15} color={ScoreBoardTheme.textMuted} />
                <Text style={styles.slotsText}>
                  {isPt
                    ? `${participantCount} / ${maxTeams} equipas inscritas`
                    : `${participantCount} / ${maxTeams} teams registered`}
                </Text>
              </View>
            </View>

            {/* Form Card matching Web */}
            <View style={styles.formCard}>
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>
                  {isPt ? "Nome da Equipa ou Jogador" : "Team or Player Name"}
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder={isPt ? "ex: Lisbon Masters" : "e.g. Lisbon Masters"}
                  placeholderTextColor={ScoreBoardTheme.textMuted}
                  value={teamName}
                  onChangeText={setTeamName}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>
                  {isPt ? "Email de Contacto" : "Contact Email"}
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="manager@team.com"
                  placeholderTextColor={ScoreBoardTheme.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={contactEmail}
                  onChangeText={setContactEmail}
                />
              </View>

              {/* Dynamic Schema Fields */}
              {(tournament?.signup_schema || []).map((field: any) => {
                return (
                  <View key={field.id} style={styles.fieldGroup}>
                    <Text style={styles.label}>
                      {field.label} {field.required ? "*" : ""}
                    </Text>
                    {field.type === "checkbox" ? (
                      <TouchableOpacity
                        style={styles.checkboxRow}
                        onPress={() =>
                          setFormResponses((prev) => ({
                            ...prev,
                            [field.id]: !prev[field.id],
                          }))
                        }
                      >
                        <Ionicons
                          name={formResponses[field.id] ? "checkbox" : "square-outline"}
                          size={22}
                          color={formResponses[field.id] ? "#4edea3" : "#64748b"}
                        />
                        <Text style={styles.checkboxLabel}>
                          {isPt ? "Concordo / Confirmado" : "I agree / Confirmed"}
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <TextInput
                        style={styles.input}
                        placeholder={
                          field.placeholder ||
                          (isPt ? `Introduza ${field.label.toLowerCase()}` : `Enter ${field.label.toLowerCase()}`)
                        }
                        placeholderTextColor={ScoreBoardTheme.textMuted}
                        value={formResponses[field.id] || ""}
                        onChangeText={(val) =>
                          setFormResponses((prev) => ({ ...prev, [field.id]: val }))
                        }
                      />
                    )}
                  </View>
                );
              })}

              <TouchableOpacity
                style={styles.submitBtn}
                onPress={handleSubmit}
                disabled={submitting || isFull}
                activeOpacity={0.85}
              >
                {submitting ? (
                  <ActivityIndicator color={ScoreBoardTheme.surfaceContainerLowest} />
                ) : (
                  <View style={styles.submitBtnInner}>
                    <Ionicons name="person-add-outline" size={17} color={ScoreBoardTheme.surfaceContainerLowest} />
                    <Text style={styles.submitBtnText}>
                      {isFull
                        ? isPt ? "Vagas Esgotadas" : "Tournament Full"
                        : isPt ? "Inscrever no Torneio" : "Register for Tournament"}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          </>
        )}
      </ScrollView>

      {TURNSTILE_SITE_KEY ? (
        <TurnstileModal
          visible={turnstileModalVisible}
          siteKey={TURNSTILE_SITE_KEY}
          onCancel={() => setTurnstileModalVisible(false)}
          onToken={(token) => {
            setTurnstileModalVisible(false);
            submitSignup(token);
          }}
        />
      ) : null}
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
  },
  header: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: ScoreBoardTheme.borderSubtle,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: ScoreBoardTheme.onSurface,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 28,
    paddingBottom: 40,
  },
  banner: {
    alignItems: "center",
    marginBottom: 24,
  },
  bannerSport: {
    fontSize: 11,
    fontWeight: "600",
    color: ScoreBoardTheme.textMuted,
    letterSpacing: 1.5,
    marginBottom: 8,
  },
  bannerTitle: {
    fontSize: 24,
    fontWeight: "700",
    color: ScoreBoardTheme.onSurface,
    textAlign: "center",
    marginBottom: 12,
  },
  slotsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  slotsText: {
    fontSize: 12,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  formCard: {
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 16,
    padding: 20,
    gap: 16,
  },
  fieldGroup: {},
  label: {
    fontSize: 12,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurfaceVariant,
    marginBottom: 6,
  },
  input: {
    backgroundColor: ScoreBoardTheme.surfaceDim,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: ScoreBoardTheme.onSurface,
    fontSize: 14,
  },
  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 6,
  },
  checkboxLabel: {
    fontSize: 13,
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  submitBtn: {
    backgroundColor: ScoreBoardTheme.onSurface,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 4,
  },
  submitBtnInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  submitBtnText: {
    color: ScoreBoardTheme.surfaceContainerLowest,
    fontSize: 14,
    fontWeight: "600",
  },
  successCard: {
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.4)",
    borderRadius: 20,
    padding: 32,
    alignItems: "center",
    gap: 12,
  },
  successTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: ScoreBoardTheme.onSurface,
  },
  successSubtitle: {
    fontSize: 14,
    color: ScoreBoardTheme.onSurfaceVariant,
    textAlign: "center",
    lineHeight: 20,
  },
  backHomeBtn: {
    marginTop: 16,
    backgroundColor: ScoreBoardTheme.onSurface,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 10,
  },
  backHomeBtnText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "700",
  },
});
