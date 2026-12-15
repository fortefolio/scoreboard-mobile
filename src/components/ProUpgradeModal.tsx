import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Platform,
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

  const [billingCycle, setBillingCycle] = useState<"annual" | "monthly">("annual");
  const [offerings, setOfferings] = useState<{ monthly: any | null; annual: any | null }>({
    monthly: null,
    annual: null,
  });
  const [loadingOfferings, setLoadingOfferings] = useState(false);
  const [purchasing, setPurchasing] = useState(false);
  const [showVoucher, setShowVoucher] = useState(false);
  const [voucherCode, setVoucherCode] = useState("");
  const [redeeming, setRedeeming] = useState(false);

  const iapAvailable = isIapConfigured();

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

  const selectedPkg = billingCycle === "annual" ? offerings.annual : offerings.monthly;
  const displayPrice = loadingOfferings
    ? "..."
    : selectedPkg?.product?.priceString ||
      (isPt ? "Indisponível" : "Unavailable");

  const handlePurchase = async () => {
    if (!selectedPkg) {
      Alert.alert(
        "ScoreBoard PRO",
        isPt
          ? "Planos temporariamente indisponíveis. Tenta novamente."
          : "Subscription plans are currently unavailable. Please try again."
      );
      return;
    }
    setPurchasing(true);
    const res = await purchaseProPackage(selectedPkg);
    setPurchasing(false);
    if (res.active) {
      onUpgraded?.();
      onClose();
      Alert.alert(
        "ScoreBoard PRO",
        isPt ? "Subscrição PRO ativada!" : "PRO subscription activated!"
      );
    } else if (!res.cancelled && res.error) {
      Alert.alert(isPt ? "Erro na Compra" : "Purchase Failed", res.error);
    }
  };

  const handleRestore = async () => {
    setPurchasing(true);
    const res = await restoreProPurchases();
    setPurchasing(false);
    if (res.active) {
      onUpgraded?.();
      onClose();
      Alert.alert(
        "ScoreBoard PRO",
        isPt ? "Compras restauradas!" : "Purchases restored!"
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
      onClose();
      Alert.alert(
        "ScoreBoard PRO",
        res.message || (isPt ? "Código resgatado!" : "Voucher redeemed!")
      );
    } else {
      Alert.alert(
        isPt ? "Código Inválido" : "Invalid Voucher",
        res.message || (isPt ? "Não foi possível resgatar o código." : "Could not redeem voucher.")
      );
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <View style={styles.card} onStartShouldSetResponder={() => true}>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose} hitSlop={8}>
            <Ionicons name="close" size={18} color={ScoreBoardTheme.textMuted} />
          </TouchableOpacity>

          <Text style={styles.title}>
            {isPt ? "Organiza os Teus Torneios" : "Host & Manage Your Tournaments"}
          </Text>
          <Text style={styles.subtitle}>
            {isPt
              ? "Desbloqueia quadros de eliminação, fases de grupos, árbitros e overlays de transmissão."
              : "Unlock full tournament brackets, group stages, referee delegation, and broadcast overlays."}
          </Text>

          <View style={styles.toggleWrap}>
            <TouchableOpacity
              style={[styles.toggleBtn, billingCycle === "monthly" && styles.toggleBtnActive]}
              onPress={() => setBillingCycle("monthly")}
            >
              <Text
                style={[styles.toggleText, billingCycle === "monthly" && styles.toggleTextActive]}
              >
                {isPt ? "Mensal" : "Monthly"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.toggleBtn, billingCycle === "annual" && styles.toggleBtnActive]}
              onPress={() => setBillingCycle("annual")}
            >
              <Text
                style={[styles.toggleText, billingCycle === "annual" && styles.toggleTextActive]}
              >
                {isPt ? "Anual" : "Annual"}
              </Text>
              <View style={styles.saveBadge}>
                <Text style={styles.saveBadgeText}>-27%</Text>
              </View>
            </TouchableOpacity>
          </View>

          <View style={styles.priceRow}>
            <Text style={styles.priceValue}>{displayPrice}</Text>
            <Text style={styles.pricePeriod}>
              {billingCycle === "annual"
                ? isPt ? "/ ano" : "/ year"
                : isPt ? "/ mês" : "/ month"}
            </Text>
          </View>

          <View style={styles.featuresBox}>
            {[
              isPt ? "Criação ilimitada de torneios e quadros" : "Unlimited tournament creation & brackets",
              isPt ? "Fases de grupos e eliminação direta" : "Group stages & knockout brackets",
              isPt ? "Atribuição de árbitros oficiais" : "Official referee & umpire assignments",
              isPt ? "Overlay limpo para transmissões" : "Clean broadcast scoreboard overlay",
            ].map((feat) => (
              <View key={feat} style={styles.featureRow}>
                <Ionicons name="checkmark" size={15} color={ScoreBoardTheme.onSurfaceVariant} />
                <Text style={styles.featureText}>{feat}</Text>
              </View>
            ))}
          </View>

          {iapAvailable && (
            <TouchableOpacity
              style={[styles.ctaBtn, (purchasing || loadingOfferings || !selectedPkg) && { opacity: 0.7 }]}
              disabled={purchasing || loadingOfferings || !selectedPkg}
              onPress={handlePurchase}
              activeOpacity={0.85}
            >
              {purchasing || loadingOfferings ? (
                <ActivityIndicator color={ScoreBoardTheme.surfaceContainerLowest} />
              ) : (
                <Text style={styles.ctaText}>
                  {isPt ? "Subscrever Pro" : "Subscribe to Pro"}
                </Text>
              )}
            </TouchableOpacity>
          )}

          {iapAvailable && (
            <TouchableOpacity
              style={styles.linkBtn}
              disabled={purchasing}
              onPress={handleRestore}
            >
              <Text style={styles.linkText}>
                {isPt ? "Restaurar Compras" : "Restore Purchases"}
              </Text>
            </TouchableOpacity>
          )}

          {iapAvailable && (
            <View style={styles.legalBox}>
              <Text style={styles.legalText}>
                {isPt
                  ? `Subscrição ScoreBoard PRO (${billingCycle === "annual" ? "Anual" : "Mensal"}). O pagamento será cobrado na tua conta ${Platform.OS === "ios" ? "Apple ID" : "Google Play"} na confirmação da compra. A subscrição renova-se automaticamente, salvo cancelamento pelo menos 24 horas antes do fim do período atual. Podes gerir ou cancelar nas definições da tua conta.`
                  : `ScoreBoard PRO (${billingCycle === "annual" ? "Annual" : "Monthly"}) auto-renewable subscription. Payment will be charged to your ${Platform.OS === "ios" ? "Apple ID" : "Google Play"} account at confirmation of purchase. Subscription automatically renews unless canceled at least 24 hours before the end of the current period. Manage or cancel anytime in account settings.`}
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
    maxWidth: 380,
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
  toggleWrap: {
    flexDirection: "row",
    backgroundColor: "#07080d",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    padding: 3,
    marginTop: 16,
  },
  toggleBtn: {
    flex: 1,
    height: 32,
    borderRadius: 7,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  toggleBtnActive: {
    backgroundColor: ScoreBoardTheme.surfaceContainerHigh,
  },
  toggleText: {
    fontSize: 12,
    fontWeight: "500",
    color: ScoreBoardTheme.textMuted,
  },
  toggleTextActive: {
    color: ScoreBoardTheme.onSurface,
    fontWeight: "600",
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
  priceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "center",
    gap: 6,
    marginTop: 16,
  },
  priceValue: {
    fontSize: 28,
    fontWeight: "700",
    color: ScoreBoardTheme.onSurface,
    fontVariant: ["tabular-nums"],
  },
  pricePeriod: {
    fontSize: 13,
    color: ScoreBoardTheme.textMuted,
  },
  featuresBox: {
    backgroundColor: "#0b0d14",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    padding: 12,
    gap: 8,
    marginTop: 14,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  featureText: {
    fontSize: 12,
    color: ScoreBoardTheme.onSurfaceVariant,
    flex: 1,
  },
  ctaBtn: {
    height: 44,
    borderRadius: 10,
    backgroundColor: ScoreBoardTheme.onSurface,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
  },
  ctaText: {
    fontSize: 13,
    fontWeight: "700",
    color: ScoreBoardTheme.surfaceContainerLowest,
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
});
