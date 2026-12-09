import { describe, it, expect } from "vitest";
import { calculateStandings, type GroupMatch } from "./groups";

describe("mobile calculateStandings", () => {
  it("handles Futsal draws, 3/1/0 league points, and walkovers", () => {
    const matches: GroupMatch[] = [
      {
        group_label: "League",
        sport_type: "Futsal",
        status: "completed",
        participants: [{ name: "Team A" }, { name: "Team B" }],
        scores: { current: { home: 2, away: 2 } },
      },
      {
        group_label: "League",
        sport_type: "Futsal",
        status: "completed",
        participants: [{ name: "Team A" }, { name: "Team C" }],
        scores: { walkover: true, winner_index: 0 },
      },
    ];

    const rows = calculateStandings(matches);
    const byName = Object.fromEntries(rows.map((r) => [r.team_name, r]));

    expect(byName["Team A"]).toMatchObject({ played: 2, wins: 1, draws: 1, losses: 0, points: 4 });
    expect(byName["Team B"]).toMatchObject({ played: 1, wins: 0, draws: 1, losses: 0, points: 1 });
    expect(byName["Team C"]).toMatchObject({ played: 1, wins: 0, draws: 0, losses: 1, points: 0 });
  });
});
