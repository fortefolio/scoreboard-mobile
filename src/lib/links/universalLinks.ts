const ALLOWED_HOSTS = new Set(["skorbrd.com", "www.skorbrd.com"]);
const UUID_RE = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const MATCH_PATH_RE = new RegExp(`^/match/(${UUID_RE})(?:/(scoreboard))?$`, "i");
const TOURNAMENT_PATH_RE = new RegExp(`^/tournament/(${UUID_RE})(?:/(teams|signup))?$`, "i");

/**
 * Normalizes an incoming Universal Link / App Link (`https://skorbrd.com/...`)
 * or custom-scheme URL (`scoreboard://...`) into an Expo Router path if allowlisted.
 */
export function parseUniversalLink(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;

  try {
    const parsed = new URL(rawUrl.trim());
    let pathname = parsed.pathname.replace(/\/+$/, "") || "/";

    if (parsed.protocol === "scoreboard:") {
      pathname = `/${parsed.hostname}${pathname === "/" ? "" : pathname}`.replace(/\/+/g, "/");
    } else if (parsed.protocol === "https:" && ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) {
      // keep pathname as-is
    } else {
      return null;
    }

    if (MATCH_PATH_RE.test(pathname) || TOURNAMENT_PATH_RE.test(pathname)) {
      return pathname;
    }
    if (pathname === "/auth/callback" || pathname === "/auth/reset-password") {
      return pathname;
    }

    return null;
  } catch {
    return null;
  }
}
