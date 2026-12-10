export interface ParsedTeamRow {
  rowNumber: number;
  name: string;
  contact_email: string | null;
}

export interface CsvTeamParseResult {
  validRows: ParsedTeamRow[];
  errors: string[];
}

/**
 * Parses CSV or plain-text team lines for bulk tournament import on Mobile.
 * Supports:
 * - Headered CSV: `name,email` / `team,contact_email`
 * - Headerless lines: `SL Benfica` or `SL Benfica, benfica@example.com`
 */
export function parseMobileTeamsCsv(rawText: string): CsvTeamParseResult {
  const lines = rawText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { validRows: [], errors: ["Input is empty."] };
  }

  const splitLine = (line: string): string[] => {
    const cells: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === "," || ch === ";") {
        cells.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  };

  const firstCells = splitLine(lines[0]).map((c) => c.toLowerCase());
  const nameIdx = firstCells.findIndex((h) =>
    ["name", "team", "team name", "team_name", "player", "nome", "equipa", "jogador"].includes(h)
  );
  const hasHeader = nameIdx !== -1;
  const emailIdx = hasHeader
    ? firstCells.findIndex((h) => ["email", "contact_email", "contact email"].includes(h))
    : -1;

  const startIdx = hasHeader ? 1 : 0;
  const resolvedNameIdx = hasHeader ? nameIdx : 0;
  const resolvedEmailIdx = hasHeader ? emailIdx : 1;

  const validRows: ParsedTeamRow[] = [];
  const errors: string[] = [];

  for (let i = startIdx; i < lines.length; i++) {
    const cells = splitLine(lines[i]);
    const name = (cells[resolvedNameIdx] || "").trim().slice(0, 120);
    if (!name) {
      errors.push(`Row ${i + 1}: missing team/player name.`);
      continue;
    }
    const rawEmail = resolvedEmailIdx >= 0 ? (cells[resolvedEmailIdx] || "").trim() : "";
    const email = rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) ? rawEmail.toLowerCase() : null;
    validRows.push({
      rowNumber: i + 1,
      name,
      contact_email: email,
    });
  }

  return { validRows, errors };
}
