import React, { useState } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TouchableWithoutFeedback,
  Keyboard,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLanguage } from "@/lib/i18n";
import { getDefaultMaxSubstitutions } from "@/lib/rosters/roster";
import { getDefaultTournamentRules, isGoalBasedSport } from "@/lib/sports";
import { Colors, ScoreBoardTheme, Spacing } from "@/constants/theme";

interface RuleModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (
    rules: Record<string, any>,
    court: string | null,
    location?: { city: string | null; country: string | null }
  ) => Promise<void>;
  sportType: string;
  initialRules?: Record<string, any>;
  initialCourt?: string | null;
  initialCity?: string | null;
  initialCountry?: string | null;
  canEditLocation?: boolean;
}

export function RuleModal({
  visible,
  onClose,
  onSave,
  sportType,
  initialRules = {},
  initialCourt,
  initialCity,
  initialCountry,
  canEditLocation = true,
}: RuleModalProps) {
  const { t } = useLanguage();

  const isBasketball = sportType === "Basketball";
  const isFootball = isGoalBasedSport(sportType);
  const isUltimate = sportType === "Ultimate Frisbee";
  const isStrictFootball = sportType === "Football";
  const isVolleyball = sportType === "Volleyball";
  const isTennis = sportType === "Tennis";
  const isPadel = sportType === "Padel";
  const isRacketSport = isTennis || isPadel;

  const sportDefaults = getDefaultTournamentRules(sportType);

  const [court, setCourt] = useState<string>(initialCourt || "");
  const [city, setCity] = useState<string>(initialCity || "");
  const [country, setCountry] = useState<string>(initialCountry || "");
  const [sets, setSets] = useState<number>(
    initialRules?.max_sets || sportDefaults.max_sets || 3
  );
  const [points, setPoints] = useState<number>(
    initialRules?.points_per_set || sportDefaults.points_per_set || (isRacketSport ? 6 : 21)
  );
  const [noAd, setNoAd] = useState<boolean>(initialRules?.no_ad ?? true);

  // Basketball
  const [quarterMinutes, setQuarterMinutes] = useState<number>(
    initialRules?.quarter_minutes || 10
  );
  const [shotClockSeconds, setShotClockSeconds] = useState<number>(
    initialRules?.shot_clock_seconds || 24
  );
  const [overtimeMinutes, setOvertimeMinutes] = useState<number>(
    initialRules?.overtime_minutes || 5
  );
  const [foulsBonus, setFoulsBonus] = useState<number>(
    initialRules?.fouls_bonus || 5
  );

  // Football
  const [halfMinutes, setHalfMinutes] = useState<number>(
    initialRules?.half_minutes || sportDefaults.half_minutes || (sportType === "Futsal" ? 20 : 45)
  );
  const [tieBreaker, setTieBreaker] = useState<
    "none" | "extra_time" | "penalties" | "extra_time_and_penalties"
  >(initialRules?.tie_breaker || "none");
  const [extraTimeMinutes, setExtraTimeMinutes] = useState<number>(
    initialRules?.extra_time_minutes || 15
  );
  const [maxSubstitutions, setMaxSubstitutions] = useState<number | null>(
    initialRules && "max_substitutions" in initialRules
      ? (initialRules.max_substitutions ?? null)
      : getDefaultMaxSubstitutions(sportType)
  );

  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      const trimmedCourt = court.trim() === "" ? null : court.trim();
      let payload: Record<string, any> = { ...initialRules };

      if (isBasketball) {
        payload = {
          ...payload,
          quarter_minutes: quarterMinutes,
          shot_clock_seconds: shotClockSeconds,
          overtime_minutes: overtimeMinutes,
          fouls_bonus: foulsBonus,
          quarters_count: 4,
          max_substitutions: null,
        };
      } else if (isFootball) {
        payload = {
          ...payload,
          half_minutes: halfMinutes,
          tie_breaker: tieBreaker,
          extra_time_minutes: extraTimeMinutes,
          max_substitutions: isStrictFootball ? maxSubstitutions : null,
          ...(isUltimate ? { points_per_set: points } : {}),
        };
      } else if (isPadel) {
        payload = {
          ...payload,
          max_sets: sets,
          points_per_set: 6,
          no_ad: noAd,
        };
      } else {
        payload = {
          ...payload,
          max_sets: sets,
          points_per_set: points,
          ...(isVolleyball ? { max_substitutions: maxSubstitutions } : {}),
        };
      }

      const location = canEditLocation
        ? {
            city: city.trim() === "" ? null : city.trim(),
            country: country.trim() === "" ? null : country.trim(),
          }
        : undefined;
      await onSave(payload, trimmedCourt, location);
      onClose();
    } catch (e) {
      console.warn("Failed to save rules:", e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <View style={styles.overlay}>
          <View style={styles.modalCard}>
            <View style={styles.header}>
              <View>
                <Text style={styles.title}>{t("match.editRules") || "Regras do Jogo"}</Text>
                <Text style={styles.subtitle}>
                  {sportType} • {court || "Recinto"}
                </Text>
              </View>
              <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                <Ionicons name="close" size={24} color="#94a3b8" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
              {/* Venue / Court */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>
                  {isFootball
                    ? t("match.venueStadium") || "Estádio / Recinto"
                    : t("match.venueCourt") || "Recinto / Campo"}
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="Ex: Campo Central, Court 1"
                  placeholderTextColor="#64748b"
                  value={court}
                  onChangeText={setCourt}
                />
              </View>

              {canEditLocation && (
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={[styles.fieldGroup, { flex: 1 }]}>
                    <Text style={styles.label}>
                      {t("ruleModal.cityOptional")}
                    </Text>
                    <TextInput
                      style={styles.input}
                      placeholder={t("ruleModal.cityPlaceholder")}
                      placeholderTextColor="#64748b"
                      value={city}
                      onChangeText={setCity}
                      maxLength={80}
                    />
                  </View>
                  <View style={[styles.fieldGroup, { flex: 1 }]}>
                    <Text style={styles.label}>
                      {t("ruleModal.countryOptional")}
                    </Text>
                    <TextInput
                      style={styles.input}
                      placeholder={t("ruleModal.countryPlaceholder")}
                      placeholderTextColor="#64748b"
                      value={country}
                      onChangeText={setCountry}
                      maxLength={80}
                    />
                  </View>
                </View>
              )}

              {/* Basketball Options */}
              {isBasketball && (
                <>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>{t("match.quarterDurationMinutes") || "Duração do Quarto (minutos)"}</Text>
                    <View style={styles.pillRow}>
                      {[8, 10, 12].map((mins) => (
                        <TouchableOpacity
                          key={mins}
                          style={[styles.pill, quarterMinutes === mins && styles.pillActive]}
                          onPress={() => setQuarterMinutes(mins)}
                        >
                          <Text
                            style={[
                              styles.pillText,
                              quarterMinutes === mins && styles.pillTextActive,
                            ]}
                          >
                            {mins} min
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>{t("match.shotClock") || "Shot Clock (segundos)"}</Text>
                    <View style={styles.pillRow}>
                      {[14, 24].map((secs) => (
                        <TouchableOpacity
                          key={secs}
                          style={[styles.pill, shotClockSeconds === secs && styles.pillActive]}
                          onPress={() => setShotClockSeconds(secs)}
                        >
                          <Text
                            style={[
                              styles.pillText,
                              shotClockSeconds === secs && styles.pillTextActive,
                            ]}
                          >
                            {secs} seg
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  <View style={{ flexDirection: "row", gap: 10 }}>
                    <View style={[styles.fieldGroup, { flex: 1 }]}>
                      <Text style={styles.label}>{t("match.overtime")} (min)</Text>
                      <TextInput
                        testID="rule-overtime-input"
                        style={styles.input}
                        keyboardType="number-pad"
                        value={String(overtimeMinutes)}
                        onChangeText={(val) => {
                          const digits = val.replace(/[^0-9]/g, "");
                          if (!digits) {
                            setOvertimeMinutes(5);
                            return;
                          }
                          setOvertimeMinutes(Math.max(1, Math.min(30, parseInt(digits, 10))));
                        }}
                        maxLength={2}
                      />
                    </View>
                    <View style={[styles.fieldGroup, { flex: 1 }]}>
                      <Text style={styles.label}>{t("match.teamFoulsBonus")}</Text>
                      <TextInput
                        testID="rule-fouls-bonus-input"
                        style={styles.input}
                        keyboardType="number-pad"
                        value={String(foulsBonus)}
                        onChangeText={(val) => {
                          const digits = val.replace(/[^0-9]/g, "");
                          if (!digits) {
                            setFoulsBonus(5);
                            return;
                          }
                          setFoulsBonus(Math.max(1, Math.min(20, parseInt(digits, 10))));
                        }}
                        maxLength={2}
                      />
                    </View>
                  </View>
                </>
              )}

              {/* Football / Futsal / Ultimate Options */}
              {isFootball && (
                <>
                  {isUltimate && (
                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>
                        {t("ruleModal.pointTargetHalftime")}
                      </Text>
                      <TextInput
                        style={[styles.input, { marginBottom: 8 }]}
                        keyboardType="number-pad"
                        value={String(points)}
                        onChangeText={(val) =>
                          setPoints(Math.max(1, Math.min(99, parseInt(val, 10) || 15)))
                        }
                        maxLength={2}
                      />
                      <View style={styles.pillRow}>
                        {[11, 13, 15, 22].map((target) => (
                          <TouchableOpacity
                            key={target}
                            style={[styles.pill, points === target && styles.pillActive]}
                            onPress={() => setPoints(target)}
                          >
                            <Text
                              style={[
                                styles.pillText,
                                points === target && styles.pillTextActive,
                              ]}
                            >
                              {target}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  )}

                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>{t("match.halfDurationMinutes") || "Duração de cada Parte (minutos)"}</Text>
                    <TextInput
                      testID="rule-half-minutes-input"
                      style={[styles.input, { marginBottom: 8 }]}
                      keyboardType="number-pad"
                      placeholder="1–120"
                      placeholderTextColor="#64748b"
                      value={String(halfMinutes)}
                      onChangeText={(val) => {
                        const digits = val.replace(/[^0-9]/g, "");
                        if (!digits) {
                          setHalfMinutes(1);
                          return;
                        }
                        setHalfMinutes(Math.max(1, Math.min(120, parseInt(digits, 10))));
                      }}
                      maxLength={3}
                    />
                    <View style={styles.pillRow}>
                      {[20, 25, 45].map((mins) => (
                        <TouchableOpacity
                          key={mins}
                          style={[styles.pill, halfMinutes === mins && styles.pillActive]}
                          onPress={() => setHalfMinutes(mins)}
                        >
                          <Text
                            style={[styles.pillText, halfMinutes === mins && styles.pillTextActive]}
                          >
                            {mins} min
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>{t("ruleModal.afterRegularTime")}</Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      {(
                        [
                          { value: "none", label: t("ruleModal.endMatch") },
                          { value: "extra_time", label: t("ruleModal.extraTime") },
                          { value: "penalties", label: t("ruleModal.penalties") },
                          {
                            value: "extra_time_and_penalties",
                            label: t("ruleModal.extraTimeAndPen"),
                          },
                        ] as const
                      ).map((opt) => (
                        <TouchableOpacity
                          key={opt.value}
                          style={[
                            styles.pill,
                            { minWidth: "47%" },
                            tieBreaker === opt.value && styles.pillActive,
                          ]}
                          onPress={() => setTieBreaker(opt.value)}
                        >
                          <Text
                            style={[
                              styles.pillText,
                              tieBreaker === opt.value && styles.pillTextActive,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  {(tieBreaker === "extra_time" || tieBreaker === "extra_time_and_penalties") && (
                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>{t("ruleModal.extraTimeHalfMinutes")}</Text>
                      <TextInput
                        testID="rule-extra-time-input"
                        style={styles.input}
                        keyboardType="number-pad"
                        value={String(extraTimeMinutes)}
                        onChangeText={(val) => {
                          const digits = val.replace(/[^0-9]/g, "");
                          if (!digits) {
                            setExtraTimeMinutes(15);
                            return;
                          }
                          setExtraTimeMinutes(Math.max(1, Math.min(60, parseInt(digits, 10))));
                        }}
                        maxLength={2}
                      />
                    </View>
                  )}
                </>
              )}

              {isStrictFootball && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>
                    {t("ruleModal.subsPerTeam")}
                  </Text>
                  <TextInput
                    testID="rule-max-subs-input"
                    style={[styles.input, { marginBottom: 8 }]}
                    keyboardType="number-pad"
                    placeholder={t("ruleModal.unlimited")}
                    placeholderTextColor="#64748b"
                    value={maxSubstitutions === null ? "" : String(maxSubstitutions)}
                    onChangeText={(val) => {
                      const digits = val.replace(/[^0-9]/g, "");
                      if (!digits) {
                        setMaxSubstitutions(null);
                        return;
                      }
                      const parsed = parseInt(digits, 10);
                      setMaxSubstitutions(parsed <= 0 ? null : Math.min(30, parsed));
                    }}
                    maxLength={2}
                  />
                  <View style={styles.pillRow}>
                    {(
                      [
                        { value: null, label: t("ruleModal.unlimited") },
                        { value: 3, label: "3" },
                        { value: 5, label: "5" },
                        { value: 6, label: "6" },
                      ] as const
                    ).map((opt) => (
                      <TouchableOpacity
                        key={String(opt.value)}
                        style={[styles.pill, maxSubstitutions === opt.value && styles.pillActive]}
                        onPress={() => setMaxSubstitutions(opt.value)}
                      >
                        <Text
                          style={[styles.pillText, maxSubstitutions === opt.value && styles.pillTextActive]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}

              {/* Racket & Sets Options */}
              {!isBasketball && !isFootball && (
                <>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>{t("match.maximumSets") || "Máximo de Sets (À melhor de)"}</Text>
                    <View style={styles.pillRow}>
                      {[1, 3, 5].map((s) => (
                        <TouchableOpacity
                          key={s}
                          style={[styles.pill, sets === s && styles.pillActive]}
                          onPress={() => setSets(s)}
                        >
                          <Text style={[styles.pillText, sets === s && styles.pillTextActive]}>
                            {s} {s === 1 ? "Set" : "Sets"}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  {isPadel && (
                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>{t("match.advantageRule") || "Vantagem / Ponto de Ouro (Golden Point)"}</Text>
                      <View style={styles.pillRow}>
                        <TouchableOpacity
                          style={[styles.pill, noAd && styles.pillActive]}
                          onPress={() => setNoAd(true)}
                        >
                          <Text style={[styles.pillText, noAd && styles.pillTextActive]}>
                            Golden Point (No-Ad)
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.pill, !noAd && styles.pillActive]}
                          onPress={() => setNoAd(false)}
                        >
                          <Text style={[styles.pillText, !noAd && styles.pillTextActive]}>
                            Vantagens (Ad)
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                  {isVolleyball && (
                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>
                        {t("ruleModal.subsPerTeamPerSet")}
                      </Text>
                      <View style={styles.pillRow}>
                        {(
                          [
                            { value: null, label: t("ruleModal.unlimited") },
                            { value: 6, label: "6" },
                            { value: 12, label: "12" },
                          ] as const
                        ).map((opt) => (
                          <TouchableOpacity
                            key={String(opt.value)}
                            style={[styles.pill, maxSubstitutions === opt.value && styles.pillActive]}
                            onPress={() => setMaxSubstitutions(opt.value)}
                          >
                            <Text
                              style={[styles.pillText, maxSubstitutions === opt.value && styles.pillTextActive]}
                            >
                              {opt.label}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  )}
                </>
              )}
            </ScrollView>

            {/* Footer Buttons */}
            <View style={styles.footer}>
              <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                <Text style={styles.cancelText}>{t("common.cancel") || "Cancelar"}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleSave}
                disabled={saving}
                activeOpacity={0.8}
              >
                <Text style={styles.saveText}>
                  {saving ? t("common.loading") || "A guardar..." : t("match.saveRules") || "Guardar"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.75)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.four,
  },
  modalCard: {
    width: "100%",
    maxWidth: 420,
    maxHeight: "85%",
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    padding: Spacing.four,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.three,
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
    color: "#f8fafc",
  },
  subtitle: {
    fontSize: 12,
    color: "#94a3b8",
    marginTop: 2,
  },
  closeBtn: {
    padding: 4,
  },
  body: {
    marginVertical: Spacing.two,
  },
  fieldGroup: {
    marginBottom: Spacing.three,
  },
  label: {
    fontSize: 11,
    fontWeight: "700",
    color: "#94a3b8",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  input: {
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: ScoreBoardTheme.onSurface,
    fontSize: 14,
  },
  pillRow: {
    flexDirection: "row",
    gap: 8,
  },
  pill: {
    flex: 1,
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
  },
  pillActive: {
    backgroundColor: ScoreBoardTheme.onSurface,
    borderColor: ScoreBoardTheme.onSurface,
  },
  pillText: {
    fontSize: 12,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  pillTextActive: {
    color: ScoreBoardTheme.surfaceContainerLowest,
    fontWeight: "700",
  },
  footer: {
    flexDirection: "row",
    gap: 12,
    marginTop: Spacing.three,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    backgroundColor: ScoreBoardTheme.surfaceContainerHighest,
    borderRadius: 10,
    alignItems: "center",
  },
  cancelText: {
    color: ScoreBoardTheme.onSurfaceVariant,
    fontSize: 14,
    fontWeight: "600",
  },
  saveBtn: {
    flex: 1,
    paddingVertical: 12,
    backgroundColor: ScoreBoardTheme.onSurface,
    borderRadius: 10,
    alignItems: "center",
  },
  saveText: {
    color: ScoreBoardTheme.surfaceContainerLowest,
    fontSize: 14,
    fontWeight: "700",
  },
});
