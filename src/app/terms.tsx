import React from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { TopBar } from "@/components/TopBar";
import { useTranslation } from "@/lib/i18n";
import { ScoreBoardTheme } from "@/constants/theme";

export default function TermsScreen() {
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <TopBar />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Header Row */}
        <View style={styles.navRow}>
          <TouchableOpacity
            testID="terms-back-btn"
            style={styles.backBtn}
            onPress={() => router.back()}
            activeOpacity={0.75}
            accessibilityLabel={t("termsPage.back")}
          >
            <Ionicons
              name="arrow-back"
              size={18}
              color={ScoreBoardTheme.onSurface}
            />
          </TouchableOpacity>
          <Text style={styles.navTitle}>
            {t("termsPage.navTitle")}
          </Text>
          <View style={styles.navSpacer} />
        </View>

        {/* Title & Meta */}
        <View style={styles.titleBlock}>
          <Text style={styles.title}>
            {t("termsPage.title")}
          </Text>
          <Text style={styles.meta}>
            {t("termsPage.meta")}
          </Text>
        </View>

        {/* Legal Body */}
        <View style={styles.card}>
          {/* Section 1 */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              <Text style={styles.sectionNum}>1. </Text>
              {t("termsPage.s1Title")}
            </Text>
            <Text style={styles.bodyText}>
              {t("termsPage.s1Body")}
            </Text>
          </View>

          {/* Section 2 */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              <Text style={styles.sectionNum}>2. </Text>
              {t("termsPage.s2Title")}
            </Text>
            <Text style={styles.bodyText}>
              {t("termsPage.s2Intro")}
            </Text>
            <View style={styles.bulletList}>
              <Text style={styles.bodyText}>
                •{" "}
                <Text style={styles.strongText}>
                  {t("termsPage.s2FreeLabel")}{" "}
                </Text>
                {t("termsPage.s2FreeBody")}
              </Text>
              <Text style={styles.bodyText}>
                •{" "}
                <Text style={styles.strongText}>
                  {t("termsPage.s2ProLabel")}{" "}
                </Text>
                {t("termsPage.s2ProBody")}
              </Text>
            </View>
          </View>

          {/* Section 3 */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              <Text style={styles.sectionNum}>3. </Text>
              {t("termsPage.s3Title")}
            </Text>

            <View style={styles.subSection}>
              <Text style={styles.subTitle}>
                {t("termsPage.s3PricingTitle")}
              </Text>
              <Text style={styles.bodyText}>
                {t("termsPage.s3PricingBody")}
              </Text>
            </View>

            <View style={styles.subSection}>
              <Text style={styles.subTitle}>
                {t("termsPage.s3PaymentsTitle")}
              </Text>
              <Text style={styles.bodyText}>
                {t("termsPage.s3PaymentsBody")}
              </Text>
            </View>

            <View style={styles.subSection}>
              <Text style={styles.subTitle}>
                {t("termsPage.s3CancelTitle")}
              </Text>
              <Text style={styles.bodyText}>
                {t("termsPage.s3CancelBody")}
              </Text>
            </View>

            <View style={styles.subSection}>
              <Text style={styles.subTitle}>
                {t("termsPage.s3VouchersTitle")}
              </Text>
              <Text style={styles.bodyText}>
                {t("termsPage.s3VouchersBody")}
              </Text>
            </View>
          </View>

          {/* Section 4 */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              <Text style={styles.sectionNum}>4. </Text>
              {t("termsPage.s4Title")}
            </Text>
            <Text style={styles.bodyText}>
              {t("termsPage.s4Intro")}
            </Text>

            <View style={styles.subSection}>
              <Text style={styles.subTitle}>
                {t("termsPage.s4DataTitle")}
              </Text>
              <Text style={styles.bodyText}>
                {t("termsPage.s4DataBody")}
              </Text>
            </View>

            <View style={styles.subSection}>
              <Text style={styles.subTitle}>
                {t("termsPage.s4ErasureTitle")}
              </Text>
              <Text style={styles.bodyText}>
                {t("termsPage.s4ErasureBody")}
              </Text>
            </View>

            <View style={styles.subSection}>
              <Text style={styles.subTitle}>
                {t("termsPage.s4PortabilityTitle")}
              </Text>
              <Text style={styles.bodyText}>
                {t("termsPage.s4PortabilityBody")}
              </Text>
            </View>
          </View>

          {/* Section 5 */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              <Text style={styles.sectionNum}>5. </Text>
              {t("termsPage.s5Title")}
            </Text>
            <View style={styles.bulletList}>
              <Text style={styles.bodyText}>
                <Text style={styles.strongText}>
                  {t("termsPage.s5SoleLabel")}{" "}
                </Text>
                {t("termsPage.s5SoleBody")}
              </Text>
              <Text style={styles.bodyText}>
                <Text style={styles.strongText}>
                  {t("termsPage.s5NoVerifyLabel")}{" "}
                </Text>
                {t("termsPage.s5NoVerifyBody")}
              </Text>
              <Text style={styles.bodyText}>
                <Text style={styles.strongText}>
                  {t("termsPage.s5ReportLabel")}{" "}
                </Text>
                {t("termsPage.s5ReportBody")}
              </Text>
            </View>
          </View>

          {/* Section 6 */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              <Text style={styles.sectionNum}>6. </Text>
              {t("termsPage.s6Title")}
            </Text>
            <Text style={styles.bodyText}>
              {t("termsPage.s6Body")}
            </Text>
            <View style={styles.contactBox}>
              <Text style={styles.contactLine}>
                Email:{" "}
                <Text style={styles.contactHighlight}>
                  support@skorbrd.com
                </Text>
              </Text>
              <Text style={styles.contactLine}>
                Privacy & Data Protection:{" "}
                <Text style={styles.contactHighlight}>
                  support@skorbrd.com
                </Text>
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: ScoreBoardTheme.background,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 96,
  },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: ScoreBoardTheme.borderSubtle,
    marginBottom: 16,
  },
  backBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  navTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  navSpacer: {
    width: 32,
  },
  titleBlock: {
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: ScoreBoardTheme.onSurface,
    letterSpacing: -0.4,
  },
  meta: {
    fontSize: 12,
    color: ScoreBoardTheme.textMuted,
    marginTop: 6,
    lineHeight: 17,
  },
  card: {
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 16,
    padding: 18,
    gap: 22,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurface,
  },
  sectionNum: {
    fontFamily: Platform.select({
      ios: "Menlo",
      android: "monospace",
      default: "monospace",
    }),
    color: ScoreBoardTheme.textMuted,
  },
  subSection: {
    marginTop: 4,
    gap: 4,
  },
  subTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurface,
  },
  bulletList: {
    gap: 8,
    paddingLeft: 4,
  },
  bodyText: {
    fontSize: 13,
    lineHeight: 20,
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  strongText: {
    fontWeight: "600",
    color: ScoreBoardTheme.onSurface,
  },
  contactBox: {
    marginTop: 4,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    borderRadius: 10,
    padding: 12,
    gap: 4,
  },
  contactLine: {
    fontFamily: Platform.select({
      ios: "Menlo",
      android: "monospace",
      default: "monospace",
    }),
    fontSize: 11,
    color: ScoreBoardTheme.textMuted,
  },
  contactHighlight: {
    color: ScoreBoardTheme.onSurface,
  },
});
