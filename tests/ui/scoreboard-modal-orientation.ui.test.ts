import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Scoreboard Modal Orientation Guard (iOS/iPadOS)", () => {
  it("every Modal in ScoreAttributionBar.tsx declares supportedOrientations including landscape", () => {
    const filePath = path.resolve(
      __dirname,
      "../../src/components/scoreboard/ScoreAttributionBar.tsx"
    );
    const source = fs.readFileSync(filePath, "utf8");

    const modalTags = source.match(/<Modal[\s\S]*?>/g) || [];
    expect(modalTags.length).toBeGreaterThanOrEqual(2);

    for (const tag of modalTags) {
      expect(tag).toContain("supportedOrientations");
      expect(tag).toContain('"landscape"');
    }
  });

  it("every Modal in FootballScoreboard.tsx declares supportedOrientations including landscape", () => {
    const filePath = path.resolve(
      __dirname,
      "../../src/components/scoreboards/FootballScoreboard.tsx"
    );
    const source = fs.readFileSync(filePath, "utf8");

    const modalTags = source.match(/<Modal[\s\S]*?>/g) || [];
    expect(modalTags.length).toBeGreaterThanOrEqual(1);

    for (const tag of modalTags) {
      expect(tag).toContain("supportedOrientations");
      expect(tag).toContain('"landscape"');
    }
  });
});
