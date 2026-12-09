import { describe, it, expect } from "vitest";
import { parseBulkRosterText, isTeamRosterSport, supportsAssists } from "./roster";

describe("mobile roster helpers", () => {
  it("parses bulk roster text and strips PII", () => {
    const players = parseBulkRosterText("10 Silva\n7 Costa cost@test.com");
    expect(players).toHaveLength(2);
    expect(players[0]).toMatchObject({ number: 10, name: "Silva" });
    expect(players[1]).toMatchObject({ number: 7, name: "Costa" });
    expect(isTeamRosterSport("Basketball")).toBe(true);
    expect(supportsAssists("Futsal")).toBe(true);
  });

  it("parses CSV, semicolon, and tab-separated rows with optional headers", () => {
    const csv = `\uFEFFName;Number\nRafa;27\n"10","João Neves"\nDiogo\t99`;
    const players = parseBulkRosterText(csv);
    expect(players).toHaveLength(3);
    expect(players[0]).toMatchObject({ number: 27, name: "Rafa" });
    expect(players[1]).toMatchObject({ number: 10, name: "João Neves" });
    expect(players[2]).toMatchObject({ number: 99, name: "Diogo" });
  });
});
