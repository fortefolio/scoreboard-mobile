import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { LanguageProvider } from "@/lib/i18n";
import ProfileScreen from "../../src/app/(tabs)/profile";

// Mock router
const mockPush = vi.fn();
vi.mock("expo-router", () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

// Mock Auth
const mockUser = {
  id: "mobile-user-123",
  email: "mobileplayer@scoreboard.app",
};

const mockSignOut = vi.fn();
vi.mock("@/components/AuthProvider", () => ({
  useAuth: () => ({
    user: mockUser,
    signOut: mockSignOut,
  }),
}));

// Mock Supabase
const mockRpc = vi.fn();
const mockUpdate = vi.fn().mockReturnValue({
  eq: vi.fn().mockResolvedValue({ error: null }),
});

const defaultProfileResponse = {
  data: {
    username: "padelpro",
    display_name: "Padel Pro",
    subscription_tier: "pro",
    preferences: {
      language: "en",
      default_sport: "padel",
      haptics_enabled: true,
      sound_enabled: true,
    },
  },
  error: null,
};

const mockMaybeSingle = vi.fn().mockResolvedValue(defaultProfileResponse);

vi.mock("@/lib/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: () => mockMaybeSingle(),
        }),
      }),
      update: (payload: any) => mockUpdate(payload),
    }),
    rpc: (name: string, params: any) => mockRpc(name, params),
    auth: {
      updateUser: vi.fn().mockResolvedValue({ data: {}, error: null }),
      signInWithPassword: vi.fn().mockResolvedValue({ data: {}, error: null }),
    },
    channel: () => ({
      on: () => ({
        subscribe: () => ({}),
      }),
    }),
    removeChannel: vi.fn(),
  },
}));

describe("Mobile Profile & Settings Screen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMaybeSingle.mockResolvedValue(defaultProfileResponse);
  });

  it("renders user information and settings sections correctly", async () => {
    render(
      <LanguageProvider>
        <ProfileScreen />
      </LanguageProvider>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue(/Padel Pro/i)).toBeInTheDocument();
      expect(screen.getByText(/PRO\s*·\s*MANUAL|PRO PLAN/i)).toBeInTheDocument();
      expect(
        screen.getAllByText(/Profile & Identity|Perfil & Identidade/i).length
      ).toBeGreaterThan(0);
      expect(screen.getAllByText(/Preferences|Preferências/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Security|Segurança/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Danger|Perigo/i).length).toBeGreaterThan(0);
    });
  });

  it("switches language between English and Portuguese", async () => {
    render(
      <LanguageProvider>
        <ProfileScreen />
      </LanguageProvider>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue(/Padel Pro/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText(/^Preferences$|^Preferências$/));

    // Click the EN language toggle pill
    const enButtons = screen.getAllByText("EN");
    fireEvent.click(enButtons[enButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByText(/^Display Language$/i)).toBeInTheDocument();
    });

    // Click the PT language toggle pill
    const ptButtons = screen.getAllByText("PT");
    fireEvent.click(ptButtons[ptButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByText(/^Idioma/i)).toBeInTheDocument();
    });
  });

  it("triggers GDPR Data Portability export when requested", async () => {
    mockRpc.mockResolvedValueOnce({
      data: {
        profile: { id: "mobile-user-123", username: "padelpro" },
        matches: [],
        tournaments: [],
      },
      error: null,
    });

    render(
      <LanguageProvider>
        <ProfileScreen />
      </LanguageProvider>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue(/Padel Pro/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText(/^Preferences$|^Preferências$/));

    // Switch to EN first
    const enButtons = screen.getAllByText("EN");
    fireEvent.click(enButtons[enButtons.length - 1]);

    // Open Security tab where GDPR export lives
    fireEvent.click(screen.getByText(/^Security & Credentials$|^Segurança & Credenciais$/));

    await waitFor(() => {
      expect(screen.getByText(/Download My Data \(JSON\)/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText(/Download My Data \(JSON\)/i));

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith("export_user_data", undefined);
    });
  });

  it("renders notification preferences and saves generic & sport-specific settings", async () => {
    render(
      <LanguageProvider>
        <ProfileScreen />
      </LanguageProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Notifications|Notificações/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText(/Notifications|Notificações/i));

    await waitFor(() => {
      expect(screen.getByTestId("notification-settings-section")).toBeInTheDocument();
    });

    // Expand Tennis accordion (all sports start collapsed & enabled by default)
    fireEvent.click(screen.getByTestId("notif-accordion-tennis"));
    const tennisEnabledEl = await screen.findByTestId("notif-switch-tennis-enabled");
    const tennisEnabledInput = tennisEnabledEl.querySelector("input");
    expect(tennisEnabledInput?.checked ?? true).toBe(true);

    const tennisGamesEl = screen.getByTestId("notif-switch-tennis-games");
    const tennisGamesInput = tennisGamesEl.querySelector("input");
    fireEvent.click(tennisGamesInput || tennisGamesEl);

    // Save preferences
    fireEvent.click(screen.getByTestId("save-notif-prefs-btn"));

    await waitFor(() => {
      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          preferences: expect.objectContaining({
            notifications: expect.objectContaining({
              enabled: true,
              umpire_invited: true,
              match_started: true,
              match_ended: true,
              by_sport: expect.objectContaining({
                tennis: { enabled: true, sets: true, games: true },
                padel: { enabled: true, sets: true, games: false },
                badminton: { enabled: true, sets: true, points: false },
                futsal: { enabled: true, goals: true, cards: true },
              }),
            }),
          }),
        })
      );
    });
  });

  it("falls back to basic user columns and still shows username if display_name/preferences SELECT fails", async () => {
    mockMaybeSingle
      .mockImplementationOnce(() =>
        Promise.resolve({
          data: null,
          error: { message: "permission denied for table users" },
        })
      )
      .mockImplementationOnce(() =>
        Promise.resolve({
          data: { username: "gjoforte_2a210", subscription_tier: "free" },
          error: null,
        })
      );

    render(
      <LanguageProvider>
        <ProfileScreen />
      </LanguageProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByDisplayValue("gjoforte_2a210").length).toBeGreaterThan(0);
    });
  });

  it("shows Sign Out only on Profile tab and does not render static System Operational pill", async () => {
    render(
      <LanguageProvider>
        <ProfileScreen />
      </LanguageProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Sign Out|Terminar Sessão/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/System Operational|Sistema Operacional/i)).toBeNull();

    fireEvent.click(screen.getByText(/^Preferences$|^Preferências$/));

    await waitFor(() => {
      expect(screen.queryByText(/Sign Out|Terminar Sessão/i)).toBeNull();
    });
    expect(screen.queryByText(/ScoreBoard Dark/i)).toBeNull();
    expect(screen.queryByText(/Expo SDK/i)).toBeNull();
  });

  it("shows Upgrade to ScoreBoard PRO button for Free users even when inline IAP offerings are empty", async () => {
    mockMaybeSingle.mockResolvedValue({
      data: {
        username: "freeuser",
        display_name: "Free User",
        subscription_tier: "free",
        preferences: { language: "en" },
      },
      error: null,
    });

    render(
      <LanguageProvider>
        <ProfileScreen />
      </LanguageProvider>
    );

    const upgradeBtn = await screen.findByTestId("upgrade-to-pro-btn");
    expect(upgradeBtn).toBeInTheDocument();
  });

  it("renders Settings tabs pinned above the vertical ScrollView", () => {
    const fs = require("node:fs");
    const path = require("node:path");
    const source = fs.readFileSync(
      path.resolve(__dirname, "../../src/app/(tabs)/profile.tsx"),
      "utf8"
    );
    const tabsIndex = source.indexOf("style={styles.tabsBar}");
    const verticalScrollIndex = source.indexOf("<ScrollView contentContainerStyle={styles.content}>");
    expect(tabsIndex).toBeGreaterThan(-1);
    expect(verticalScrollIndex).toBeGreaterThan(-1);
    expect(tabsIndex).toBeLessThan(verticalScrollIndex);
  });
});
