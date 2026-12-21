import { describe, it, expect, vi, afterEach } from "vitest";
import { createFetchWithTimeout } from "./fetchWithTimeout";
import { mapErrorToUserMessage } from "../errors/mapError";

describe("createFetchWithTimeout & mapError (mobile)", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("aborts stalled requests after timeoutMs with TimeoutError", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new Error("Aborted"));
          });
        });
      })
    );

    const timedFetch = createFetchWithTimeout(500);
    const promise = timedFetch("https://example.supabase.co/auth/v1/token");
    const assertion = expect(promise).rejects.toMatchObject({
      name: "TimeoutError",
    });

    await vi.advanceTimersByTimeAsync(500);
    await assertion;
  });

  it("maps timeout errors to friendly localized messages", () => {
    const err = new Error("Request timed out");
    err.name = "TimeoutError";
    expect(mapErrorToUserMessage(err, "en")).toContain("timed out");
    expect(mapErrorToUserMessage(err, "pt")).toContain("demorou demasiado");
  });
});
