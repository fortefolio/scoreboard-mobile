import React, { useState } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/components/AuthProvider";
import { useLanguage } from "@/lib/i18n";
import { supabase } from "@/lib/supabase/client";
import { ScoreBoardTheme, Spacing } from "@/constants/theme";

export type ReportEntityType = "match" | "tournament" | "user";
export type ReportReason =
  | "spam"
  | "inappropriate_name"
  | "harassment"
  | "impersonation"
  | "other";

interface ReportModalProps {
  visible: boolean;
  onClose: () => void;
  entityType: ReportEntityType;
  entityId: string;
  entityLabel?: string;
}

const REASONS: { value: ReportReason; en: string; pt: string }[] = [
  { value: "inappropriate_name", en: "Inappropriate name or content", pt: "Nome ou conteúdo impróprio" },
  { value: "spam", en: "Spam or fake event", pt: "Spam ou evento falso" },
  { value: "harassment", en: "Harassment or abuse", pt: "Assédio ou abuso" },
  { value: "impersonation", en: "Impersonation", pt: "Usurpação de identidade" },
  { value: "other", en: "Other", pt: "Outro" },
];

export function ReportModal({
  visible,
  onClose,
  entityType,
  entityId,
  entityLabel,
}: ReportModalProps) {
  const { user } = useAuth();
  const { locale } = useLanguage();
  const isPt = locale === "pt";

  const [reason, setReason] = useState<ReportReason>("inappropriate_name");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleClose = () => {
    setSubmitted(false);
    setErrorMsg(null);
    setDetails("");
    setReason("inappropriate_name");
    onClose();
  };

  const handleSubmit = async () => {
    if (!user) {
      Alert.alert(
        isPt ? "Sessão Necessária" : "Sign In Required",
        isPt ? "Inicie sessão para enviar uma denúncia." : "Please sign in to submit a report."
      );
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      const { error } = await supabase.functions.invoke("report-content", {
        body: {
          entityType,
          entityId,
          reason,
          details: details.trim() || undefined,
        },
      });

      if (error) {
        let message = error.message;
        try {
          const body = await (error as any).context?.json?.();
          if (body?.error) message = body.error;
        } catch {
          // keep default message
        }
        setErrorMsg(message);
        return;
      }

      setDetails("");
      setSubmitted(true);
    } catch (err: any) {
      setErrorMsg(
        err?.message || (isPt ? "Não foi possível enviar a denúncia." : "Could not submit report.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={handleClose}>
        <View style={styles.card} onStartShouldSetResponder={() => true}>
          {submitted ? (
            <View style={styles.confirmation}>
              <View style={styles.confirmationIcon}>
                <Ionicons name="checkmark" size={20} color={ScoreBoardTheme.onSurface} />
              </View>
              <Text style={styles.title}>
                {isPt ? "Denúncia enviada" : "Report submitted"}
              </Text>
              <Text style={styles.confirmationBody}>
                {isPt
                  ? "Obrigado pelo aviso. Vamos rever este conteúdo em breve."
                  : "Thanks for letting us know. We'll review this content shortly."}
              </Text>
              <TouchableOpacity style={styles.doneBtn} onPress={handleClose}>
                <Text style={styles.submitBtnText}>{isPt ? "Feito" : "Done"}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <View style={styles.header}>
                <View style={styles.headerText}>
                  <Text style={styles.title}>{isPt ? "Denunciar conteúdo" : "Report content"}</Text>
                  {entityLabel ? (
                    <Text style={styles.entityLabel} numberOfLines={1}>
                      {entityLabel}
                    </Text>
                  ) : null}
                </View>
                <TouchableOpacity
                  style={styles.closeBtn}
                  onPress={handleClose}
                  accessibilityLabel="Close report modal"
                >
                  <Ionicons name="close" size={18} color={ScoreBoardTheme.textMuted} />
                </TouchableOpacity>
              </View>

              <Text style={styles.sectionLabel}>{isPt ? "Motivo" : "Reason"}</Text>
              <View style={styles.reasonList}>
                {REASONS.map((r) => {
                  const selected = reason === r.value;
                  return (
                    <TouchableOpacity
                      key={r.value}
                      style={[styles.reasonRow, selected && styles.reasonRowActive]}
                      onPress={() => setReason(r.value)}
                      activeOpacity={0.75}
                    >
                      <View style={[styles.radioOuter, selected && styles.radioOuterActive]}>
                        {selected ? <View style={styles.radioInner} /> : null}
                      </View>
                      <Text style={[styles.reasonText, selected && styles.reasonTextActive]}>
                        {isPt ? r.pt : r.en}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.detailsHeader}>
                <Text style={styles.sectionLabel}>{isPt ? "Detalhes" : "Details"}</Text>
                <Text style={styles.charCount}>{details.length}/500</Text>
              </View>
              <TextInput
                style={styles.input}
                value={details}
                onChangeText={setDetails}
                maxLength={500}
                multiline
                numberOfLines={3}
                placeholder={isPt ? "Adicionar contexto opcional" : "Add optional context"}
                placeholderTextColor={ScoreBoardTheme.textMuted}
              />

              {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

              <View style={styles.actions}>
                <TouchableOpacity style={styles.cancelBtn} onPress={handleClose} disabled={submitting}>
                  <Text style={styles.cancelBtnText}>{isPt ? "Cancelar" : "Cancel"}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.submitBtn, submitting && styles.submitBtnDisabled]}
                  onPress={handleSubmit}
                  disabled={submitting}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color={ScoreBoardTheme.surfaceContainerLowest} />
                  ) : (
                    <Text style={styles.submitBtnText}>
                      {isPt ? "Enviar" : "Submit report"}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.78)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.four,
  },
  card: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 16,
    padding: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 20,
  },
  headerText: {
    flex: 1,
  },
  closeBtn: {
    padding: 4,
    margin: -4,
    borderRadius: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurface,
  },
  entityLabel: {
    fontSize: 12,
    color: ScoreBoardTheme.textMuted,
    marginTop: 4,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurfaceVariant,
    marginBottom: 8,
  },
  reasonList: {
    gap: 8,
    marginBottom: 20,
  },
  reasonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 40,
    borderRadius: 10,
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  reasonRowActive: {
    borderColor: ScoreBoardTheme.borderSubtle,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
  },
  radioOuter: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.textMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  radioOuterActive: {
    borderColor: ScoreBoardTheme.onSurface,
  },
  radioInner: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: ScoreBoardTheme.onSurface,
  },
  reasonText: {
    fontSize: 13,
    color: ScoreBoardTheme.onSurfaceVariant,
    flex: 1,
  },
  reasonTextActive: {
    color: ScoreBoardTheme.onSurface,
    fontWeight: "500",
  },
  detailsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  charCount: {
    fontSize: 11,
    color: ScoreBoardTheme.textMuted,
    fontVariant: ["tabular-nums"],
    marginBottom: 8,
  },
  input: {
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 10,
    padding: 12,
    color: ScoreBoardTheme.onSurface,
    fontSize: 13,
    minHeight: 76,
    textAlignVertical: "top",
    marginBottom: 20,
  },
  actions: {
    flexDirection: "row",
    gap: 12,
  },
  cancelBtn: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: "500",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  submitBtn: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    backgroundColor: ScoreBoardTheme.onSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  submitBtnDisabled: {
    opacity: 0.5,
  },
  submitBtnText: {
    fontSize: 13,
    fontWeight: "500",
    color: ScoreBoardTheme.surfaceContainerLowest,
  },
  errorText: {
    fontSize: 12,
    color: "#f87171",
    marginTop: -12,
    marginBottom: 16,
  },
  confirmation: {
    alignItems: "flex-start",
    gap: 12,
  },
  confirmationIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  confirmationBody: {
    fontSize: 13,
    lineHeight: 20,
    color: ScoreBoardTheme.onSurfaceVariant,
    marginBottom: 8,
  },
  doneBtn: {
    width: "100%",
    height: 40,
    borderRadius: 10,
    backgroundColor: ScoreBoardTheme.onSurface,
    alignItems: "center",
    justifyContent: "center",
  },
});
