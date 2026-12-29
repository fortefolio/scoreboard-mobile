import React, { useMemo } from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { Ionicons } from "@expo/vector-icons";
import { ScoreBoardTheme } from "@/constants/theme";

const ALLOWED_ORIGINS = new Set([
  "https://skorbrd.com",
  "https://challenges.cloudflare.com",
]);
const MAX_TURNSTILE_TOKEN_LENGTH = 4096;

function isAllowedWebViewUrl(rawUrl: string): boolean {
  if (!rawUrl || rawUrl === "about:blank") return true;
  try {
    return ALLOWED_ORIGINS.has(new URL(rawUrl).origin);
  } catch {
    return false;
  }
}

interface TurnstileModalProps {
  visible: boolean;
  siteKey: string;
  onToken: (token: string) => void;
  onCancel: () => void;
}

export function TurnstileModal({ visible, siteKey, onToken, onCancel }: TurnstileModalProps) {
  const safeSiteKey = siteKey.replace(/[^a-zA-Z0-9_-]/g, "");

  const html = useMemo(
    () => `<!DOCTYPE html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #0d1117;
        font-family: -apple-system, BlinkMacSystemFont, sans-serif;
      }
    </style>
  </head>
  <body>
    <div
      class="cf-turnstile"
      data-sitekey="${safeSiteKey}"
      data-theme="dark"
      data-callback="onTurnstileSuccess"
      data-error-callback="onTurnstileError"
      data-expired-callback="onTurnstileExpired"
    ></div>
    <script>
      function send(payload) {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      }
      function onTurnstileSuccess(token) {
        send({ type: "token", token: token });
      }
      function onTurnstileError() {
        send({ type: "error" });
      }
      function onTurnstileExpired() {
        send({ type: "expired" });
      }
    </script>
  </body>
</html>`,
    [safeSiteKey]
  );

  const handleMessage = (event: WebViewMessageEvent) => {
    if (!isAllowedWebViewUrl(event.nativeEvent.url ?? "")) {
      return;
    }
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (
        data?.type === "token" &&
        typeof data.token === "string" &&
        data.token.length > 0 &&
        data.token.length <= MAX_TURNSTILE_TOKEN_LENGTH
      ) {
        onToken(data.token);
      }
    } catch {
      // Ignore malformed bridge messages
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>Verificação de Segurança</Text>
            <TouchableOpacity onPress={onCancel} style={styles.closeBtn}>
              <Ionicons name="close" size={18} color={ScoreBoardTheme.onSurface} />
            </TouchableOpacity>
          </View>
          <View style={styles.webviewContainer}>
            <WebView
              originWhitelist={[
                "https://skorbrd.com",
                "https://challenges.cloudflare.com",
                "about:blank",
              ]}
              onShouldStartLoadWithRequest={(req) => isAllowedWebViewUrl(req.url)}
              source={{ html, baseUrl: "https://skorbrd.com" }}
              onMessage={handleMessage}
              javaScriptEnabled
              domStorageEnabled
              startInLoadingState
              renderLoading={() => (
                <View style={styles.loadingOverlay}>
                  <ActivityIndicator color={ScoreBoardTheme.onSurface} />
                </View>
              )}
              style={styles.webview}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.75)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: "#0d1117",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: ScoreBoardTheme.borderSubtle,
  },
  title: {
    color: ScoreBoardTheme.onSurface,
    fontSize: 14,
    fontWeight: "600",
  },
  closeBtn: {
    padding: 4,
  },
  webviewContainer: {
    height: 140,
    backgroundColor: "#0d1117",
  },
  webview: {
    flex: 1,
    backgroundColor: "#0d1117",
  },
  loadingOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#0d1117",
  },
});
