#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(__dirname, "..");
const scenariosDir = path.resolve(mobileRoot, "..", "scoreboard-web", "tests", "scenarios");
const outDir = path.resolve(mobileRoot, ".maestro", "scenarios");

if (!fs.existsSync(scenariosDir)) {
  console.error(`Scenarios directory not found: ${scenariosDir}`);
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });

const files = [
  "football-benfica-sporting.json",
  "futsal-brazil-argentina.json",
  "basketball-benfica-porto-fiba.json",
  "volleyball-kairos-viana-liga-una.json",
  "badminton-axelsen-vitidsarn-2024.json",
  "rally-and-racket-scenarios.json",
];

const scenarios = [];
for (const file of files) {
  const raw = JSON.parse(fs.readFileSync(path.join(scenariosDir, file), "utf8"));
  if (Array.isArray(raw)) {
    scenarios.push(...raw);
  } else {
    scenarios.push(raw);
  }
}

function eventToYaml(sportType, ev) {
  const side = ev.side || ev.winner_side || "home";
  const isFootballFamily = sportType === "Football" || sportType === "Futsal" || sportType === "Ultimate Frisbee";
  const isBasketball = sportType === "Basketball";

  switch (ev.type) {
    case "toss":
      return `- tapOn:\n    id: "toss-${side}-btn"\n    optional: true`;
    case "clock_start":
      return `- tapOn:\n    text: "Start|Iniciar"\n    optional: true`;
    case "clock_stop":
      return `- tapOn:\n    text: "Pause|Pausar"\n    optional: true`;
    case "goal":
      return `- tapOn:\n    id: "btn-goal-${side}"`;
    case "point":
      if (isBasketball) {
        return `- tapOn:\n    id: "btn-plus${ev.points || 2}-${side}"`;
      }
      return `- tapOn:\n    id: "btn-point-${side}"`;
    case "undo":
      return `- tapOn:\n    id: "btn-undo-${side}"`;
    case "yellow_card":
      return `- tapOn:\n    id: "btn-yc-${side}"`;
    case "red_card":
      return `- tapOn:\n    id: "btn-rc-${side}"`;
    case "corner":
      return `- tapOn:\n    id: "btn-corner-${side}"`;
    case "foul":
      return `- tapOn:\n    id: "btn-foul-${side}"`;
    case "turnover":
      return `- tapOn:\n    id: "btn-turnover-${side}"\n    optional: true`;
    case "timeout":
      return `- tapOn:\n    id: "btn-timeout-${side}"\n    optional: true`;
    case "period_change":
      if (isFootballFamily || isBasketball) {
        return `- tapOn:\n    id: "period-cycle-btn"\n    optional: true`;
      }
      return null;
    case "substitution":
      return `- tapOn:\n    text: "Sub|Substitu"\n    optional: true\n- tapOn:\n    text: "${ev.player_out.split(" ").pop()}"\n    optional: true\n- tapOn:\n    text: "${ev.player_in.split(" ").pop()}"\n    optional: true\n- tapOn:\n    text: "Confirm|Confirmar|Log Sub"\n    optional: true`;
    case "match_end":
      return `- tapOn:\n    id: "end-match-btn"\n    optional: true\n- tapOn:\n    text: "Confirm|Confirmar|End Match|Terminar"\n    optional: true`;
    default:
      return null;
  }
}

for (const scenario of scenarios) {
  const lines = [
    `appId: com.skorbrd.scoreboard`,
    `tags:`,
    `  - nightly`,
    `  - scenario`,
    `  - ${scenario.sport_type.toLowerCase().replace(/\s+/g, "-")}`,
    `---`,
    `# Generated from scoreboard-web/tests/scenarios (${scenario.id})`,
    `# Expected final score: ${scenario.expected.final_score.home} - ${scenario.expected.final_score.away}`,
    `- extendedWaitUntil:`,
    `    visible:`,
    `      id: "scoreboard-screen"`,
    `    timeout: 15000`,
  ];

  for (const ev of scenario.events) {
    const step = eventToYaml(scenario.sport_type, ev);
    if (step) lines.push(step);
  }

  lines.push(
    `- assertNotVisible:`,
    `    text: "Something went wrong"`
  );

  const outPath = path.join(outDir, `${scenario.id}.yaml`);
  fs.writeFileSync(outPath, `${lines.join("\n")}\n`, "utf8");
}

console.log(`Generated ${scenarios.length} Maestro scenario flows in ${outDir}`);
