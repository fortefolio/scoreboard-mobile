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
 * 2024 Paris Olympics — Table Tennis Men's Singles Final
 * Fan Zhendong (CHN) vs Truls Möregårdh (SWE): 7-11, 11-9, 11-9, 11-8, 11-8 (4-1)
 */
const mockTableTennisMatch = {
  id: "olympics-2024-table-tennis-ms-final-mob",
  sport_type: "Table Tennis",
  court: "South Paris Arena 4 — Table 1",
  participants: [{ name: "Fan Zhendong" }, { name: "Truls Möregårdh" }],
  scores: {
    serving_index: null,
    current: { home: 0, away: 0 },
    volleyball: {
      sets: [],
      current_points: [0, 0],
      timeouts: { home: 1, away: 1 },
    },
  },
  tournaments: { name: "Paris 2024 Olympic Games — Table Tennis" },
};

describe("Mobile Table Tennis UI Interaction Tests — 2024 Olympics Final (Fan Zhendong vs Truls Möregårdh)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("handles toss coin selection, point scoring, timeout, and -1 correction", () => {
    render(<VolleyballScoreboard matchData={mockTableTennisMatch} canEdit={true} />);

    fireEvent.click(screen.getAllByText("Fan Zhendong")[0]);
    expect(insertMock).toHaveBeenCalledWith(
      "match_events",
      expect.arrayContaining([
        expect.objectContaining({
          match_id: "olympics-2024-table-tennis-ms-final-mob",
          event_data: { type: "toss_coin", winner_index: 0 },
        }),
      ])
    );

    const pointButtons = screen.getAllByText("Pt");
    fireEvent.click(pointButtons[0]);
    fireEvent.click(pointButtons[1]);
    expect(insertMock).toHaveBeenCalledWith(
      "match_events",
      expect.arrayContaining([
        expect.objectContaining({
          event_data: expect.objectContaining({ type: "point_won", side: "away" }),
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

    fireEvent.click(screen.getAllByText("-1")[1]);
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
