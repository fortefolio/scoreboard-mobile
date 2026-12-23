import React from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ScoreBoardTheme } from "@/constants/theme";

export interface FeedbackModalProps {
  visible: boolean;
  type?: "success" | "error" | "info";
  title: string;
  message: string;
  confirmText?: string;
  onConfirm: () => void;
  testID?: string;
  /** Render as an inline overlay View instead of a native Modal (avoids iOS nested-Modal presentation failures). */
  inline?: boolean;
}

export function FeedbackModal({
  visible,
  type = "success",
  title,
  message,
  confirmText = "OK",
  onConfirm,
  testID = "feedback-modal-confirm-btn",
  inline = false,
}: FeedbackModalProps) {
  const isSuccess = type === "success";
  const isError = type === "error";

  const iconName = isSuccess
    ? "checkmark"
    : isError
    ? "alert-circle-outline"
    : "information-outline";

  const iconColor = isSuccess
    ? ScoreBoardTheme.surfaceContainerLowest
    : isError
    ? "#f87171"
    : ScoreBoardTheme.onSurface;
  const iconBg = isSuccess
    ? ScoreBoardTheme.onSurface
    : isError
    ? "rgba(239, 68, 68, 0.14)"
    : ScoreBoardTheme.surfaceContainerHigh;

  const content = (
    <View style={styles.overlay}>
      <View style={styles.dialogCard}>
        <View style={[styles.iconWrapper, { backgroundColor: iconBg }]}>
          <Ionicons name={iconName} size={22} color={iconColor} />
        </View>

        <Text style={styles.title}>{title}</Text>
        <Text style={styles.message}>{message}</Text>

        <TouchableOpacity
          style={styles.confirmBtn}
          onPress={onConfirm}
          activeOpacity={0.8}
          testID={testID}
        >
          <Text style={styles.confirmBtnText}>{confirmText}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  if (inline) {
    if (!visible) return null;
    return <View style={styles.inlineHost}>{content}</View>;
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onConfirm}
    >
      {content}
    </Modal>
  );
}

const styles = StyleSheet.create({
  inlineHost: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 50,
  },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.75)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  dialogCard: {
    width: "100%",
    maxWidth: 320,
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    paddingVertical: 22,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  iconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  title: {
    fontSize: 17,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurface,
    marginBottom: 6,
    textAlign: "center",
  },
  message: {
    fontSize: 13,
    color: ScoreBoardTheme.onSurfaceVariant,
    textAlign: "center",
    lineHeight: 19,
    marginBottom: 20,
  },
  confirmBtn: {
    minWidth: 132,
    height: 40,
    paddingHorizontal: 24,
    backgroundColor: ScoreBoardTheme.onSurface,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmBtnText: {
    fontSize: 13,
    fontWeight: "600",
    color: ScoreBoardTheme.surfaceContainerLowest,
  },
});
