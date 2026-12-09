// tests/batch-runner-triage-pass.test.mjs — the triage first pass wired into
// batch/batch-runner.sh.
//
// WHY THIS EXISTS
//
// The batch runner used to hand every URL straight to the evaluation model, so
// a role the candidate cannot get (a 6+ yr requirement against an
// internship-only CV) cost a full A-G evaluation before anyone noticed. The
// triage pass scores the offer against modes/_brief.md on a cheap model first
// and skips FAIL/SKIP verdicts before the expensive worker launches.
//
// THE PROPERTY THAT MATTERS MOST IS FAIL-OPEN. A broken triage (missing brief,
// CLI crash, rate limit, garbled output) must never skip a role: a false SKIP
// costs an application that should have been made, which is strictly worse
// than a wasted evaluation. Most of the cases below assert exactly that.
//
// run_triage is EXTRACTED from the runner and executed against a stub CLI, so
// the test and the implementation cannot drift apart.
import { pass, fail, getBash, ROOT } from "./helpers.mjs";
import { execFileSync } from "node:child_process";
import {
  readFileSync,
  writeFileSync,
  mkdtempSync,
  mkdirSync,
  chmodSync,
  rmSync,
} from "node:fs";
import { join, delimiter } from "node:path";
import { tmpdir } from "node:os";

console.log("\nbatch-runner.sh — triage first pass");

const SRC = readFileSync(join(ROOT, "batch/batch-runner.sh"), "utf-8").replace(
  /\r\n/g,
  "\n",
);

// ── static checks ───────────────────────────────────────────────────────────

if (/^TRIAGE_ENABLED=true$/m.test(SRC)) {
  pass("triage runs by default (TRIAGE_ENABLED=true)");
} else {
  fail("TRIAGE_ENABLED does not default to true — triage would be opt-in");
}

// \b rather than $ — the assignment carries a trailing comment.
if (/^TRIAGE_STRICT=false\b/m.test(SRC)) {
  pass("MARGINAL roles are evaluated by default (TRIAGE_STRICT=false)");
} else {
  fail(
    "TRIAGE_STRICT should default to false so a borderline role is not silently dropped",
  );
}

for (const flag of ["--no-triage", "--triage-strict", "--triage-model"]) {
  if (SRC.includes(`${flag})`)) {
    pass(`${flag} is parsed`);
  } else {
    fail(`${flag} is not parsed`);
  }
}

// Triage must run before the evaluation worker is dispatched, or it saves nothing.
const triageCallIdx = SRC.indexOf('triage_line="$(run_triage');
const dispatchIdx = SRC.indexOf("local -a worker_args=()");
if (triageCallIdx > 0 && dispatchIdx > 0 && triageCallIdx < dispatchIdx) {
  pass("the triage call precedes the evaluation-worker dispatch");
} else {
  fail(
    "triage does not run before the worker dispatch — it would save nothing",
  );
}

// The deterministic (free) gate must still run before the paid triage call.
const gateIdx = SRC.indexOf("# ── Seniority pre-screen gate");
if (gateIdx > 0 && triageCallIdx > 0 && gateIdx < triageCallIdx) {
  pass("the zero-token seniority gate runs before the paid triage call");
} else {
  fail("the free seniority gate must run before the triage model call");
}

const triageSkipBlock = (() => {
  const m = SRC.match(/# ── Triage first pass \(cheap model\)[\s\S]*?\n  fi\n/);
  return m ? m[0] : null;
})();

if (
  triageSkipBlock &&
  /log_discard "\$id" "\$url" "triage: /.test(triageSkipBlock)
) {
  pass("a triage skip is recorded in the discard log");
} else {
  fail("a triage skip is not written to the discard log");
}

if (
  triageSkipBlock &&
  /release_report_num "\$report_num"/.test(triageSkipBlock)
) {
  pass("a triage skip releases its reserved report number (no sentinel leak)");
} else {
  fail("a triage skip does not release the reserved report number");
}

// ── behavioural checks: run the real extracted function ─────────────────────

const extract = (name) => {
  const m = SRC.match(new RegExp(`\\n${name}\\(\\) \\{\\n[\\s\\S]*?\\n\\}\\n`));
  return m ? m[0] : null;
};

const runTriageFn = extract("run_triage");
const resolveModelFn = extract("resolve_triage_model");

if (!runTriageFn || !resolveModelFn) {
  fail(
    "could not extract run_triage / resolve_triage_model — this test needs updating",
  );
} else {
  pass("run_triage and resolve_triage_model extracted from the runner");

  const work = mkdtempSync(join(tmpdir(), "co-triage-"));
  const bin = join(work, "bin");
  mkdirSync(bin);
  mkdirSync(join(work, "modes"), { recursive: true });
  mkdirSync(join(work, "logs"), { recursive: true });

  // Stub CLI: emits whatever STUB_OUT contains, exits with STUB_CODE.
  const stub = join(bin, "claude");
  writeFileSync(
    stub,
    '#!/usr/bin/env bash\nprintf \'%s\\n\' "$STUB_OUT"\nexit "${STUB_CODE:-0}"\n',
  );
  if (process.platform === "win32") {
    try {
      execFileSync(getBash(), ["-c", "chmod +x bin/claude"], { cwd: work });
    } catch {
      /* best effort */
    }
  } else {
    chmodSync(stub, 0o755);
  }

  writeFileSync(
    join(work, "modes", "triage.md"),
    "# Mode: triage\nReturn a TRIAGE line.\n",
  );
  writeFileSync(
    join(work, "modes", "_brief.md"),
    "# Brief\nHard DQ: 3+ years professional experience.\n",
  );

  const harness = [
    "set -uo pipefail",
    "CLI=claude",
    'TRIAGE_MODEL=""',
    'RESOLVED_MODEL="sonnet"',
    'RESOLVED_HERMES_PROVIDER="nous"',
    'HERMES_BIN="hermes"',
    `PROJECT_DIR=${JSON.stringify(work)}`,
    `LOGS_DIR=${JSON.stringify(join(work, "logs"))}`,
    'spend_tier_to_model() { case "$1" in economy) echo haiku ;; premium) echo opus ;; *) echo sonnet ;; esac; }',
    'codex_model_alias() { echo "gpt-stub"; }',
    // Real limit detectors, simplified to the same observable behaviour.
    'is_rate_limit_log() { grep -Eiq "(rate limit|429|quota exceeded)" "$1"; }',
    'is_session_limit_log() { grep -Eiq "(session limit|quota[[:space:]]+reached)" "$1"; }',
    resolveModelFn,
    runTriageFn,
    'run_triage "$1" "https://example.com/job" "$2" "001"',
  ].join("\n");

  const harnessPath = join(work, "harness.sh");
  writeFileSync(harnessPath, harness);

  const jdFile = join(work, "jd.txt");
  writeFileSync(
    jdFile,
    "We need 6 years of experience in management consulting.",
  );

  const emptyJd = join(work, "empty.txt");
  writeFileSync(emptyJd, "");

  const bash = getBash();
  const runHarness = (stubOut, { code = 0, jd = jdFile, id = "1" } = {}) => {
    const env = {
      ...process.env,
      PATH: `${bin}${delimiter}${process.env.PATH}`,
      STUB_OUT: stubOut,
      STUB_CODE: String(code),
    };
    try {
      return execFileSync(bash, [harnessPath, id, jd], {
        encoding: "utf-8",
        timeout: 30000,
        env,
        stdio: ["ignore", "pipe", "pipe"],
      }).trim();
    } catch (e) {
      return `__ERROR__ ${String(e.stderr || e.message).slice(0, 160)}`;
    }
  };

  try {
    const cases = [
      {
        label: "a FAIL verdict is returned to the caller",
        out: "TRIAGE: FAIL | Globex | Staff Engineer | 2.0/5 | Hard DQ: 8 years required",
        expect: (r) => /^TRIAGE: FAIL\b/.test(r),
      },
      {
        label: "a PASS verdict is returned to the caller",
        out: "TRIAGE: PASS | Acme | Analyst | 4.3/5 | direct archetype match",
        expect: (r) => /^TRIAGE: PASS\b/.test(r),
      },
      {
        label: "the verdict is found even after preamble prose",
        out: "Let me think about this role.\nIt looks senior.\nTRIAGE: FAIL | Big Co | Director | 1.5/5 | 10 yrs required",
        expect: (r) => /^TRIAGE: FAIL\b/.test(r) && /Director/.test(r),
      },
      {
        label: "FAIL-OPEN: a non-zero CLI exit yields no verdict",
        out: "TRIAGE: FAIL | X | Y | 1.0/5 | boom",
        code: 3,
        expect: (r) => r === "",
      },
      {
        label: "FAIL-OPEN: a rate-limited triage is not read as a verdict",
        out: "Error: 429 rate limit exceeded\nTRIAGE: FAIL | X | Y | 1.0/5 | nope",
        expect: (r) => r === "",
      },
      {
        label: "FAIL-OPEN: a session/quota limit is not read as a verdict",
        out: "session limit reached, resets 4:00pm\nTRIAGE: SKIP | X | Y | 0/5 | nope",
        expect: (r) => r === "",
      },
      {
        label: "FAIL-OPEN: output with no TRIAGE line yields nothing",
        out: "I am not sure how to answer that.",
        expect: (r) => r === "",
      },
      {
        label: "an empty JD file still triages (falls back to the URL)",
        out: "TRIAGE: PASS | Acme | Analyst | 4.0/5 | ok",
        jd: emptyJd,
        expect: (r) => /^TRIAGE: PASS\b/.test(r),
      },
      {
        // Regression: the extractor used `[^\n]*`, but in a POSIX bracket
        // expression \n is backslash-or-n, so the verdict was cut at the first
        // "n". A live run returned "TRIAGE: FAIL | Google | Strategy a",
        // corrupting the reason written to the discard log and state file.
        label: "the WHOLE verdict survives, including every letter n",
        out: "TRIAGE: FAIL | Google | Strategy and Operations Lead, gTech Users and Products | 2.0/5 | Hard DQ: requires 6 years of experience, exceeding new-grad scope",
        expect: (r) => /new-grad scope$/.test(r) && /Operations Lead/.test(r),
      },
      {
        label: "a backslash in the reason does not truncate the verdict",
        out: "TRIAGE: FAIL | Acme | Data\\Ops Analyst | 2.0/5 | needs 7 years and a CPA",
        expect: (r) => /CPA$/.test(r),
      },
    ];

    for (const c of cases) {
      const r = runHarness(c.out, { code: c.code, jd: c.jd });
      if (r.startsWith("__ERROR__")) {
        fail(`${c.label}: harness crashed — ${r}`);
      } else if (c.expect(r)) {
        pass(`${c.label}${r ? ` → "${r.slice(0, 70)}"` : " → (empty)"}`);
      } else {
        fail(`${c.label}: unexpected result "${r}"`);
      }
    }

    // FAIL-OPEN: a missing brief must not produce a verdict, because triage
    // would otherwise score against literal {placeholders}.
    rmSync(join(work, "modes", "_brief.md"));
    const noBrief = runHarness("TRIAGE: FAIL | X | Y | 1.0/5 | nope");
    if (noBrief === "") {
      pass(
        "FAIL-OPEN: a missing modes/_brief.md yields no verdict → full evaluation runs",
      );
    } else {
      fail(`a missing brief still produced a verdict: "${noBrief}"`);
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
