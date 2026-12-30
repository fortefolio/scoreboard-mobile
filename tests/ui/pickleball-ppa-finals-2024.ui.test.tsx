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
 * 2024 CIBC PPA Tour Finals — Men's Singles Final
 * Hunter Johnson vs Connor Garnett: 11-6, 12-10 (2-0)
 */
const mockPickleballMatch = {
  id: "ppa-finals-2024-mens-singles-mob",
  sport_type: "Pickleball",
  court: "Championship Court — San Clemente",
  participants: [{ name: "Hunter Johnson" }, { name: "Connor Garnett" }],
  scores: {
    serving_index: null,
    current: { home: 0, away: 0 },
    volleyball: {
      sets: [],
      current_points: [0, 0],
      timeouts: { home: 2, away: 2 },
    },
  },
  tournaments: { name: "CIBC PPA Tour Finals 2024" },
};

describe("Mobile Pickleball UI Interaction Tests — 2024 PPA Tour Finals (Hunter Johnson vs Connor Garnett)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("handles toss coin selection, point scoring, timeout, and -1 correction", () => {
    render(<VolleyballScoreboard matchData={mockPickleballMatch} canEdit={true} />);

    fireEvent.click(screen.getAllByText("Hunter Johnson")[0]);
    expect(insertMock).toHaveBeenCalledWith(
      "match_events",
      expect.arrayContaining([
        expect.objectContaining({
          match_id: "ppa-finals-2024-mens-singles-mob",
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
