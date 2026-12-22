import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockGetUser, mockUpsert, mockFrom, mockDismiss } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockUpsert: vi.fn(),
  mockFrom: vi.fn(),
  mockDismiss: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/supabase/client", () => ({
  supabase: {
    auth: { getUser: mockGetUser },
    from: mockFrom,
  },
}));

vi.mock("expo-notifications", () => ({
  setNotificationHandler: vi.fn(),
  setNotificationCategoryAsync: vi.fn(),
  dismissNotificationAsync: mockDismiss,
}));

import {
  MUTE_MATCH_ACTION,
  MATCH_NOTIFICATION_CATEGORY,
  muteMatchFromNotification,
  parseNotificationDeepLink,
} from "./push";

describe("parseNotificationDeepLink", () => {
  const matchId = "11111111-2222-3333-4444-555555555555";
  const tournamentId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

  it("routes match notifications to the match overview screen", () => {
    expect(parseNotificationDeepLink({ match_id: matchId })).toBe(`/match/${matchId}`);
  });

  it("routes tournament notifications to the tournament overview screen", () => {
    expect(parseNotificationDeepLink({ tournament_id: tournamentId })).toBe(
      `/tournament/${tournamentId}`
    );
  });

  it("accepts allowlisted scoreboard:// URLs and rejects invalid ones", () => {
    expect(
      parseNotificationDeepLink({ url: `scoreboard://match/${matchId}` })
    ).toBe(`/match/${matchId}`);
    expect(parseNotificationDeepLink({ url: "scoreboard://umpiring" })).toBe("/umpiring");
    expect(parseNotificationDeepLink({ url: "scoreboard://umpire-matches" })).toBe("/umpiring");
    expect(parseNotificationDeepLink({ url: "scoreboard://admin/evil" })).toBeNull();
    expect(parseNotificationDeepLink({ match_id: "not-a-uuid" })).toBeNull();
    expect(parseNotificationDeepLink(null)).toBeNull();
  });
});

describe("muteMatchFromNotification", () => {
  const matchId = "11111111-2222-3333-4444-555555555555";

  beforeEach(() => {
    vi.clearAllMocks();
    mockFrom.mockReturnValue({ upsert: mockUpsert });
    mockUpsert.mockResolvedValue({ error: null });
  });

  it("exports expected category and action identifiers", () => {
    expect(MATCH_NOTIFICATION_CATEGORY).toBe("match_updates");
    expect(MUTE_MATCH_ACTION).toBe("mute_match");
  });

  it("rejects non-UUID match IDs without hitting Supabase", async () => {
    expect(await muteMatchFromNotification("bad-id")).toBe(false);
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it("upserts notifications_muted=true and dismisses the notification", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-123" } },
      error: null,
    });

    const ok = await muteMatchFromNotification(matchId, "notif-1");

    expect(ok).toBe(true);
    expect(mockFrom).toHaveBeenCalledWith("follows");
    expect(mockUpsert).toHaveBeenCalledWith(
      {
        user_id: "user-123",
        entity_id: matchId,
        entity_type: "match",
        notifications_muted: true,
      },
      { onConflict: "user_id,entity_id,entity_type" }
    );
    expect(mockDismiss).toHaveBeenCalledWith("notif-1");
  });
});
