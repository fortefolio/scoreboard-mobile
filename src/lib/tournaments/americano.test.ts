import { describe, it, expect } from "vitest";
import { computeIndividualStandings } from "./americano";

describe("computeIndividualStandings (Mobile)", () => {
  const players = [
    { id: "p1", name: "João" },
    { id: "p2", name: "Pedro" },
    { id: "p3", name: "Tiago" },
    { id: "p4", name: "André" },
  ];

  it("ranks players by total points, point diff, and wins", () => {
    const matches = [
      {
        status: "completed",
        participants: [
          { name: "João / Pedro", players: ["João", "Pedro"], player_ids: ["p1", "p2"] },
          { name: "Tiago / André", players: ["Tiago", "André"], player_ids: ["p3", "p4"] },
        ],
        scores: { current: { home: 16, away: 8 } },
      },
    ];

    const standings = computeIndividualStandings(players, matches);
    expect(standings.slice(0, 2).map((s) => s.points)).toEqual([16, 16]);
    expect(standings.slice(2, 4).map((s) => s.points)).toEqual([8, 8]);
  });
});
