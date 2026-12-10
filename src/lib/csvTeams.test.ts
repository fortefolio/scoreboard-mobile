import { describe, it, expect } from "vitest";
import { parseMobileTeamsCsv } from "./csvTeams";

describe("parseMobileTeamsCsv", () => {
  it("parses headered CSV with name and email columns", () => {
    const res = parseMobileTeamsCsv("name,email\nSL Benfica,benfica@example.com\nFC Porto,");
    expect(res.errors).toEqual([]);
    expect(res.validRows).toEqual([
      { rowNumber: 2, name: "SL Benfica", contact_email: "benfica@example.com" },
      { rowNumber: 3, name: "FC Porto", contact_email: null },
    ]);
  });

  it("parses headerless plain lines and semicolon-delimited rows", () => {
    const res = parseMobileTeamsCsv("João Silva\nPedro Costa;pedro@padel.pt");
    expect(res.errors).toEqual([]);
    expect(res.validRows).toEqual([
      { rowNumber: 1, name: "João Silva", contact_email: null },
      { rowNumber: 2, name: "Pedro Costa", contact_email: "pedro@padel.pt" },
    ]);
  });
});
