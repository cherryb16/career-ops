// tests/batch-runner-seniority-gate.test.mjs — the zero-token seniority
// pre-screen in batch/batch-runner.sh.
//
// THE BUG THIS PINS
//
// A student with internship-only experience was scored 4.2/5 on a Google role
// whose JD required "6 years of experience in a management consulting, sales
// operations, business strategy or corporate advisory role". The LLM evaluator
// let an elite brand and a $152-222K band outweigh a hard blocker. An earlier
// prompt-level cap (commit 8b677d0c) fixed it, then a system update removed it.
//
// A prompt rule cannot be relied on to survive an update, and it costs a full
// evaluation to apply. The gate reads the JD text curl already wrote to disk
// and refuses the offer before the worker launches — zero tokens, no model.
//
// The detector script is EXTRACTED from batch-runner.sh and executed, so the
// test and the implementation cannot drift apart.
import { pass, fail, NODE, ROOT } from './helpers.mjs';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

console.log('\nbatch-runner.sh — zero-token seniority pre-screen gate');

const SRC = readFileSync(join(ROOT, 'batch/batch-runner.sh'), 'utf-8').replace(/\r\n/g, '\n');

// ── static checks ───────────────────────────────────────────────────────────

if (/^SENIORITY_MAX_YEARS=3$/m.test(SRC)) {
  pass('default threshold is SENIORITY_MAX_YEARS=3 (a 3+ yr requirement is out of reach)');
} else {
  fail('SENIORITY_MAX_YEARS default is missing or not 3');
}

if (/--seniority-max-years\)/.test(SRC)) {
  pass('--seniority-max-years is parsed as a CLI flag');
} else {
  fail('--seniority-max-years flag parsing is missing');
}

if (/SENIORITY_MAX_YEARS" =~ \^\[0-9\]\+\$/.test(SRC)) {
  pass('--seniority-max-years is validated as a non-negative integer');
} else {
  fail('--seniority-max-years is not validated — a typo would silently disable or crash the gate');
}

// The gate must never fire on an empty JD file. A failed or thin prefetch means
// no evidence, and no evidence must not be read as a requirement.
if (/\$SENIORITY_MAX_YEARS" -gt 0 && -s "\$jd_file"/.test(SRC)) {
  pass('gate is guarded by -s "$jd_file" (an empty/failed prefetch never fires it)');
} else {
  fail('gate is not guarded on a non-empty $jd_file — a failed prefetch could skip a valid role');
}

// A skipped offer must release its reserved report number, or the sentinel
// leaks and the numbering advances for an evaluation that never happened.
const gateBlock = (() => {
  const m = SRC.match(/# ── Seniority pre-screen gate[\s\S]*?\n  fi\n/);
  return m ? m[0] : null;
})();

if (gateBlock) {
  pass('the seniority gate block is present and extractable');
} else {
  fail('could not locate the seniority gate block — this test needs updating');
}

if (gateBlock && /release_report_num "\$report_num"/.test(gateBlock)) {
  pass('a gated offer releases its reserved report number (no sentinel leak)');
} else {
  fail('the gate does not release the reserved report number');
}

if (gateBlock && /log_discard "\$id" "\$url"/.test(gateBlock)) {
  pass('every gated discard is written to the discard log (nothing dropped silently)');
} else {
  fail('the gate does not call log_discard — discards would be invisible');
}

// ── behavioural checks: run the real extracted detector ─────────────────────

const detector = (() => {
  const m = SRC.match(/seniority_hit=\$\(node -e "\n([\s\S]*?)\n    " "\$jd_file"/);
  return m ? m[1] : null;
})();

if (!detector) {
  fail('could not extract the detector script from the gate — behavioural checks skipped');
} else {
  pass('detector script extracted from batch-runner.sh');

  const work = mkdtempSync(join(tmpdir(), 'co-seniority-gate-'));
  try {
    // Invoked with `node -e <script> <file> <years>` so process.argv matches
    // exactly what bash passes at runtime (argv[1]=file, argv[2]=threshold).
    const detect = (text, years = 3) => {
      const f = join(work, 'jd.txt');
      writeFileSync(f, text);
      return execFileSync(NODE, ['-e', detector, f, String(years)], {
        encoding: 'utf-8', timeout: 20000,
      }).trim();
    };

    const cases = [
      {
        label: 'the real Google JD line that scored 4.2/5',
        text: "Minimum qualifications: Bachelor's degree or equivalent practical experience. " +
              '6 years of experience in a management consulting, sales operations, business ' +
              'strategy or corporate advisory role.',
        fires: true,
      },
      {
        label: '"8-10 years of experience" range',
        text: 'We are looking for a leader with 8-10 years of experience in strategy.',
        fires: true,
      },
      {
        label: '"minimum of 5 years professional experience"',
        text: 'Requirements: a minimum of 5 years professional experience in analytics.',
        fires: true,
      },
      {
        label: '"3+ years of experience" at the threshold boundary',
        text: 'You have 3+ years of experience in an analytical role.',
        fires: true,
      },
      {
        label: '"2 years of experience" below the threshold',
        text: 'You bring 2 years of experience with SQL and dashboards.',
        fires: false,
      },
      {
        label: 'entry-level JD with no years requirement',
        text: 'New grad analyst program. You will learn SQL, build dashboards, and present ' +
              'findings to stakeholders. No prior professional experience required.',
        fires: false,
      },
      {
        label: 'company boilerplate ("25 years of innovation") with no requirement context',
        text: 'Founded in 1998, our company has delivered 25 years of innovation to customers ' +
              'across the globe, and we are proud of that record.',
        fires: false,
      },
      {
        label: 'empty JD text',
        text: '',
        fires: false,
      },
    ];

    for (const c of cases) {
      const out = detect(c.text);
      const fired = out.length > 0;
      if (fired === c.fires) {
        pass(`${c.fires ? 'fires' : 'does not fire'}: ${c.label}${fired ? ` → "${out}"` : ''}`);
      } else {
        fail(`${c.label}: expected fires=${c.fires}, got fires=${fired} (output: "${out}")`);
      }
    }

    // The threshold is honoured, not hardcoded: the same 6-year JD must pass
    // when the operator raises the bar above it.
    const sixYear = '6 years of experience in a management consulting role.';
    if (detect(sixYear, 3).length > 0 && detect(sixYear, 8).length === 0) {
      pass('--seniority-max-years is respected (6-yr JD fires at 3, passes at 8)');
    } else {
      fail('threshold is not honoured — the gate ignores --seniority-max-years');
    }

    // A false SKIP costs an application the user should have made, so the
    // reported reason must always name the evidence for auditing.
    const reason = detect(sixYear, 3);
    if (/matched:/.test(reason) && /6/.test(reason)) {
      pass(`discard reason quotes the matched evidence ("${reason}")`);
    } else {
      fail(`discard reason does not quote its evidence: "${reason}"`);
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
