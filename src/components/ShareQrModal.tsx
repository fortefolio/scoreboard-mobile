import React, { useMemo } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ScoreBoardTheme, Spacing } from "@/constants/theme";
import { useLanguage } from "@/lib/i18n";
import { generateQrBmpDataUri } from "@/lib/qr/qrBmp";

interface ShareQrModalProps {
  visible: boolean;
  onClose: () => void;
  url: string;
  title: string;
  onShare?: () => void;
}

export function ShareQrModal({
  visible,
  onClose,
  url,
  title,
  onShare,
}: ShareQrModalProps) {
  const { locale } = useLanguage();
  const isPt = locale === "pt";

  const qrUri = useMemo(() => {
    if (!visible || !url) return null;
    try {
      return generateQrBmpDataUri(url);
    } catch (e) {
      console.warn("Failed to generate QR code:", e);
      return null;
    }
  }, [visible, url]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <View
          style={styles.card}
          onStartShouldSetResponder={() => true}
        >
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={onClose}
            accessibilityLabel="Close QR modal"
          >
            <Ionicons name="close" size={20} color={ScoreBoardTheme.textMuted} />
          </TouchableOpacity>

          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
          <Text style={styles.subtitle}>
            {isPt
              ? "Aponte a câmara para abrir em direto"
              : "Scan with any phone camera to open live"}
          </Text>

          <View style={styles.qrFrame}>
            {qrUri ? (
              <Image
                source={{ uri: qrUri }}
                style={styles.qrImage}
                resizeMode="contain"
              />
            ) : null}
          </View>

          {onShare && (
            <TouchableOpacity
              style={styles.shareBtn}
              onPress={onShare}
              activeOpacity={0.8}
            >
              <Ionicons
                name="share-outline"
                size={16}
                color={ScoreBoardTheme.surfaceContainerLowest}
              />
              <Text style={styles.shareBtnText}>
                {isPt ? "Partilhar Ligação" : "Share Link"}
              </Text>
            </TouchableOpacity>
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
    maxWidth: 340,
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
  },
  closeBtn: {
    position: "absolute",
    top: 14,
    right: 14,
    padding: 6,
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
    color: ScoreBoardTheme.onSurface,
    textAlign: "center",
    paddingHorizontal: 24,
  },
  subtitle: {
    fontSize: 12,
    color: ScoreBoardTheme.textMuted,
    textAlign: "center",
    marginTop: 4,
    marginBottom: 18,
  },
  qrFrame: {
    width: 224,
    height: 224,
    borderRadius: 16,
    backgroundColor: "#ffffff",
    padding: 12,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 18,
  },
  qrImage: {
    width: 200,
    height: 200,
  },
  shareBtn: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: ScoreBoardTheme.onSurface,
    paddingVertical: 12,
    borderRadius: 12,
  },
  shareBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: ScoreBoardTheme.surfaceContainerLowest,
  },
});
