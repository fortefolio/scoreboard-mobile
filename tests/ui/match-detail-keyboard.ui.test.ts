import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("MatchDetailScreen Keyboard Handling", () => {
  it("wraps ScrollView in KeyboardAvoidingView and scrolls umpire search input into view on focus", () => {
    const filePath = path.resolve(__dirname, "../../src/app/match/[id].tsx");
    const source = fs.readFileSync(filePath, "utf8");

    expect(source).toContain("<KeyboardAvoidingView");
    expect(source).toContain("automaticallyAdjustKeyboardInsets={true}");
    expect(source).toContain('keyboardShouldPersistTaps="handled"');
    expect(source).toContain("scrollViewRef.current?.scrollToEnd({ animated: true })");
  });
});
