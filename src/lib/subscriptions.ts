import { Alert } from "react-native";
import { supabase } from "@/lib/supabase/client";

/**
 * Neutral Pro-plan gate alert compliant with App Store Review Guidelines 3.1.1
 * (avoids external purchase links or steering language).
 */
export function showProRequiredAlert(isPt: boolean) {
  Alert.alert(
    isPt ? "Plano PRO Necessário" : "PRO Plan Required",
    isPt
      ? "A criação de torneios é exclusiva para contas com plano PRO. Pode resgatar um código promocional no seu Perfil."
      : "Tournament creation is exclusive to PRO accounts. You can redeem a club voucher code in your Profile.",
    [{ text: "OK" }]
  );
}

export async function fetchUserSubscriptionTier(userId: string): Promise<string> {
  const { data } = await supabase
    .from("users")
    .select("subscription_tier")
    .eq("id", userId)
    .maybeSingle();

  return data?.subscription_tier || "free";
}

export async function redeemPromoVoucher(
  code: string
): Promise<{ success: boolean; message?: string; error?: string }> {
  const trimmed = code.trim();
  if (!trimmed) {
    return { success: false, error: "EMPTY_CODE", message: "Please enter a voucher code." };
  }

  const { data, error } = await supabase.rpc("redeem_voucher", {
    code_input: trimmed,
  });

  if (error) {
    return { success: false, error: error.code, message: error.message };
  }

  const result = (data ?? {}) as { success?: boolean; message?: string; error?: string };
  return {
    success: Boolean(result.success),
    message: result.message,
    error: result.error,
  };
}
