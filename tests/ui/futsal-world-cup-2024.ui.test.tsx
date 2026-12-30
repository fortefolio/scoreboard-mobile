import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { FootballScoreboard } from "@/components/scoreboards/FootballScoreboard";

const insertMock = vi.fn().mockResolvedValue({ error: null });
const updateMock = vi.fn().mockReturnValue({
  eq: vi.fn().mockResolvedValue({ error: null }),
});

vi.mock("@/lib/supabase/client", () => ({
  supabase: {
    from: (table: string) => ({
      insert: (payload: any) => insertMock(table, payload),
      update: (payload: any) => updateMock(payload),
    }),
  },
}));

/**
 * 2024 FIFA Futsal World Cup Final (Humo Arena, Tashkent — 6 Oct 2024)
 * Brazil 2 - 1 Argentina
 */
const mockFutsalFinalMatch = {
  id: "fifa-futsal-wc-2024-final-mob",
  sport_type: "Futsal",
  court: "Humo Arena — Tashkent",
  settings: { half_minutes: 20 },
  participants: [{ name: "Brazil" }, { name: "Argentina" }],
  scores: {
    goals: [0, 0],
    football: {
      goals: [0, 0],
      period: "1ª Parte",
      elapsed_seconds: 300, // 5:00 elapsed -> 15:00 remaining in 20m half
      stoppage_minutes: 0,
      is_clock_running: false,
      yellow_cards: { home: 0, away: 0 },
      red_cards: { home: 0, away: 0 },
      corners: { home: 0, away: 0 },
      fouls: { home: 0, away: 0 },
    },
  },
  tournaments: { name: "FIFA Futsal World Cup 2024" },
};

describe("Mobile Futsal UI Interaction Tests — 2024 FIFA Futsal World Cup Final (Brazil 2-1 Argentina)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders Futsal teams and elapsed clock for 20-minute half", () => {
    render(<FootballScoreboard matchData={mockFutsalFinalMatch} canEdit={true} />);

    expect(screen.getAllByText("Brazil")[0]).toBeInTheDocument();
    expect(screen.getAllByText("Argentina")[0]).toBeInTheDocument();
    expect(screen.getByText("05:00")).toBeInTheDocument();
  });

  it("replays Brazil 2-1 Argentina goals, -1 undo correction, and foul tracking", () => {
    render(<FootballScoreboard matchData={mockFutsalFinalMatch} canEdit={true} />);

    const goalBtns = screen.getAllByText("Golo");
    const undoBtns = screen.getAllByText("-1");

    // 1-0 Brazil
    fireEvent.click(goalBtns[0]);
    expect(insertMock).toHaveBeenCalledWith(
      "match_events",
      expect.arrayContaining([
        expect.objectContaining({
          match_id: "fifa-futsal-wc-2024-final-mob",
          event_data: expect.objectContaining({ type: "goal", side: "home" }),
        }),
      ])
    );

    // 2-0 Brazil
    fireEvent.click(goalBtns[0]);
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        scores: expect.objectContaining({
          football: expect.objectContaining({ goals: [2, 0] }),
        }),
      })
    );

    // Undo to 1-0 and re-score to 2-0
    fireEvent.click(undoBtns[0]);
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        scores: expect.objectContaining({
          football: expect.objectContaining({ goals: [1, 0] }),
        }),
      })
    );
    fireEvent.click(goalBtns[0]);

    // 2-1 Argentina
    fireEvent.click(goalBtns[1]);
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        scores: expect.objectContaining({
          football: expect.objectContaining({ goals: [2, 1] }),
        }),
      })
    );

    // Foul (+F)
    const foulBtns = screen.getAllByText("+F");
    fireEvent.click(foulBtns[0]);
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        scores: expect.objectContaining({
          football: expect.objectContaining({ fouls: { home: 1, away: 0 } }),
        }),
      })
    );
  });
});
