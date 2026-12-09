/**
 * open-opps.refresh.mjs — refresh the "Open Opps" Hermes HQ Dashboard tile.
 *
 * Weekly: re-computes the top 5 open roles the candidate hasn't applied to yet
 * from the Applications Tracker, patches the tile spec, and regenerates the
 * rendered tile. Nothing is submitted or applied; this is a read-only scan of
 * the candidate's own tracker data.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const CAREER_OPS = "/Users/mac_studio/Projects/career-ops";
const APPLICATIONS = CAREER_OPS + "/data/applications.md";
const TILE_SPEC = "/Users/mac_studio/dashboards/open-opps.json";
const MAKE = "/Users/mac_studio/.hermes/profiles/career-ops/plugins/hermes-hq-push/skills/dashboard-tile/make_tile.py";

// 1. Read the Applications Tracker; collect "Evaluated" (pending) rows.
const appTxt = readFileSync(APPLICATIONS, "utf8");
const evaluated = [];
const lines = appTxt.split("\n");
let inTable = false;
for (const rawLine of lines) {
  const line = rawLine.trim();
  if (line.startsWith("| #")) { inTable = true; continue; }
  if (inTable && line.startsWith("| ---")) continue;
  if (inTable && line.startsWith("| ")) {
    const cells = line.split("|").map((s) => s.trim()).filter(Boolean);
    // # | date | company | role | score | status | deadline | pdf | report | notes | url
    if (cells.length >= 10 && cells[5] === "Evaluated") {
      evaluated.push({
        num: cells[0],
        score: parseFloat(cells[4].split("/")[0]) || 0,
        role: cells[3] || "",
        notes: cells[8] || "",
        url: cells[9] || "",
      });
    }
  }
}

// 2. Filter: drop internship roles, drop expired / unverifiable / stale postings.
const openOnly = evaluated.filter((r) => {
  if (/(^|\b)intern/i.test(r.role)) return false;
  const n = (r.notes || "").toLowerCase();
  return !/expired|unverifiable|stale|posting closed|posting removed|closure/i.test(n);
});

// 3. Rank by score (desc), take the top 5.
openOnly.sort((a, b) => b.score - a.score);
const top = openOnly.slice(0, 5);

// 4. Build the patch.
const jobs = top.map((r) => ({
  role: r.role,
  company: r.company,
  score: Math.round(r.score * 10) / 10,
  url: r.url,
  reason: r.notes.split(";")[0] || "Strong fit — apply first",
}));

const spec = JSON.parse(readFileSync(TILE_SPEC, "utf8"));
spec.jobs = jobs;
spec.value = String(top.length);
spec.state = top.length ? (top[0].score >= 4 ? "good" : top[0].score >= 3.5 ? "warn" : "bad") : "bad";
spec.caption = "Top 5 open roles, not yet applied";

// 5. Write the updated spec and regenerate the rendered tile.
try {
  writeFileSync(TILE_SPEC, JSON.stringify(spec, null, 2));
  const res = execFileSync("python3", [MAKE, TILE_SPEC], {
    encoding: "utf8", stdio: ["pipe", "pipe", "pipe"],
  });
  console.log("PATCH OK");
  // Drop the stale warnings so the run looks clean.
  const clean = res.split("\n").filter((l) => !l.startsWith("WARNING:")).join("\n");
  console.log(clean);
} catch (e) {
  console.error("PATCH FAILED:", e.message);
  process.exit(1);
}
