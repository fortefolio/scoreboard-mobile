import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ScoreBoardTheme } from "@/constants/theme";
import { useTranslation } from "@/lib/i18n";
import {
  fetchProOfferings,
  isIapConfigured,
  purchaseProPackage,
  restoreProPurchases,
} from "@/lib/iap/revenuecat";
import { redeemPromoVoucher } from "@/lib/subscriptions";

interface ProUpgradeModalProps {
  visible: boolean;
  onClose: () => void;
  onUpgraded?: () => void;
}

export function ProUpgradeModal({
  visible,
  onClose,
  onUpgraded,
}: ProUpgradeModalProps) {
  const { locale } = useTranslation();
  const isPt = locale === "pt";

  const [offerings, setOfferings] = useState<{ monthly: any | null; annual: any | null }>({
    monthly: null,
    annual: null,
  });
  const [loadingOfferings, setLoadingOfferings] = useState(false);
  const [purchasingCycle, setPurchasingCycle] = useState<"annual" | "monthly" | "restore" | null>(null);
  const [showVoucher, setShowVoucher] = useState(false);
  const [voucherCode, setVoucherCode] = useState("");
  const [redeeming, setRedeeming] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const iapAvailable = isIapConfigured();
  const purchasing = purchasingCycle !== null;

  useEffect(() => {
    if (!visible || !iapAvailable) return;
    let cancelled = false;
    setLoadingOfferings(true);
    fetchProOfferings()
      .then((res) => {
        if (!cancelled) setOfferings(res);
      })
      .finally(() => {
        if (!cancelled) setLoadingOfferings(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, iapAvailable]);

  const annualPrice = loadingOfferings
    ? "..."
    : offerings.annual?.product?.priceString ||
      (isPt ? "Indisponível" : "Unavailable");
  const monthlyPrice = loadingOfferings
    ? "..."
    : offerings.monthly?.product?.priceString ||
      (isPt ? "Indisponível" : "Unavailable");

  const handlePurchase = async (pkg: any, cycle: "annual" | "monthly") => {
    if (!pkg) {
      Alert.alert(
        "ScoreBoard PRO",
        isPt
          ? "Planos temporariamente indisponíveis. Tenta novamente."
          : "Subscription plans are currently unavailable. Please try again."
      );
      return;
    }
    setPurchasingCycle(cycle);
    const res = await purchaseProPackage(pkg);
    setPurchasingCycle(null);
    if (res.active) {
      onUpgraded?.();
      setSuccessMessage(
        isPt ? "A sua subscrição PRO está ativa." : "Your PRO subscription is now active."
      );
    } else if (!res.cancelled && res.error) {
      Alert.alert(isPt ? "Erro na Compra" : "Purchase Failed", res.error);
    }
  };

  const handleRestore = async () => {
    setPurchasingCycle("restore");
    const res = await restoreProPurchases();
    setPurchasingCycle(null);
    if (res.active) {
      onUpgraded?.();
      setSuccessMessage(
        isPt ? "As suas compras foram restauradas." : "Your purchases have been restored."
      );
    } else {
      Alert.alert(
        isPt ? "Restaurar Compras" : "Restore Purchases",
        res.error ||
          (isPt
            ? "Nenhuma subscrição ativa encontrada."
            : "No active subscription found.")
      );
    }
  };

  const handleRedeem = async () => {
    if (!voucherCode.trim()) return;
    setRedeeming(true);
    const res = await redeemPromoVoucher(voucherCode);
    setRedeeming(false);
    if (res.success) {
      setVoucherCode("");
      onUpgraded?.();
      setSuccessMessage(
        res.message ||
          (isPt ? "Código resgatado com sucesso." : "Voucher redeemed. Your PRO plan is now active.")
      );
    } else {
      Alert.alert(
        isPt ? "Código Inválido" : "Invalid Voucher",
        res.message || (isPt ? "Não foi possível resgatar o código." : "Could not redeem voucher.")
      );
    }
  };

  const comparisonRows: Array<{ label: string; description?: string; free: boolean; pro: boolean }> = [
    {
      label: isPt ? "Jogos & marcadores ao vivo" : "Live matches & scoreboards",
      free: true,
      pro: true,
    },
    {
      label: isPt ? "Seguir equipas & notificações" : "Follow teams & notifications",
      free: true,
      pro: true,
    },
    {
      label: isPt ? "Torneios, grupos & quadros" : "Tournaments, groups & brackets",
      free: false,
      pro: true,
    },
    {
      label: isPt ? "Nomeação de árbitros oficiais" : "Official referee assignments",
      description: isPt
        ? "Convida e delega o marcador a árbitros"
        : "Invite and delegate live scoring to officials",
      free: false,
      pro: true,
    },
    {
      label: isPt ? "Overlay OBS/vMix & exportação" : "Broadcast overlays & exports",
      description: isPt
        ? "Overlay limpo + PDF/CSV de classificações"
        : "Clean OBS/vMix overlay + PDF/CSV standings",
      free: false,
      pro: true,
    },
    {
      label: isPt ? "Plantéis & equipas guardadas" : "Team lineups & saved rosters",
      description: isPt
        ? "Cria plantéis, dorsais e equipas reutilizáveis"
        : "Create match lineups, squad numbers & reusable rosters",
      free: false,
      pro: true,
    },
    {
      label: isPt ? "Estatísticas detalhadas de jogo" : "Detailed match stats",
      description: isPt
        ? "Ataques, blocos, ases, winners, duplas faltas, erros, marcadores e assistências"
        : "Tag spikes, blocks, aces, winners, double faults, errors, scorers & assists",
      free: false,
      pro: true,
    },
  ];

  const handleClose = () => {
    setSuccessMessage(null);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={handleClose}>
        <View style={styles.card} onStartShouldSetResponder={() => true}>
          <TouchableOpacity style={styles.closeBtn} onPress={handleClose} hitSlop={8}>
            <Ionicons name="close" size={18} color={ScoreBoardTheme.textMuted} />
          </TouchableOpacity>

          {successMessage ? (
            <View style={styles.successWrap}>
              <View style={styles.successIconWrap}>
                <Ionicons name="checkmark" size={22} color={ScoreBoardTheme.surfaceContainerLowest} />
              </View>
              <Text style={styles.successTitle}>ScoreBoard PRO</Text>
              <Text style={styles.successBody}>{successMessage}</Text>
              <TouchableOpacity
                testID="pro-success-done-btn"
                style={styles.successBtn}
                onPress={handleClose}
                activeOpacity={0.85}
              >
                <Text style={styles.successBtnText}>{isPt ? "Concluir" : "Done"}</Text>
              </TouchableOpacity>
            </View>
          ) : (
          <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
            <Text style={styles.title}>
              {isPt ? "Compara os Planos ScoreBoard" : "Compare ScoreBoard Plans"}
            </Text>
            <Text style={styles.subtitle}>
              {isPt
                ? "Desbloqueia quadros de eliminação, fases de grupos, árbitros e overlays de transmissão."
                : "Unlock full tournament brackets, group stages, referee delegation, and broadcast overlays."}
            </Text>

            {/* Free vs PRO Comparison Table */}
            <View style={styles.comparisonBox}>
              <View style={styles.comparisonHeader}>
                <Text style={[styles.comparisonHeaderLabel, { flex: 1 }]}>
                  {isPt ? "Funcionalidade" : "Feature"}
                </Text>
                <Text style={styles.comparisonColHeader}>FREE</Text>
                <Text style={[styles.comparisonColHeader, styles.comparisonProHeader]}>PRO</Text>
              </View>
              {comparisonRows.map((row) => (
                <View key={row.label} style={styles.comparisonRow}>
                  <View style={styles.comparisonLabelWrap}>
                    <Text style={styles.comparisonLabel}>{row.label}</Text>
                    {row.description ? (
                      <Text style={styles.comparisonDescription}>{row.description}</Text>
                    ) : null}
                  </View>
                  <View style={styles.comparisonCell}>
                    <Ionicons
                      name={row.free ? "checkmark" : "remove"}
                      size={14}
                      color={row.free ? ScoreBoardTheme.onSurfaceVariant : ScoreBoardTheme.textMuted}
                    />
                  </View>
                  <View style={styles.comparisonCell}>
                    <Ionicons name="checkmark" size={15} color={ScoreBoardTheme.onSurface} />
                  </View>
                </View>
              ))}
            </View>

            {/* Plan Cards with individual Subscribe buttons */}
            {iapAvailable && (
              <View style={styles.plansStack}>
                {/* Annual Plan */}
                <View style={[styles.planCard, styles.planCardFeatured]}>
                  <View style={styles.planInfo}>
                    <View style={styles.planTitleRow}>
                      <Text style={styles.planName}>{isPt ? "PRO Anual" : "PRO Annual"}</Text>
                      <View style={styles.saveBadge}>
                        <Text style={styles.saveBadgeText}>-27%</Text>
                      </View>
                    </View>
                    <View style={styles.planPriceRow}>
                      <Text style={styles.planPrice}>{annualPrice}</Text>
                      <Text style={styles.planPeriod}>{isPt ? "/ ano" : "/ year"}</Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    testID="subscribe-annual-btn"
                    style={[
                      styles.planSubscribeBtn,
                      (purchasing || loadingOfferings || !offerings.annual) && { opacity: 0.6 },
                    ]}
                    disabled={purchasing || loadingOfferings || !offerings.annual}
                    onPress={() => handlePurchase(offerings.annual, "annual")}
                    activeOpacity={0.85}
                  >
                    {purchasingCycle === "annual" || loadingOfferings ? (
                      <ActivityIndicator size="small" color={ScoreBoardTheme.surfaceContainerLowest} />
                    ) : (
                      <Text style={styles.planSubscribeText}>
                        {isPt ? "Subscrever" : "Subscribe"}
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>

                {/* Monthly Plan */}
                <View style={styles.planCard}>
                  <View style={styles.planInfo}>
                    <Text style={styles.planName}>{isPt ? "PRO Mensal" : "PRO Monthly"}</Text>
                    <View style={styles.planPriceRow}>
                      <Text style={styles.planPrice}>{monthlyPrice}</Text>
                      <Text style={styles.planPeriod}>{isPt ? "/ mês" : "/ month"}</Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    testID="subscribe-monthly-btn"
                    style={[
                      styles.planSubscribeBtnSecondary,
                      (purchasing || loadingOfferings || !offerings.monthly) && { opacity: 0.6 },
                    ]}
                    disabled={purchasing || loadingOfferings || !offerings.monthly}
                    onPress={() => handlePurchase(offerings.monthly, "monthly")}
                    activeOpacity={0.85}
                  >
                    {purchasingCycle === "monthly" || loadingOfferings ? (
                      <ActivityIndicator size="small" color={ScoreBoardTheme.onSurface} />
                    ) : (
                      <Text style={styles.planSubscribeTextSecondary}>
                        {isPt ? "Subscrever" : "Subscribe"}
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {iapAvailable && (
              <TouchableOpacity
                style={styles.linkBtn}
                disabled={purchasing}
                onPress={handleRestore}
              >
                <Text style={styles.linkText}>
                  {purchasingCycle === "restore"
                    ? "..."
                    : isPt
                    ? "Restaurar Compras"
                    : "Restore Purchases"}
                </Text>
              </TouchableOpacity>
            )}

            {iapAvailable && (
              <View style={styles.legalBox}>
                <Text style={styles.legalText}>
                  {isPt
                    ? `Subscrição ScoreBoard PRO com renovação automática. O pagamento será cobrado na tua conta ${Platform.OS === "ios" ? "Apple ID" : "Google Play"} na confirmação da compra. A subscrição renova-se automaticamente, salvo cancelamento pelo menos 24 horas antes do fim do período atual.`
                    : `ScoreBoard PRO auto-renewable subscription. Payment will be charged to your ${Platform.OS === "ios" ? "Apple ID" : "Google Play"} account at confirmation of purchase. Subscription automatically renews unless canceled at least 24 hours before the end of the current period.`}
                </Text>
                <View style={styles.legalLinksRow}>
                  <TouchableOpacity onPress={() => Linking.openURL("https://skorbrd.com/terms")}>
                    <Text style={styles.legalLinkText}>
                      {isPt ? "Termos de Utilização" : "Terms of Use"}
                    </Text>
                  </TouchableOpacity>
                  <Text style={styles.legalDot}>·</Text>
                  <TouchableOpacity onPress={() => Linking.openURL("https://skorbrd.com/terms")}>
                    <Text style={styles.legalLinkText}>
                      {isPt ? "Política de Privacidade" : "Privacy Policy"}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {!showVoucher ? (
              <TouchableOpacity
                style={styles.linkBtn}
                onPress={() => setShowVoucher(true)}
              >
                <Text style={styles.linkText}>
                  {isPt
                    ? "Tens um código de clube? Resgatar aqui"
                    : "Have a club voucher or beta code? Redeem here"}
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.voucherRow}>
                <TextInput
                  style={styles.voucherInput}
                  value={voucherCode}
                  onChangeText={setVoucherCode}
                  placeholder={isPt ? "Código" : "Voucher code"}
                  placeholderTextColor={ScoreBoardTheme.textMuted}
                  autoCapitalize="characters"
                />
                <TouchableOpacity
                  style={styles.voucherBtn}
                  onPress={handleRedeem}
                  disabled={redeeming}
                >
                  {redeeming ? (
                    <ActivityIndicator size="small" color={ScoreBoardTheme.surfaceContainerLowest} />
                  ) : (
                    <Text style={styles.voucherBtnText}>{isPt ? "Aplicar" : "Apply"}</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
          )}
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.75)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 400,
    maxHeight: "88%",
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    padding: 20,
  },
  closeBtn: {
    position: "absolute",
    top: 14,
    right: 14,
    padding: 4,
    zIndex: 2,
  },
  title: {
    fontSize: 18,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurface,
    textAlign: "center",
    paddingHorizontal: 20,
  },
  subtitle: {
    fontSize: 12,
    color: ScoreBoardTheme.textMuted,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 17,
  },
  comparisonBox: {
    backgroundColor: "#0b0d14",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 14,
  },
  comparisonHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: ScoreBoardTheme.borderSubtle,
  },
  comparisonHeaderLabel: {
    fontSize: 10.5,
    fontWeight: "600",
    color: ScoreBoardTheme.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  comparisonColHeader: {
    width: 44,
    textAlign: "center",
    fontSize: 10.5,
    fontWeight: "700",
    color: ScoreBoardTheme.textMuted,
    letterSpacing: 0.5,
  },
  comparisonProHeader: {
    color: ScoreBoardTheme.onSurface,
  },
  comparisonRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.04)",
  },
  comparisonLabelWrap: {
    flex: 1,
    paddingRight: 8,
  },
  comparisonLabel: {
    fontSize: 11.5,
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  comparisonDescription: {
    fontSize: 10.5,
    lineHeight: 14,
    color: ScoreBoardTheme.textMuted,
    marginTop: 2,
  },
  comparisonCell: {
    width: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  plansStack: {
    gap: 10,
    marginTop: 14,
  },
  planCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#0b0d14",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    padding: 12,
    gap: 10,
  },
  planCardFeatured: {
    borderColor: ScoreBoardTheme.onSurfaceVariant,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
  },
  planInfo: {
    flex: 1,
  },
  planTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  planName: {
    fontSize: 13,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurface,
  },
  planPriceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 4,
    marginTop: 2,
  },
  planPrice: {
    fontSize: 18,
    fontWeight: "700",
    color: ScoreBoardTheme.onSurface,
    fontVariant: ["tabular-nums"],
  },
  planPeriod: {
    fontSize: 11.5,
    color: ScoreBoardTheme.textMuted,
  },
  planSubscribeBtn: {
    height: 36,
    minWidth: 96,
    paddingHorizontal: 14,
    borderRadius: 9,
    backgroundColor: ScoreBoardTheme.onSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  planSubscribeText: {
    fontSize: 12,
    fontWeight: "700",
    color: ScoreBoardTheme.surfaceContainerLowest,
  },
  planSubscribeBtnSecondary: {
    height: 36,
    minWidth: 96,
    paddingHorizontal: 14,
    borderRadius: 9,
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  planSubscribeTextSecondary: {
    fontSize: 12,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurface,
  },
  saveBadge: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHighest,
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  saveBadgeText: {
    fontSize: 10,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurfaceVariant,
  },
  linkBtn: {
    marginTop: 10,
    alignItems: "center",
  },
  linkText: {
    fontSize: 11.5,
    color: ScoreBoardTheme.textMuted,
    textDecorationLine: "underline",
  },
  legalBox: {
    marginTop: 10,
    gap: 6,
  },
  legalText: {
    fontSize: 10,
    lineHeight: 14,
    color: ScoreBoardTheme.textMuted,
    textAlign: "center",
  },
  legalLinksRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  legalLinkText: {
    fontSize: 10.5,
    color: ScoreBoardTheme.onSurfaceVariant,
    textDecorationLine: "underline",
  },
  legalDot: {
    fontSize: 10.5,
    color: ScoreBoardTheme.textMuted,
  },
  voucherRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  voucherInput: {
    flex: 1,
    height: 36,
    borderRadius: 8,
    backgroundColor: "#07080d",
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    paddingHorizontal: 10,
    fontSize: 12,
    color: ScoreBoardTheme.onSurface,
  },
  voucherBtn: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: ScoreBoardTheme.onSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  voucherBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: ScoreBoardTheme.surfaceContainerLowest,
  },
  successWrap: {
    alignItems: "center",
    paddingVertical: 20,
    paddingHorizontal: 12,
    gap: 10,
  },
  successIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: ScoreBoardTheme.onSurface,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  successTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: ScoreBoardTheme.onSurface,
  },
  successBody: {
    fontSize: 13,
    lineHeight: 19,
    color: ScoreBoardTheme.onSurfaceVariant,
    textAlign: "center",
    maxWidth: 280,
  },
  successBtn: {
    marginTop: 10,
    backgroundColor: ScoreBoardTheme.onSurface,
    borderRadius: 12,
    paddingHorizontal: 28,
    paddingVertical: 11,
    minWidth: 140,
    alignItems: "center",
  },
  successBtnText: {
    fontSize: 13,
    fontWeight: "600",
    color: ScoreBoardTheme.surfaceContainerLowest,
  },
});
