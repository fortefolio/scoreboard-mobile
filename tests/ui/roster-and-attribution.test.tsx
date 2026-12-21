import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { RosterModal } from "../../src/components/RosterModal";
import {
  ScoreAttributionBar,
  SubstitutionModal,
} from "../../src/components/scoreboard/ScoreAttributionBar";
import { PlayByPlayTable } from "../../src/components/match/PlayByPlayTable";

const rpcMock = vi.fn();

vi.mock("@/lib/supabase/client", () => ({
  supabase: {
    rpc: (...args: any[]) => rpcMock(...args),
  },
}));

describe("Mobile RosterModal, ScoreAttributionBar, SubstitutionModal & PlayByPlayTable", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rpcMock.mockResolvedValue({ error: null });
  });

  it("RosterModal parses bulk players and saves via update_match_rosters", async () => {
    const onSaved = vi.fn();
    const onClose = vi.fn();

    render(
      <RosterModal
        visible={true}
        onClose={onClose}
        matchId="m-1"
        teamNames={["Benfica", "Braga"]}
        initialRosters={[[], []]}
        onSaved={onSaved}
      />
    );

    fireEvent.change(screen.getByPlaceholderText(/10 Lionel/i), {
      target: { value: "10 Rafa\n9 Arthur" },
    });
    fireEvent.click(screen.getByText(/Guardar Plantel|Save Roster/i));

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith("update_match_rosters", {
        p_match_id: "m-1",
        p_team_index: 0,
        p_players: [
          { id: "10-rafa", name: "Rafa", number: 10 },
          { id: "9-arthur", name: "Arthur", number: 9 },
        ],
      });
      expect(onSaved).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("ScoreAttributionBar records scorer and assist via update_match_event_attribution", async () => {
    const onDismiss = vi.fn();

    render(
      <ScoreAttributionBar
        matchId="m-1"
        sportType="Football"
        pending={{
          idempotencyKey: "k-1",
          side: "home",
          label: "GOAL (Benfica)",
        }}
        players={[
          { id: "10-rafa", name: "Rafa", number: 10 },
          { id: "9-arthur", name: "Arthur", number: 9 },
        ]}
        onDismiss={onDismiss}
      />
    );

    fireEvent.click(screen.getByText("#10 Rafa"));
    fireEvent.click(screen.getByText("#9 Arthur"));

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith("update_match_event_attribution", {
        p_match_id: "m-1",
        p_idempotency_key: "k-1",
        p_attribution: {
          scorer_name: "Rafa",
          assist_name: "Arthur",
        },
      });
      expect(onDismiss).toHaveBeenCalled();
    });
  });

  it("SubstitutionModal submits playerOut and playerIn", () => {
    const onSubmit = vi.fn();
    const onClose = vi.fn();

    render(
      <SubstitutionModal
        visible={true}
        onClose={onClose}
        teamNames={["Benfica", "Braga"]}
        rosters={[
          [
            { id: "10-rafa", name: "Rafa", number: 10, role: "starter" },
            { id: "7-neres", name: "Neres", number: 7, role: "sub" },
          ],
          [],
        ]}
        onSubmit={onSubmit}
      />
    );

    fireEvent.click(screen.getByText("#10 Rafa"));
    fireEvent.click(screen.getByText("#7 Neres"));
    fireEvent.click(screen.getByText(/^Registar Sub$|^Log Sub$/i));

    expect(onSubmit).toHaveBeenCalledWith("home", "Rafa", "Neres");
    expect(onClose).toHaveBeenCalled();
  });

  it("PlayByPlayTable renders scorer, assist, card, and substitution events", () => {
    render(
      <PlayByPlayTable
        teamAName="Benfica"
        teamBName="Braga"
        events={[
          {
            id: "e1",
            created_at: new Date().toISOString(),
            event_data: {
              type: "goal",
              side: "home",
              minute: 12,
              scorer_name: "Rafa",
              assist_name: "Arthur",
            },
          },
          {
            id: "e2",
            created_at: new Date().toISOString(),
            event_data: {
              type: "card",
              card: "yellow",
              side: "away",
              minute: 25,
            },
          },
          {
            id: "e3",
            created_at: new Date().toISOString(),
            event_data: {
              type: "substitution",
              side: "home",
              minute: 60,
              player_in: "Neres",
              player_out: "Rafa",
            },
          },
        ]}
        emptyText="No events"
        formatFallback={(team) => team}
      />
    );

    expect(screen.getByText((_, node) => node?.getAttribute("dir") === "auto" && node?.textContent === "Benfica · Rafa (ast. Arthur)")).toBeTruthy();
    expect(screen.getByText((_, node) => node?.getAttribute("dir") === "auto" && node?.textContent === "Braga · Yellow Card")).toBeTruthy();
    expect(screen.getByText((_, node) => node?.getAttribute("dir") === "auto" && node?.textContent === "Benfica · SUB ↑ Neres ↓ Rafa")).toBeTruthy();
  });
});
