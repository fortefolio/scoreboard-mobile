import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { Alert } from "react-native";
import { RosterModal } from "../../src/components/RosterModal";
import {
  EventAttributionModal,
  ScoreAttributionBar,
  SubstitutionModal,
} from "../../src/components/scoreboard/ScoreAttributionBar";
import { PlayByPlayTable } from "../../src/components/match/PlayByPlayTable";

const rpcMock = vi.fn();
const getDocumentAsyncMock = vi.fn();

vi.mock("expo-document-picker", () => ({
  getDocumentAsync: (...args: any[]) => getDocumentAsyncMock(...args),
}));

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

  it("EventAttributionModal shows an Alert and stays open when saving attribution fails", async () => {
    const alertSpy = vi.spyOn(Alert, "alert");
    const onClose = vi.fn();
    const onSaved = vi.fn();
    rpcMock.mockResolvedValueOnce({ error: { message: "Attribution RPC failed" } });

    render(
      <EventAttributionModal
        visible={true}
        onClose={onClose}
        matchId="m-1"
        sportType="Football"
        event={{
          id: "e-1",
          side: "home",
          minute: 17,
        }}
        teamName="Benfica"
        players={[{ id: "10-prestiani", name: "Prestiani", number: 10 }]}
        onSaved={onSaved}
      />
    );

    fireEvent.click(screen.getAllByText("#10 Prestiani")[0]);
    fireEvent.click(screen.getByText(/^Guardar$|^Save$/i));

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalled();
      expect(onSaved).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  it("PlayByPlayTable hides internal clock_toggle and control events instead of showing Point", () => {
    render(
      <PlayByPlayTable
        teamAName="Benfica"
        teamBName="Sporting"
        events={[
          {
            id: "e-goal",
            created_at: new Date().toISOString(),
            event_data: {
              type: "goal",
              side: "away",
              minute: 1,
              scorer_name: "Zalazar",
            },
          },
          {
            id: "e-clock",
            created_at: new Date().toISOString(),
            event_data: {
              type: "clock_toggle",
              is_running: true,
              elapsed_seconds: 0,
            },
          },
        ]}
        emptyText="No events"
        formatFallback={(team) => `Point recorded for ${team}`}
      />
    );

    expect(screen.getByText((_, node) => node?.getAttribute("dir") === "auto" && node?.textContent === "Sporting · Zalazar")).toBeTruthy();
    expect(screen.queryByText(/Benfica · Point/i)).toBeNull();
  });

  it("RosterModal saves both teams when both tabs are edited before hitting Save", async () => {
    const onSaved = vi.fn();
    const onClose = vi.fn();

    render(
      <RosterModal
        visible={true}
        onClose={onClose}
        matchId="m-both"
        teamNames={["Benfica", "Sporting"]}
        initialRosters={[[], []]}
        onSaved={onSaved}
      />
    );

    fireEvent.change(screen.getByPlaceholderText(/10 Lionel/i), {
      target: { value: "14 Pavlidis" },
    });
    fireEvent.click(screen.getByText("Sporting"));
    fireEvent.change(screen.getByPlaceholderText(/10 Lionel/i), {
      target: { value: "17 Zalazar" },
    });
    fireEvent.click(screen.getByText(/Guardar Plantel|Save Roster/i));

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith("update_match_rosters", {
        p_match_id: "m-both",
        p_team_index: 0,
        p_players: [{ id: "14-pavlidis", name: "Pavlidis", number: 14 }],
      });
      expect(rpcMock).toHaveBeenCalledWith("update_match_rosters", {
        p_match_id: "m-both",
        p_team_index: 1,
        p_players: [{ id: "17-zalazar", name: "Zalazar", number: 17 }],
      });
      expect(onSaved).toHaveBeenCalledTimes(2);
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("SubstitutionModal hides players already subbed out or in when unavailablePlayers is provided", () => {
    render(
      <SubstitutionModal
        visible={true}
        onClose={vi.fn()}
        teamNames={["Benfica", "Sporting"]}
        rosters={[
          [
            { id: "14-pavlidis", name: "Pavlidis", number: 14, role: "starter" },
            { id: "8-aursnes", name: "Aursnes", number: 8, role: "starter" },
            { id: "9-duran", name: "Duran", number: 9, role: "sub" },
            { id: "10-sudakov", name: "Sudakov", number: 10, role: "sub" },
          ],
          [],
        ]}
        unavailablePlayers={{ home: ["Pavlidis", "Duran"], away: [] }}
        onSubmit={vi.fn()}
      />
    );

    // Step 1: Out (starters) — Pavlidis is already subbed out, Aursnes remains
    expect(screen.queryByText("#14 Pavlidis")).toBeNull();
    expect(screen.getByText("#8 Aursnes")).toBeTruthy();

    // Advance to Step 2: In (subs) — Duran is already subbed in, Sudakov remains
    fireEvent.click(screen.getByText("#8 Aursnes"));
    expect(screen.queryByText("#9 Duran")).toBeNull();
    expect(screen.getByText("#10 Sudakov")).toBeTruthy();
  });

  it("RosterModal imports players from a CSV file via DocumentPicker and strips UTF-8 BOM", async () => {
    getDocumentAsyncMock.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: "file:///tmp/roster.csv", size: 64, name: "roster.csv" }],
    });
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      text: async () => "\uFEFF10;Gyokeres\n7;Trincão",
    } as Response);

    render(
      <RosterModal
        visible={true}
        onClose={vi.fn()}
        matchId="m-csv"
        teamNames={["Sporting CP", "FC Porto"]}
        initialRosters={[[], []]}
      />
    );

    fireEvent.click(screen.getByTestId("roster-import-btn"));

    await waitFor(() => {
      expect(screen.getByText("Gyokeres")).toBeTruthy();
      expect(screen.getByText("Trincão")).toBeTruthy();
    });
    fetchSpy.mockRestore();
  });

  it("RosterModal rejects roster files larger than 100 KB", async () => {
    const alertSpy = vi.spyOn(Alert, "alert").mockImplementation(() => {});
    getDocumentAsyncMock.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: "file:///tmp/huge.csv", size: 200 * 1024, name: "huge.csv" }],
    });

    render(
      <RosterModal
        visible={true}
        onClose={vi.fn()}
        matchId="m-csv-big"
        teamNames={["Sporting CP", "FC Porto"]}
        initialRosters={[[], []]}
      />
    );

    fireEvent.click(screen.getByTestId("roster-import-btn"));

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalled();
    });
    alertSpy.mockRestore();
  });
});
