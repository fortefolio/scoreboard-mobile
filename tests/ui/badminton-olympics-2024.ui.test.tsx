import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { VolleyballScoreboard } from "@/components/scoreboards/VolleyballScoreboard";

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
 * 2024 Paris Olympics — Badminton Men's Singles Final
 * Viktor Axelsen (DEN) vs Kunlavut Vitidsarn (THA): 21-11, 21-11 (2-0)
 */
const mockBadmintonMatch = {
  id: "olympics-2024-badminton-ms-final-mob",
  sport_type: "Badminton",
  court: "Porte de La Chapelle Arena — Court 1",
  participants: [{ name: "Viktor Axelsen" }, { name: "Kunlavut Vitidsarn" }],
  scores: {
    serving_index: null,
    current: { home: 0, away: 0 },
    volleyball: {
      sets: [],
      current_points: [0, 0],
      timeouts: { home: 2, away: 2 },
    },
  },
  tournaments: { name: "Paris 2024 Olympic Games — Badminton" },
};

describe("Mobile Badminton UI Interaction Tests — 2024 Olympics Final (Axelsen vs Vitidsarn)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("handles toss coin selection for Viktor Axelsen", () => {
    render(<VolleyballScoreboard matchData={mockBadmintonMatch} canEdit={true} />);

    expect(screen.getByText("QUEM EFETUA O PRIMEIRO SERVIÇO?")).toBeInTheDocument();
    fireEvent.click(screen.getAllByText("Viktor Axelsen")[0]);

    expect(insertMock).toHaveBeenCalledWith(
      "match_events",
      expect.arrayContaining([
        expect.objectContaining({
          match_id: "olympics-2024-badminton-ms-final-mob",
          event_data: { type: "toss_coin", winner_index: 0 },
        }),
      ])
    );
  });

  it("handles point scoring, side-out rotation, -1 correction, and timeout", () => {
    const matchInProgress = {
      ...mockBadmintonMatch,
      scores: { ...mockBadmintonMatch.scores, serving_index: 0 },
    };

    render(<VolleyballScoreboard matchData={matchInProgress} canEdit={true} />);

    const pointButtons = screen.getAllByText("Pt");
    fireEvent.click(pointButtons[0]);
    expect(insertMock).toHaveBeenCalledWith(
      "match_events",
      expect.arrayContaining([
        expect.objectContaining({
          event_data: expect.objectContaining({ type: "point_won", side: "home" }),
        }),
      ])
    );

    // Side-out point for away
    fireEvent.click(pointButtons[1]);
    expect(screen.getByText("A SERVIR")).toBeInTheDocument();

    // Timeout (mirrors Eagles vs Hawks crash path)
    fireEvent.click(screen.getByTestId("btn-timeout-home"));
    expect(insertMock).toHaveBeenCalledWith(
      "match_events",
      expect.arrayContaining([
        expect.objectContaining({
          event_data: expect.objectContaining({ type: "timeout", side: "home" }),
        }),
      ])
    );

    // Undo away point (-1)
    const undoButtons = screen.getAllByText("-1");
    fireEvent.click(undoButtons[1]);
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        scores: expect.objectContaining({
          volleyball: expect.objectContaining({
            current_points: [1, 0],
          }),
        }),
      })
    );
  });
});
