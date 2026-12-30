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
 * 2024 Paris Olympics — Beach Volleyball Men's Gold Medal Match
 * Åhman / Hellvig (SWE) vs Ehlers / Wickler (GER): 21-10, 21-13 (2-0)
 */
const mockBeachVolleyballMatch = {
  id: "olympics-2024-beach-volleyball-final-mob",
  sport_type: "Beach Volleyball",
  court: "Eiffel Tower Stadium — Champ de Mars",
  participants: [{ name: "Åhman / Hellvig" }, { name: "Ehlers / Wickler" }],
  scores: {
    serving_index: null,
    current: { home: 0, away: 0 },
    volleyball: {
      sets: [],
      current_points: [0, 0],
      timeouts: { home: 1, away: 1 },
    },
  },
  tournaments: { name: "Paris 2024 Olympic Games — Beach Volleyball" },
};

describe("Mobile Beach Volleyball UI Interaction Tests — 2024 Olympics Final (Åhman/Hellvig vs Ehlers/Wickler)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("handles toss coin selection and rally scoring with timeout and -1 undo", () => {
    render(<VolleyballScoreboard matchData={mockBeachVolleyballMatch} canEdit={true} />);

    fireEvent.click(screen.getAllByText("Åhman / Hellvig")[0]);
    expect(insertMock).toHaveBeenCalledWith(
      "match_events",
      expect.arrayContaining([
        expect.objectContaining({
          match_id: "olympics-2024-beach-volleyball-final-mob",
          event_data: { type: "toss_coin", winner_index: 0 },
        }),
      ])
    );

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

    fireEvent.click(screen.getByTestId("btn-timeout-home"));
    expect(insertMock).toHaveBeenCalledWith(
      "match_events",
      expect.arrayContaining([
        expect.objectContaining({
          event_data: expect.objectContaining({ type: "timeout", side: "home" }),
        }),
      ])
    );

    fireEvent.click(screen.getAllByText("-1")[0]);
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        scores: expect.objectContaining({
          volleyball: expect.objectContaining({
            current_points: [0, 0],
          }),
        }),
      })
    );
  });
});
