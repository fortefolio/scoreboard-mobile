import React, { useMemo, useState } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Share,
  Linking,
  Switch,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLanguage } from "@/lib/i18n";
import { ScoreBoardTheme } from "@/constants/theme";

const ACCENT_PRESETS = ["#ffffff", "#10b981", "#3b82f6", "#f59e0b", "#ef4444"];
const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

function buildOverlayUrl(
  matchId: string,
  opts: {
    position: "top" | "bottom";
    scale: "sm" | "md" | "lg";
    accentColor: string;
    sponsorText: string;
    showBrand: boolean;
  }
): string {
  const params = new URLSearchParams();
  params.set("pos", opts.position);
  params.set("scale", opts.scale);
  if (!opts.showBrand) {
    params.set("brand", "0");
  }
  const cleanAccent = opts.accentColor.trim();
  if (HEX_COLOR_RE.test(cleanAccent)) {
    params.set("accent", cleanAccent);
  }
  const cleanSponsor = opts.sponsorText.trim().slice(0, 40);
  if (cleanSponsor) {
    params.set("sponsor", cleanSponsor);
  }
  return `https://skorbrd.com/match/${matchId}/overlay?${params.toString()}`;
}

interface StreamOverlayModalProps {
  visible: boolean;
  onClose: () => void;
  matchId: string;
}

export function StreamOverlayModal({
  visible,
  onClose,
  matchId,
}: StreamOverlayModalProps) {
  const { t } = useLanguage();
  const [position, setPosition] = useState<"top" | "bottom">("bottom");
  const [scale, setScale] = useState<"sm" | "md" | "lg">("md");
  const [accentColor, setAccentColor] = useState("");
  const [sponsorText, setSponsorText] = useState("");
  const [showBrand, setShowBrand] = useState(true);

  const overlayUrl = useMemo(
    () =>
      buildOverlayUrl(matchId, {
        position,
        scale,
        accentColor,
        sponsorText,
        showBrand,
      }),
    [matchId, position, scale, accentColor, sponsorText, showBrand]
  );

  const handleShare = async () => {
    try {
      await Share.share({
        message: overlayUrl,
        url: overlayUrl,
        title: "OBS / vMix Scoreboard Overlay",
      });
    } catch {
      // Ignore user dismiss
    }
  };

  const handlePreview = async () => {
    try {
      await Linking.openURL(overlayUrl);
    } catch {
      // Ignore if unable to open browser
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      supportedOrientations={["landscape", "landscape-left", "landscape-right", "portrait"]}
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={styles.backdrop}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity
          style={styles.card}
          activeOpacity={1}
          onPress={() => {}}
        >
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{t("match.streamOverlayTitle")}</Text>
              <Text style={styles.subtitle}>{t("match.streamOverlayDesc")}</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeIconBtn}
              accessibilityLabel={t("streamOverlay.close")}
            >
              <Ionicons name="close" size={18} color={ScoreBoardTheme.onSurfaceVariant} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Position & Scale */}
            <View style={styles.row}>
              <View style={styles.col}>
                <Text style={styles.label}>{t("streamOverlay.screenPosition")}</Text>
                <View style={styles.segmentRow}>
                  {(["top", "bottom"] as const).map((pos) => {
                    const active = position === pos;
                    return (
                      <TouchableOpacity
                        key={pos}
                        style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                        onPress={() => setPosition(pos)}
                      >
                        <Text
                          style={[
                            styles.segmentText,
                            active && styles.segmentTextActive,
                          ]}
                        >
                          {pos === "top" ? t("streamOverlay.top") : t("streamOverlay.bottom")}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={styles.col}>
                <Text style={styles.label}>{t("streamOverlay.sizeScale")}</Text>
                <View style={styles.segmentRow}>
                  {(["sm", "md", "lg"] as const).map((sc) => {
                    const active = scale === sc;
                    return (
                      <TouchableOpacity
                        key={sc}
                        style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                        onPress={() => setScale(sc)}
                      >
                        <Text
                          style={[
                            styles.segmentText,
                            active && styles.segmentTextActive,
                          ]}
                        >
                          {sc.toUpperCase()}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </View>

            {/* Branding */}
            <View style={styles.section}>
              <Text style={styles.label}>{t("streamOverlay.brandingHeading")}</Text>
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>{t("streamOverlay.scoreboardBadge")}</Text>
                <Switch
                  value={showBrand}
                  onValueChange={setShowBrand}
                  trackColor={{ false: "rgba(255,255,255,0.16)", true: "#10b981" }}
                  thumbColor="#ffffff"
                />
              </View>

              <TextInput
                style={styles.input}
                value={sponsorText}
                onChangeText={setSponsorText}
                maxLength={40}
                placeholder={t("streamOverlay.sponsorPlaceholder")}
                placeholderTextColor={ScoreBoardTheme.textMuted}
              />

              <Text style={[styles.label, { marginTop: 8 }]}>
                {t("streamOverlay.accent")}
              </Text>
              <View style={styles.swatchRow}>
                {ACCENT_PRESETS.map((hex) => {
                  const selected = accentColor.toLowerCase() === hex.toLowerCase();
                  return (
                    <TouchableOpacity
                      key={hex}
                      onPress={() => setAccentColor(selected ? "" : hex)}
                      style={[
                        styles.swatch,
                        { backgroundColor: hex },
                        selected && styles.swatchSelected,
                      ]}
                    />
                  );
                })}
              </View>
            </View>

            {/* URL Preview */}
            <View style={styles.section}>
              <Text style={styles.label}>{t("streamOverlay.browserSourceUrl")}</Text>
              <View style={styles.urlBox}>
                <Text style={styles.urlText} selectable numberOfLines={2}>
                  {overlayUrl}
                </Text>
              </View>
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity style={styles.secondaryBtn} onPress={handlePreview}>
              <Ionicons name="open-outline" size={15} color={ScoreBoardTheme.onSurface} />
              <Text style={styles.secondaryBtnText}>{t("streamOverlay.openPreview")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.primaryBtn} onPress={handleShare}>
              <Ionicons name="share-outline" size={15} color="#0b0d12" />
              <Text style={styles.primaryBtnText}>{t("streamOverlay.copy")}</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.72)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  card: {
    width: "100%",
    maxWidth: 560,
    maxHeight: "90%",
    backgroundColor: "#14161c",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.08)",
    gap: 12,
  },
  title: {
    fontSize: 15,
    fontWeight: "700",
    color: ScoreBoardTheme.onSurface,
  },
  subtitle: {
    fontSize: 12,
    color: ScoreBoardTheme.onSurfaceVariant,
    marginTop: 2,
  },
  closeIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  scroll: {
    maxHeight: 280,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    gap: 14,
  },
  row: {
    flexDirection: "row",
    gap: 12,
  },
  col: {
    flex: 1,
    gap: 6,
  },
  section: {
    gap: 6,
  },
  label: {
    fontSize: 11,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  segmentRow: {
    flexDirection: "row",
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 8,
    padding: 3,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 6,
    alignItems: "center",
  },
  segmentBtnActive: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHighest,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  segmentTextActive: {
    color: ScoreBoardTheme.onSurface,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 2,
  },
  switchLabel: {
    fontSize: 12,
    color: ScoreBoardTheme.onSurface,
    fontWeight: "500",
  },
  input: {
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 12,
    color: ScoreBoardTheme.onSurface,
  },
  swatchRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  swatch: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "transparent",
  },
  swatchSelected: {
    borderColor: "#ffffff",
    transform: [{ scale: 1.12 }],
  },
  urlBox: {
    backgroundColor: "rgba(0,0,0,0.35)",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  urlText: {
    fontSize: 11,
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  footer: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)",
  },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  secondaryBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurface,
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: "#ffffff",
  },
  primaryBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#0b0d12",
  },
});
