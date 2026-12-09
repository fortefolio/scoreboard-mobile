import { describe, it, expect } from "vitest";
import { parseUniversalLink } from "./universalLinks";

describe("parseUniversalLink", () => {
  const uuid = "123e4567-e89b-12d3-a456-426614174000";

  it("accepts skorbrd.com match and tournament universal links", () => {
    expect(parseUniversalLink(`https://skorbrd.com/match/${uuid}`)).toBe(`/match/${uuid}`);
    expect(parseUniversalLink(`https://www.skorbrd.com/match/${uuid}/scoreboard`)).toBe(
      `/match/${uuid}/scoreboard`
    );
    expect(parseUniversalLink(`https://skorbrd.com/tournament/${uuid}`)).toBe(
      `/tournament/${uuid}`
    );
    expect(parseUniversalLink(`https://skorbrd.com/tournament/${uuid}/signup`)).toBe(
      `/tournament/${uuid}/signup`
    );
  });

  it("accepts scoreboard:// custom scheme links", () => {
    expect(parseUniversalLink(`scoreboard://match/${uuid}`)).toBe(`/match/${uuid}`);
    expect(parseUniversalLink(`scoreboard://tournament/${uuid}`)).toBe(`/tournament/${uuid}`);
    expect(parseUniversalLink("scoreboard://auth/callback")).toBe("/auth/callback");
  });

  it("rejects untrusted hosts, invalid UUIDs, and unknown paths", () => {
    expect(parseUniversalLink(`https://evil.com/match/${uuid}`)).toBeNull();
    expect(parseUniversalLink("https://skorbrd.com/match/not-a-uuid")).toBeNull();
    expect(parseUniversalLink("https://skorbrd.com/admin/users")).toBeNull();
    expect(parseUniversalLink(null)).toBeNull();
  });
});
