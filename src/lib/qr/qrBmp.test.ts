import { describe, it, expect } from "vitest";
import { generateQrBmpDataUri } from "./qrBmp";

describe("generateQrBmpDataUri", () => {
  it("generates a valid BMP data URI with BM header", () => {
    const uri = generateQrBmpDataUri("https://skorbrd.com/match/123");
    expect(uri.startsWith("data:image/bmp;base64,")).toBe(true);

    const base64 = uri.slice("data:image/bmp;base64,".length);
    const bytes = Buffer.from(base64, "base64");
    expect(bytes[0]).toBe(0x42); // 'B'
    expect(bytes[1]).toBe(0x4d); // 'M'
    expect(bytes.length).toBeGreaterThan(54);
  });
});
