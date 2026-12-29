import React, { useState } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  Keyboard,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as AppleAuthentication from "expo-apple-authentication";
import { useAuth } from "./AuthProvider";
import { supabase } from "@/lib/supabase/client";
import { useLanguage } from "@/lib/i18n";
import { validatePassword } from "@/lib/auth/passwordValidation";
import { mapErrorToUserMessage } from "@/lib/errors/mapError";
import { Colors, ScoreBoardTheme, Spacing } from "@/constants/theme";

interface AuthModalProps {
  visible: boolean;
  onClose: () => void;
  initialMode?: "login" | "signup" | "forgot";
}

export function AuthModal({ visible, onClose, initialMode = "login" }: AuthModalProps) {
  const { t, locale } = useLanguage();
  const { signIn, signUp, signInWithGoogle, signInWithApple, resetPasswordForEmail } = useAuth();
  const [mode, setMode] = useState<"login" | "signup" | "forgot">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [signupSuccess, setSignupSuccess] = useState(false);
  const [resetEmailSent, setResetEmailSent] = useState(false);
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");

  // Reset success state when modal visibility or initialMode changes
  React.useEffect(() => {
    if (visible) {
      setMode(initialMode);
      setErrorMsg(null);
      setSignupSuccess(false);
      setResetEmailSent(false);
      setMfaFactorId(null);
      setMfaCode("");
    }
  }, [visible, initialMode]);

  const checkMfaStepUp = async (): Promise<boolean> => {
    const aalRes = await supabase.auth.mfa?.getAuthenticatorAssuranceLevel?.();
    if (
      aalRes?.data?.nextLevel === "aal2" &&
      aalRes.data.currentLevel !== "aal2"
    ) {
      const { data: factorsData } = await supabase.auth.mfa.listFactors();
      const totpFactor = factorsData?.totp?.find((f) => f.status === "verified");
      if (totpFactor) {
        setMfaFactorId(totpFactor.id);
        setMfaCode("");
        return true;
      }
    }
    return false;
  };

  const handleOAuth = async (provider: "google" | "apple") => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const result = provider === "google" ? await signInWithGoogle() : await signInWithApple();
      if (result.error) {
        setErrorMsg(mapErrorToUserMessage(result.error, locale));
      } else if (!result.cancelled) {
        if (await checkMfaStepUp()) {
          return;
        }
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(mapErrorToUserMessage(err, locale, t("auth.errorOccurred")));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    setErrorMsg(null);

    if (mode === "forgot") {
      if (!email.trim()) {
        setErrorMsg(t("auth.fillAllFields"));
        return;
      }
      setLoading(true);
      try {
        const { error } = await resetPasswordForEmail(email.trim());
        if (error) {
          setErrorMsg(mapErrorToUserMessage(error, locale));
        } else {
          setResetEmailSent(true);
        }
      } catch (e: any) {
        setErrorMsg(mapErrorToUserMessage(e, locale, t("common.error")));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mfaFactorId) {
      if (mfaCode.trim().length < 6) {
        setErrorMsg(locale === "pt" ? "Introduz o código de 6 dígitos." : "Enter the 6-digit code.");
        return;
      }
      setLoading(true);
      try {
        const { error } = await supabase.auth.mfa.challengeAndVerify({
          factorId: mfaFactorId,
          code: mfaCode.trim(),
        });
        if (error) {
          setErrorMsg(mapErrorToUserMessage(error, locale));
        } else {
          onClose();
        }
      } catch (e: any) {
        setErrorMsg(mapErrorToUserMessage(e, locale, t("common.error")));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!email.trim() || !password.trim()) {
      setErrorMsg(t("auth.fillAllFields"));
      return;
    }

    if (mode === "signup") {
      const validation = validatePassword(password);
      if (!validation.isValid) {
        setErrorMsg(t("auth.passwordRequirements"));
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === "login") {
        const { error } = await signIn(email.trim(), password);
        if (error) {
          setErrorMsg(mapErrorToUserMessage(error, locale));
        } else {
          if (await checkMfaStepUp()) {
            return;
          }
          onClose();
        }
      } else {
        const { error } = await signUp(email.trim(), password, displayName.trim());
        if (error) {
          setErrorMsg(mapErrorToUserMessage(error, locale));
        } else {
          setSignupSuccess(true);
        }
      }
    } catch (e: any) {
      setErrorMsg(mapErrorToUserMessage(e, locale, t("common.error")));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <View style={styles.overlay}>
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            style={styles.modalContent}
          >
            {/* Header */}
            <View style={styles.header}>
              <Text style={styles.digitalTitle}>SCORE:BOARD</Text>
              <TouchableOpacity testID="auth-close-btn" onPress={onClose} style={styles.closeBtn}>
                <Ionicons name="close" size={24} color="#94a3b8" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.scrollContent}
            >

            {signupSuccess ? (
              <View style={styles.successContainer}>
                <View style={styles.successIconCircle}>
                  <Ionicons name="mail-unread-outline" size={44} color="#22c55e" />
                </View>
                <Text style={styles.successTitle}>{t("auth.checkEmailTitle")}</Text>
                <Text style={styles.successMessage}>
                  {t("auth.checkEmailMessage").replace("{email}", email.trim())}
                </Text>
                <TouchableOpacity
                  style={styles.submitBtn}
                  onPress={() => {
                    setSignupSuccess(false);
                    onClose();
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.submitBtnText}>{t("auth.gotIt")}</Text>
                </TouchableOpacity>
              </View>
            ) : resetEmailSent ? (
              <View style={styles.successContainer}>
                <View style={styles.successIconCircle}>
                  <Ionicons name="mail-unread-outline" size={44} color="#22c55e" />
                </View>
                <Text style={styles.successTitle}>{t("auth.resetEmailSentTitle")}</Text>
                <Text style={styles.successMessage}>
                  {t("auth.resetEmailSentMessage")}
                </Text>
                <TouchableOpacity
                  style={styles.submitBtn}
                  onPress={() => {
                    setResetEmailSent(false);
                    setMode("login");
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.submitBtnText}>{t("auth.backToSignIn")}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <Text style={styles.title}>
                  {mfaFactorId
                    ? locale === "pt"
                      ? "Verificação 2FA"
                      : "2FA Verification"
                    : mode === "login"
                    ? t("auth.welcomeBack")
                    : mode === "forgot"
                    ? t("auth.forgotPasswordTitle")
                    : t("auth.createAccount")}
                </Text>

                {/* Error Message */}
                {errorMsg ? (
                  <View style={styles.errorBox}>
                    <Ionicons name="alert-circle" size={18} color="#ef4444" />
                    <Text style={styles.errorText}>{errorMsg}</Text>
                  </View>
                ) : null}

                {mfaFactorId ? (
                  <View style={{ gap: 14 }}>
                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>
                        {locale === "pt"
                          ? "CÓDIGO DE AUTENTICAÇÃO (6 DÍGITOS)"
                          : "AUTHENTICATOR CODE (6 DIGITS)"}
                      </Text>
                      <TextInput
                        style={[styles.input, { letterSpacing: 6, fontSize: 18, textAlign: "center" }]}
                        value={mfaCode}
                        onChangeText={(val) => setMfaCode(val.replace(/\D/g, ""))}
                        placeholder="123456"
                        placeholderTextColor="#64748b"
                        keyboardType="number-pad"
                        maxLength={6}
                        autoFocus
                      />
                    </View>
                    <TouchableOpacity
                      style={[styles.submitBtn, loading && { opacity: 0.7 }]}
                      onPress={handleSubmit}
                      disabled={loading || mfaCode.length < 6}
                    >
                      {loading ? (
                        <ActivityIndicator color={ScoreBoardTheme.surfaceContainerLowest} />
                      ) : (
                        <Text style={styles.submitBtnText}>
                          {locale === "pt" ? "Verificar Código" : "Verify Code"}
                        </Text>
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.switchModeBtn}
                      onPress={() => {
                        setMfaFactorId(null);
                        setMfaCode("");
                        setErrorMsg(null);
                      }}
                    >
                      <Text style={styles.switchModeAccent}>{t("auth.backToSignIn")}</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <>
                {/* Social OAuth */}
                {mode !== "forgot" && (
                  <View style={styles.oauthContainer}>
                    <TouchableOpacity
                      testID="auth-google-btn"
                      style={styles.googleBtn}
                      onPress={() => handleOAuth("google")}
                      disabled={loading}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="logo-google" size={18} color={ScoreBoardTheme.onSurface} />
                      <Text style={styles.googleBtnText}>
                        {locale === "pt" ? "Continuar com Google" : "Continue with Google"}
                      </Text>
                    </TouchableOpacity>

                    {Platform.OS === "ios" && (
                      <AppleAuthentication.AppleAuthenticationButton
                        buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                        buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                        cornerRadius={12}
                        style={styles.appleBtn}
                        onPress={() => handleOAuth("apple")}
                      />
                    )}

                    <View style={styles.dividerRow}>
                      <View style={styles.dividerLine} />
                      <Text style={styles.dividerText}>{locale === "pt" ? "ou" : "or"}</Text>
                      <View style={styles.dividerLine} />
                    </View>
                  </View>
                )}

                {/* Form Fields */}
                {mode === "signup" && (
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>{t("auth.name")}</Text>
                    <TextInput
                      style={styles.input}
                      placeholder={t("auth.namePlaceholder")}
                      placeholderTextColor="#64748b"
                      value={displayName}
                      onChangeText={setDisplayName}
                      autoCapitalize="words"
                    />
                  </View>
                )}

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>{t("auth.email")}</Text>
                  <TextInput
                    testID="auth-email-input"
                    style={styles.input}
                    placeholder={t("auth.emailPlaceholder")}
                    placeholderTextColor="#64748b"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </View>

                {mode !== "forgot" && (
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>{t("auth.password")}</Text>
                    <TextInput
                      testID="auth-password-input"
                      style={styles.input}
                      placeholder={t("auth.passwordPlaceholder")}
                      placeholderTextColor="#64748b"
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry
                      returnKeyType="done"
                      onSubmitEditing={handleSubmit}
                    />
                    {mode === "login" && (
                      <TouchableOpacity
                        testID="auth-forgot-password-btn"
                        onPress={() => {
                          setErrorMsg(null);
                          setMode("forgot");
                        }}
                        style={{ alignSelf: "flex-end", marginTop: 6 }}
                      >
                        <Text style={{ color: ScoreBoardTheme.onSurfaceVariant, fontSize: 12, fontWeight: "600" }}>
                          {t("auth.forgotPassword")}
                        </Text>
                      </TouchableOpacity>
                    )}
                    {mode === "signup" && (
                      <Text style={styles.helpText}>
                        {t("auth.passwordRequirements")}
                      </Text>
                    )}
                  </View>
                )}

                {/* Submit Button */}
                <TouchableOpacity
                  testID="auth-submit-btn"
                  style={styles.submitBtn}
                  onPress={handleSubmit}
                  disabled={loading}
                  activeOpacity={0.8}
                >
                  {loading ? (
                    <ActivityIndicator color={ScoreBoardTheme.surfaceContainerLowest} />
                  ) : (
                    <Text style={styles.submitBtnText}>
                      {mode === "login"
                        ? t("auth.signInBtn")
                        : mode === "forgot"
                        ? t("auth.sendResetLink")
                        : t("auth.signUpBtn")}
                    </Text>
                  )}
                </TouchableOpacity>

                {/* Toggle Mode Footer */}
                {mode === "forgot" ? (
                  <TouchableOpacity
                    testID="auth-switch-mode-btn"
                    style={styles.switchModeBtn}
                    onPress={() => {
                      setErrorMsg(null);
                      setMode("login");
                    }}
                  >
                    <Text style={styles.switchModeAccent}>
                      {t("auth.backToSignIn")}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    testID="auth-switch-mode-btn"
                    style={styles.switchModeBtn}
                    onPress={() => {
                      setErrorMsg(null);
                      setMode(mode === "login" ? "signup" : "login");
                    }}
                  >
                    <Text style={styles.switchModeText}>
                      {mode === "login"
                        ? `${t("auth.dontHaveAccount")} `
                        : `${t("auth.alreadyHaveAccount")} `}
                      <Text style={styles.switchModeAccent}>
                        {mode === "login" ? t("auth.signUpBtn") : t("auth.signInBtn")}
                      </Text>
                    </Text>
                  </TouchableOpacity>
                )}
                  </>
                )}
              </>
            )}
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.75)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.four,
  },
  modalContent: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    padding: Spacing.four,
    maxHeight: "85%",
  },
  scrollContent: {
    flexGrow: 1,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.two,
  },
  digitalTitle: {
    fontFamily: "Digital7",
    fontSize: 28,
    color: "#ffffff",
    letterSpacing: -0.5,
  },
  closeBtn: {
    padding: 6,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: "#f8fafc",
    marginBottom: Spacing.four,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(239, 68, 68, 0.15)",
    borderColor: "rgba(239, 68, 68, 0.3)",
    borderWidth: 1,
    padding: 12,
    borderRadius: 8,
    marginBottom: Spacing.three,
  },
  errorText: {
    color: "#ef4444",
    fontSize: 13,
    flex: 1,
  },
  fieldGroup: {
    marginBottom: Spacing.three,
  },
  label: {
    fontSize: 12,
    fontWeight: "600",
    color: "#94a3b8",
    marginBottom: 6,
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
    fontSize: 15,
  },
  helpText: {
    fontSize: 11,
    color: ScoreBoardTheme.onSurfaceVariant,
    marginTop: 6,
    lineHeight: 15,
  },
  submitBtn: {
    backgroundColor: ScoreBoardTheme.onSurface,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    marginTop: Spacing.two,
  },
  submitBtnText: {
    color: ScoreBoardTheme.surfaceContainerLowest,
    fontSize: 15,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  oauthContainer: {
    gap: 10,
    marginBottom: Spacing.three,
  },
  googleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: ScoreBoardTheme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 12,
    height: 46,
  },
  googleBtnText: {
    color: ScoreBoardTheme.onSurface,
    fontSize: 15,
    fontWeight: "600",
  },
  appleBtn: {
    width: "100%",
    height: 46,
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 4,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: ScoreBoardTheme.borderSubtle,
  },
  dividerText: {
    fontSize: 11,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurfaceVariant,
    textTransform: "uppercase",
  },
  switchModeBtn: {
    alignItems: "center",
    marginTop: Spacing.three,
    paddingVertical: 8,
  },
  switchModeText: {
    color: ScoreBoardTheme.onSurfaceVariant,
    fontSize: 13,
  },
  switchModeAccent: {
    color: ScoreBoardTheme.onSurface,
    fontWeight: "700",
  },
  successContainer: {
    alignItems: "center",
    paddingVertical: Spacing.four,
  },
  successIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "rgba(34, 197, 94, 0.15)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.three,
  },
  successTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#f8fafc",
    marginBottom: Spacing.two,
    textAlign: "center",
  },
  successMessage: {
    fontSize: 14,
    color: "#94a3b8",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: Spacing.four,
    paddingHorizontal: Spacing.two,
  },
});
