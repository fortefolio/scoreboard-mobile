import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "@/lib/supabase/client";
import { generateQrBmpDataUri } from "@/lib/qr/qrBmp";
import { ScoreBoardTheme } from "@/constants/theme";

interface TwoFactorModalProps {
  visible: boolean;
  onClose: () => void;
  locale: string;
  onStatusChange?: (enabled: boolean) => void;
}

export function TwoFactorModal({
  visible,
  onClose,
  locale,
  onStatusChange,
}: TwoFactorModalProps) {
  const isPt = locale === "pt";
  const [loading, setLoading] = useState(true);
  const [verifiedFactorId, setVerifiedFactorId] = useState<string | null>(null);
  const [pendingFactorId, setPendingFactorId] = useState<string | null>(null);
  const [totpUri, setTotpUri] = useState<string | null>(null);
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const qrUri = useMemo(() => {
    if (!totpUri) return null;
    try {
      return generateQrBmpDataUri(totpUri, 6);
    } catch {
      return null;
    }
  }, [totpUri]);

  const loadFactors = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) return;
      const verified = data?.totp?.find((f) => f.status === "verified") ?? null;
      setVerifiedFactorId(verified?.id ?? null);
      onStatusChange?.(Boolean(verified));
    } finally {
      setLoading(false);
    }
  }, [onStatusChange]);

  useEffect(() => {
    if (visible) {
      setPendingFactorId(null);
      setTotpUri(null);
      setTotpSecret(null);
      setCode("");
      loadFactors();
    }
  }, [visible, loadFactors]);

  const handleStartEnroll = async () => {
    setSubmitting(true);
    try {
      const { data: existing } = await supabase.auth.mfa.listFactors();
      const unverified = existing?.totp?.filter((f) => f.status !== "verified") ?? [];
      for (const f of unverified) {
        await supabase.auth.mfa.unenroll({ factorId: f.id });
      }

      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "ScoreBoard Authenticator",
      });

      if (error || !data) {
        Alert.alert(
          isPt ? "Erro" : "Error",
          error?.message || (isPt ? "Não foi possível iniciar 2FA." : "Could not start 2FA setup.")
        );
        return;
      }

      setPendingFactorId(data.id);
      setTotpUri(data.totp.uri);
      setTotpSecret(data.totp.secret);
      setCode("");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelEnroll = async () => {
    const id = pendingFactorId;
    setPendingFactorId(null);
    setTotpUri(null);
    setTotpSecret(null);
    setCode("");
    if (id) {
      await supabase.auth.mfa.unenroll({ factorId: id });
    }
  };

  const handleVerifyEnroll = async () => {
    if (!pendingFactorId || code.trim().length < 6) return;
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId: pendingFactorId,
        code: code.trim(),
      });
      if (error) {
        Alert.alert(isPt ? "Código inválido" : "Invalid code", error.message);
        return;
      }
      Alert.alert(
        "2FA",
        isPt ? "Autenticação de dois fatores ativada." : "Two-factor authentication enabled."
      );
      setPendingFactorId(null);
      setTotpUri(null);
      setTotpSecret(null);
      setCode("");
      await loadFactors();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDisable = async () => {
    if (!verifiedFactorId) return;
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: verifiedFactorId });
      if (error) {
        Alert.alert(isPt ? "Erro" : "Error", error.message);
        return;
      }
      setVerifiedFactorId(null);
      onStatusChange?.(false);
      Alert.alert(
        "2FA",
        isPt ? "Autenticação de dois fatores desativada." : "Two-factor authentication disabled."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {isPt ? "Autenticação 2FA" : "Two-Factor Auth (2FA)"}
            </Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color="#94a3b8" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {loading ? (
              <ActivityIndicator color={ScoreBoardTheme.onSurface} style={{ marginVertical: 24 }} />
            ) : verifiedFactorId ? (
              <View style={styles.section}>
                <View style={styles.statusRow}>
                  <Ionicons name="shield-checkmark" size={22} color="#10b981" />
                  <Text style={styles.statusText}>
                    {isPt ? "2FA ativo nesta conta." : "2FA is active on your account."}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.dangerBtn}
                  onPress={handleDisable}
                  disabled={submitting}
                >
                  {submitting ? (
                    <ActivityIndicator color="#f87171" />
                  ) : (
                    <Text style={styles.dangerBtnText}>
                      {isPt ? "Desativar 2FA" : "Disable 2FA"}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            ) : pendingFactorId && totpUri ? (
              <View style={styles.section}>
                <Text style={styles.desc}>
                  {isPt
                    ? "Lê este QR code na tua app autenticadora e introduz o código de 6 dígitos."
                    : "Scan this QR code in your authenticator app and enter the 6-digit code."}
                </Text>

                {qrUri ? (
                  <View style={styles.qrFrame}>
                    <Image source={{ uri: qrUri }} style={styles.qrImage} resizeMode="contain" />
                  </View>
                ) : null}

                {totpSecret ? (
                  <View style={styles.secretBox}>
                    <Text style={styles.secretLabel}>
                      {isPt ? "Chave manual:" : "Setup key:"}
                    </Text>
                    <Text style={styles.secretValue} selectable>
                      {totpSecret}
                    </Text>
                  </View>
                ) : null}

                <TextInput
                  style={styles.codeInput}
                  value={code}
                  onChangeText={(val) => setCode(val.replace(/\D/g, ""))}
                  placeholder="123456"
                  placeholderTextColor="#64748b"
                  keyboardType="number-pad"
                  maxLength={6}
                />

                <TouchableOpacity
                  style={[styles.primaryBtn, (submitting || code.length < 6) && { opacity: 0.5 }]}
                  onPress={handleVerifyEnroll}
                  disabled={submitting || code.length < 6}
                >
                  {submitting ? (
                    <ActivityIndicator color={ScoreBoardTheme.surfaceContainerLowest} />
                  ) : (
                    <Text style={styles.primaryBtnText}>
                      {isPt ? "Verificar e Ativar" : "Verify & Enable"}
                    </Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity style={styles.cancelBtn} onPress={handleCancelEnroll}>
                  <Text style={styles.cancelBtnText}>{isPt ? "Cancelar" : "Cancel"}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.section}>
                <Text style={styles.desc}>
                  {isPt
                    ? "Protege a tua conta com um código de 6 dígitos de uma aplicação autenticadora."
                    : "Protect your account with a 6-digit code from an authenticator app."}
                </Text>
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={handleStartEnroll}
                  disabled={submitting}
                >
                  {submitting ? (
                    <ActivityIndicator color={ScoreBoardTheme.surfaceContainerLowest} />
                  ) : (
                    <Text style={styles.primaryBtnText}>
                      {isPt ? "Ativar 2FA" : "Enable 2FA"}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.75)",
    justifyContent: "center",
    padding: 20,
  },
  card: {
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    padding: 20,
    maxHeight: "88%",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  title: {
    color: ScoreBoardTheme.onSurface,
    fontSize: 18,
    fontWeight: "700",
  },
  closeBtn: {
    padding: 4,
  },
  section: {
    gap: 14,
  },
  desc: {
    color: ScoreBoardTheme.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  statusText: {
    color: ScoreBoardTheme.onSurface,
    fontSize: 14,
    fontWeight: "600",
  },
  qrFrame: {
    alignSelf: "center",
    backgroundColor: "#ffffff",
    padding: 10,
    borderRadius: 12,
  },
  qrImage: {
    width: 170,
    height: 170,
  },
  secretBox: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  secretLabel: {
    color: ScoreBoardTheme.textMuted,
    fontSize: 11,
    marginBottom: 4,
  },
  secretValue: {
    color: ScoreBoardTheme.onSurface,
    fontSize: 12,
    fontFamily: "Courier",
  },
  codeInput: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    color: ScoreBoardTheme.onSurface,
    fontSize: 18,
    textAlign: "center",
    letterSpacing: 6,
  },
  primaryBtn: {
    backgroundColor: ScoreBoardTheme.onSurface,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: "center",
  },
  primaryBtnText: {
    color: ScoreBoardTheme.surfaceContainerLowest,
    fontWeight: "700",
    fontSize: 14,
  },
  dangerBtn: {
    backgroundColor: "rgba(239,68,68,0.12)",
    borderColor: "rgba(239,68,68,0.35)",
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  dangerBtnText: {
    color: "#f87171",
    fontWeight: "700",
    fontSize: 14,
  },
  cancelBtn: {
    alignItems: "center",
    paddingVertical: 8,
  },
  cancelBtnText: {
    color: ScoreBoardTheme.textMuted,
    fontSize: 13,
    fontWeight: "600",
  },
});
