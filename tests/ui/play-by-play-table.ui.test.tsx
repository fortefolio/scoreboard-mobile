import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { PlayByPlayTable } from "../../src/components/match/PlayByPlayTable";

describe("PlayByPlayTable undo reconciliation & formatting", () => {
  it("removes undone Football goals when correct_goal follows a goal", () => {
    // Events are passed newest-first (matching Supabase created_at DESC order)
    const events = [
      {
        id: "e3",
        created_at: "2026-11-23T15:02:00Z",
        event_data: { type: "correct_goal", side: "home" },
      },
      {
        id: "e2",
        created_at: "2026-11-23T15:01:00Z",
        event_data: { type: "goal", side: "home", minute: 2 },
      },
      {
        id: "e1",
        created_at: "2026-11-23T15:00:00Z",
        event_data: { type: "goal", side: "away", minute: 1 },
      },
    ];

    render(
      <PlayByPlayTable
        events={events}
        teamAName="AAC"
        teamBName="AAV"
        emptyText="No events"
        formatFallback={(team) => `Goal by ${team}`}
      />
    );

    // Home goal at 2' was undone by e3, so only Away goal at 1' remains
    expect(screen.getByText("1'")).toBeInTheDocument();
    expect(screen.queryByText("2'")).not.toBeInTheDocument();
    expect(screen.getByText(/Goal by AAV/)).toBeInTheDocument();
    expect(screen.queryByText(/Goal by AAC/)).not.toBeInTheDocument();
  });

  it("formats negative point deltas without a leading plus sign", () => {
    const events = [
      {
        id: "e1",
        created_at: "2026-11-23T15:00:00Z",
        event_data: { type: "point_scored", side: "home", points: -1 },
      },
    ];

    render(
      <PlayByPlayTable
        events={events}
        teamAName="Lakers"
        teamBName="Warriors"
        emptyText="No events"
        formatFallback={(team) => `Point for ${team}`}
      />
    );

    expect(screen.getByText("-1")).toBeInTheDocument();
    expect(screen.queryByText("+-1")).not.toBeInTheDocument();
  });

  it("renders score_after on the right and normalizes legacy Portuguese point descriptions", () => {
    const events = [
      {
        id: "e2",
        created_at: "2026-11-23T15:01:00Z",
        event_data: { type: "point_won", scoring_side: 0, score_after: "14 - 7" },
      },
      {
        id: "e1",
        created_at: "2026-11-23T15:00:00Z",
        event_data: { type: "point_won", scoring_side: 0, description: "Ponto ganho por Apple" },
      },
    ];

    render(
      <PlayByPlayTable
        events={events}
        teamAName="Apple"
        teamBName="Google"
        emptyText="No events"
        formatFallback={(team) => `Point recorded for ${team}`}
      />
    );

    expect(screen.getByText("14 - 7")).toBeInTheDocument();
    expect(screen.getAllByText(/Point/)).toHaveLength(2);
    expect(screen.queryByText(/Point recorded for Apple/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Ponto ganho por Apple/)).not.toBeInTheDocument();
    expect(screen.queryByText(/15:01:00|15:00:00/)).not.toBeInTheDocument();
  });

  it("formats object score_after ({ home, away }) without throwing React child error", () => {
    render(
      <PlayByPlayTable
        events={[
          {
            id: "to-1",
            created_at: "2026-12-30T17:19:00Z",
            event_data: {
              type: "timeout",
              side: "home",
              score_after: { home: 12, away: 10 },
            },
          },
        ]}
        teamAName="Kairós"
        teamBName="Viana"
        emptyText="No events"
        formatFallback={(team) => team}
      />
    );

    expect(screen.getByText("12 - 10")).toBeInTheDocument();
    expect(screen.getByText(/Timeout/)).toBeInTheDocument();
  });

  it("renders Football timeline events newest-first", () => {
    const events = [
      {
        id: "e3",
        created_at: "2026-12-21T18:04:00Z",
        event_data: { type: "card", card: "red", side: "away", minute: 64 },
      },
      {
        id: "e2",
        created_at: "2026-12-21T17:46:00Z",
        event_data: { type: "goal", side: "away", minute: 46, scorer_name: "Individuo" },
      },
      {
        id: "e1",
        created_at: "2026-12-21T17:13:00Z",
        event_data: { type: "goal", side: "home", minute: 13, scorer_name: "Jogador" },
      },
    ];

    render(
      <PlayByPlayTable
        events={events}
        teamAName="Football Club"
        teamBName="Clube de Futebol"
        emptyText="No events"
        formatFallback={(team) => `Goal by ${team}`}
      />
    );

    const minute64 = screen.getByText("64'");
    const minute46 = screen.getByText("46'");
    const minute13 = screen.getByText("13'");
    expect(minute64.compareDocumentPosition(minute46) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(minute46.compareDocumentPosition(minute13) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
