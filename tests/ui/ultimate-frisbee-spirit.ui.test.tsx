import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { SpiritScoreCard } from "@/components/match/SpiritScoreCard";

const eqMock = vi.fn().mockResolvedValue({ error: null });
const updateMock = vi.fn(() => ({ eq: eqMock }));

vi.mock("@/lib/supabase/client", () => ({
  supabase: {
    from: () => ({
      update: updateMock,
    }),
  },
}));

import { en } from "@/lib/i18n/locales/en";

vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({
    locale: "en",
    t: (path: string, params?: Record<string, string | number>) => {
      let val: any = en;
      for (const part of path.split(".")) val = val?.[part];
      let out = typeof val === "string" ? val : path;
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          out = out.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
        }
      }
      return out;
    },
  }),
}));

describe("Mobile SpiritScoreCard — Ultimate Frisbee", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders default 10/20 totals, updates category scores, switches teams and saves", async () => {
    const onSaved = vi.fn();
    render(
      <SpiritScoreCard
        matchId="uf-match-1"
        matchScores={{ current: { home: 22, away: 14 } }}
        teamNames={["New York Empire", "Chicago Union"]}
        canEdit={true}
        onSaved={onSaved}
      />
    );

    expect(screen.getByText("Spirit of the Game")).toBeTruthy();
    expect(screen.getAllByText("10/20").length).toBe(2);

    // Rate New York Empire's Rules Knowledge = 4 (10 -> 12)
    fireEvent.click(screen.getByLabelText("Rules Knowledge: 4"));
    expect(screen.getByText("12/20")).toBeTruthy();

    // Switch to Chicago Union and set Fair-Mindedness = 3 (10 -> 11)
    fireEvent.click(screen.getByLabelText("Chicago Union (10)"));
    fireEvent.click(screen.getByLabelText("Fair-Mindedness: 3"));
    expect(screen.getByText("11/20")).toBeTruthy();

    // Save
    fireEvent.click(screen.getByLabelText("Save Spirit"));
    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          scores: expect.objectContaining({
            current: { home: 22, away: 14 },
            spirit: {
              home: { rules: 4, fouls: 2, fair: 2, attitude: 2, communication: 2 },
              away: { rules: 2, fouls: 2, fair: 3, attitude: 2, communication: 2 },
            },
          }),
        })
      );
      expect(eqMock).toHaveBeenCalledWith("id", "uf-match-1");
      expect(onSaved).toHaveBeenCalled();
    });
  });

  it("hides card for non-editors when no spirit score is saved", () => {
    render(
      <SpiritScoreCard
        matchId="uf-match-2"
        matchScores={{ current: { home: 10, away: 8 } }}
        teamNames={["Team A", "Team B"]}
        canEdit={false}
      />
    );
    expect(screen.queryByText("Spirit of the Game")).toBeNull();
  });
});
