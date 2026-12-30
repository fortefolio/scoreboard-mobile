import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { LanguageProvider } from "@/lib/i18n";
import RefereeScoreboardScreen from "../../src/app/match/[id]/scoreboard";

const mockBack = vi.fn();

vi.mock("expo-router", () => ({
  useRouter: () => ({ back: mockBack, push: vi.fn() }),
  useLocalSearchParams: () => ({ id: "match-sb-1" }),
}));

vi.mock("expo-keep-awake", () => ({
  useKeepAwake: vi.fn(),
}));

vi.mock("expo-screen-orientation", () => ({
  OrientationLock: { LANDSCAPE: "LANDSCAPE", PORTRAIT_UP: "PORTRAIT_UP" },
  lockAsync: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/offline/offlineQueue", () => ({
  initOfflineNetworkSync: vi.fn(() => vi.fn()),
}));

vi.mock("@/components/OfflineSyncBadge", () => ({
  OfflineSyncBadge: () => null,
}));

vi.mock("@/components/AuthProvider", () => ({
  useAuth: () => ({
    user: { id: "org-1", email: "org@scoreboard.dev" },
  }),
}));

let mockMatchData: any = null;
let mockMatchError: any = null;

vi.mock("@/lib/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      if (table === "matches") {
        return {
          select: () => ({
            eq: () => ({
              single: () =>
                Promise.resolve({ data: mockMatchData, error: mockMatchError }),
            }),
          }),
          update: () => ({
            eq: () => Promise.resolve({ error: null }),
          }),
          insert: () => Promise.resolve({ error: null }),
        };
      }
      if (table === "users") {
        return {
          select: () => ({
            eq: () => ({
              single: () =>
                Promise.resolve({
                  data: { subscription_tier: "pro" },
                  error: null,
                }),
            }),
          }),
        };
      }
      return {
        insert: () => Promise.resolve({ error: null }),
        update: () => ({ eq: () => Promise.resolve({ error: null }) }),
      };
    },
    channel: () => {
      const ch: any = {
        on: () => ch,
        subscribe: vi.fn(() => ch),
      };
      return ch;
    },
    removeChannel: vi.fn(),
  },
}));

const renderScreen = () =>
  render(
    <LanguageProvider>
      <RefereeScoreboardScreen />
    </LanguageProvider>
  );

describe("RefereeScoreboardScreen — loading to live console transitions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMatchData = null;
    mockMatchError = null;
  });

  it("opens a Football match cleanly from loading state without hook errors", async () => {
    mockMatchData = {
      id: "match-sb-1",
      organizer_id: "org-1",
      sport_type: "Football",
      status: "scheduled",
      participants: [{ name: "SL Benfica" }, { name: "Sporting CP" }],
      scores: {
        current: { home: 0, away: 0 },
        goals: [0, 0],
        football: {
          goals: [0, 0],
          period: "1ª Parte",
          elapsed_seconds: 0,
          is_clock_running: false,
          stoppage_minutes: 0,
          yellow_cards: { home: 0, away: 0 },
          red_cards: { home: 0, away: 0 },
          corners: { home: 0, away: 0 },
          fouls: { home: 0, away: 0 },
        },
      },
      settings: {},
    };

    renderScreen();

    await waitFor(() => {
      expect(screen.getByTestId("scoreboard-back-btn")).toBeInTheDocument();
      expect(screen.getAllByText("SL Benfica").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Sporting CP").length).toBeGreaterThan(0);
    });
  });

  it("opens a Basketball match cleanly from loading state without hook errors", async () => {
    mockMatchData = {
      id: "match-sb-1",
      organizer_id: "org-1",
      sport_type: "Basketball",
      status: "ongoing",
      participants: [{ name: "SL Benfica" }, { name: "FC Porto" }],
      scores: {
        current: { home: 12, away: 10 },
        basketball: {
          period: "Q1",
          quarter_seconds: 480,
          is_clock_running: false,
          fouls: { home: 1, away: 2 },
          timeouts: { home: 3, away: 3 },
        },
      },
      settings: {},
    };

    renderScreen();

    await waitFor(() => {
      expect(screen.getByTestId("scoreboard-back-btn")).toBeInTheDocument();
      expect(screen.getAllByText("SL Benfica").length).toBeGreaterThan(0);
      expect(screen.getAllByText("FC Porto").length).toBeGreaterThan(0);
    });
  });

  it("opens a Volleyball match cleanly from loading state without hook errors", async () => {
    mockMatchData = {
      id: "match-sb-1",
      organizer_id: "org-1",
      sport_type: "Volleyball",
      status: "ongoing",
      participants: [{ name: "Clube Kairós" }, { name: "VC Viana" }],
      scores: {
        serving_index: 0,
        current: { home: 5, away: 4 },
        volleyball: {
          sets: [],
          current_points: [5, 4],
          timeouts: { home: 2, away: 2 },
        },
      },
      settings: {},
    };

    renderScreen();

    await waitFor(() => {
      expect(screen.getByTestId("scoreboard-back-btn")).toBeInTheDocument();
      expect(screen.getAllByText("Clube Kairós").length).toBeGreaterThan(0);
      expect(screen.getAllByText("VC Viana").length).toBeGreaterThan(0);
    });
  });

  it("opens a Tennis match cleanly from loading state without hook errors", async () => {
    mockMatchData = {
      id: "match-sb-1",
      organizer_id: "org-1",
      sport_type: "Tennis",
      status: "ongoing",
      participants: [{ name: "Alcaraz" }, { name: "Djokovic" }],
      scores: {
        serving_index: 0,
        tennis: {
          sets: [],
          games: [0, 0],
          points: [0, 0],
          tiebreak: false,
        },
      },
      settings: {},
    };

    renderScreen();

    await waitFor(() => {
      expect(screen.getByTestId("scoreboard-back-btn")).toBeInTheDocument();
      expect(screen.getAllByText("Alcaraz").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Djokovic").length).toBeGreaterThan(0);
    });
  });

  it("renders the not-found state cleanly when the match cannot be loaded", async () => {
    mockMatchError = { message: "Not found" };

    renderScreen();

    await waitFor(() => {
      expect(screen.getByText(/not found|não encontrado/i)).toBeInTheDocument();
    });
  });
});
