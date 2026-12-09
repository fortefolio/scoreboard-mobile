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

  const handleSubmit = async () => {
    if (!user) {
      Alert.alert(
        isPt ? "Sessão Necessária" : "Sign In Required",
        isPt ? "Inicie sessão para enviar uma denúncia." : "Please sign in to submit a report."
      );
      return;
    }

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
        Alert.alert(isPt ? "Aviso" : "Notice", message);
        return;
      }

      setDetails("");
      onClose();
      Alert.alert(
        isPt ? "Denúncia Enviada" : "Report Submitted",
        isPt ? "Obrigado pela sua colaboração." : "Thank you for helping keep ScoreBoard safe."
      );
    } catch (err: any) {
      Alert.alert(
        isPt ? "Erro" : "Error",
        err?.message || (isPt ? "Não foi possível enviar a denúncia." : "Could not submit report.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <View style={styles.card} onStartShouldSetResponder={() => true}>
          <View style={styles.header}>
            <Text style={styles.title}>{isPt ? "Denunciar Conteúdo" : "Report Content"}</Text>
            <TouchableOpacity onPress={onClose} accessibilityLabel="Close report modal">
              <Ionicons name="close" size={20} color={ScoreBoardTheme.textMuted} />
            </TouchableOpacity>
          </View>

          {entityLabel ? (
            <Text style={styles.entityLabel} numberOfLines={1}>
              {entityLabel}
            </Text>
          ) : null}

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
                  <Ionicons
                    name={selected ? "radio-button-on" : "radio-button-off"}
                    size={17}
                    color={selected ? ScoreBoardTheme.onSurface : ScoreBoardTheme.textMuted}
                  />
                  <Text style={[styles.reasonText, selected && styles.reasonTextActive]}>
                    {isPt ? r.pt : r.en}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TextInput
            style={styles.input}
            value={details}
            onChangeText={setDetails}
            maxLength={500}
            multiline
            numberOfLines={3}
            placeholder={isPt ? "Detalhes (opcional)..." : "Details (optional)..."}
            placeholderTextColor={ScoreBoardTheme.textMuted}
          />

          <View style={styles.actions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose} disabled={submitting}>
              <Text style={styles.cancelBtnText}>{isPt ? "Cancelar" : "Cancel"}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.submitBtn, submitting && { opacity: 0.6 }]}
              onPress={handleSubmit}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.submitBtnText}>
                  {isPt ? "Enviar" : "Submit Report"}
                </Text>
              )}
            </TouchableOpacity>
          </View>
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
    borderRadius: 18,
    padding: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
    color: ScoreBoardTheme.onSurface,
  },
  entityLabel: {
    fontSize: 12,
    color: ScoreBoardTheme.textMuted,
    marginTop: 4,
  },
  reasonList: {
    gap: 8,
    marginTop: 14,
    marginBottom: 12,
  },
  reasonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  reasonRowActive: {
    borderColor: ScoreBoardTheme.onSurface,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
  },
  reasonText: {
    fontSize: 13,
    color: ScoreBoardTheme.onSurfaceVariant,
    flex: 1,
  },
  reasonTextActive: {
    color: ScoreBoardTheme.onSurface,
    fontWeight: "600",
  },
  input: {
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 10,
    padding: 12,
    color: ScoreBoardTheme.onSurface,
    fontSize: 13,
    minHeight: 74,
    textAlignVertical: "top",
    marginBottom: 14,
  },
  actions: {
    flexDirection: "row",
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    alignItems: "center",
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  submitBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: "#e11d48",
    alignItems: "center",
  },
  submitBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#ffffff",
  },
});
