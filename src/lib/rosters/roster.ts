export const MAX_ROSTER_PLAYERS = 30;

export interface RosterPlayer {
  id: string;
  name: string;
  number?: number;
}

const TEAM_ROSTER_SPORTS = new Set([
  "football",
  "futsal",
  "basketball",
  "volleyball",
]);

export function isTeamRosterSport(sport?: string | null): boolean {
  if (!sport) return false;
  return TEAM_ROSTER_SPORTS.has(sport.trim().toLowerCase());
}

export function supportsAssists(sport?: string | null): boolean {
  if (!sport) return false;
  const s = sport.trim().toLowerCase();
  return s === "football" || s === "futsal" || s === "basketball";
}

export function supportsSubstitutions(sport?: string | null): boolean {
  return isTeamRosterSport(sport);
}

export function sanitizePlayerName(raw: string): string {
  return raw
    .replace(/\b[^\s@]+@[^\s@]+\.[^\s@]+\b/g, "")
    .replace(/<[^>]*>/g, "")
    .replace(/[<>]/g, "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 50);
}

export function parseBulkRosterText(
  rawText: string,
  maxPlayers = 30
): RosterPlayer[] {
  if (!rawText || typeof rawText !== "string") return [];

  const lines = rawText.split(/\r?\n/);
  const seen = new Set<string>();
  const players: RosterPlayer[] = [];

  for (const line of lines) {
    if (players.length >= maxPlayers) break;
    const trimmed = line.trim();
    if (!trimmed) continue;

    let number: number | undefined;
    let rawName = trimmed;

    const match = trimmed.match(/^#?(\d{1,2})\s*(?:[-–,.:]\s*|\s+)(.+)$/);
    if (match) {
      const parsedNum = parseInt(match[1], 10);
      if (parsedNum >= 0 && parsedNum <= 99) {
        number = parsedNum;
        rawName = match[2];
      }
    }

    const name = sanitizePlayerName(rawName);
    if (!name) continue;

    const dedupeKey = name.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    players.push({
      id: `${number ?? "p"}-${dedupeKey.replace(/[^a-z0-9]/g, "").slice(0, 12) || players.length}`,
      name,
      ...(number !== undefined ? { number } : {}),
    });
  }

  return players;
}

export function serializeRosterPlayers(players: RosterPlayer[]): string {
  return (players || [])
    .map((p) => (typeof p.number === "number" ? `${p.number} ${p.name}` : p.name))
    .join("\n");
}

export function formatRosterPlayerLabel(player: Pick<RosterPlayer, "name" | "number">): string {
  return player.number !== undefined ? `#${player.number} ${player.name}` : player.name;
}
