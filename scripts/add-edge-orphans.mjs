// Add 2 genuinely-un-tracked distinct postings whose report numbers collide with
// existing tracker rows (066 -> row 66 is Credit&AR/11977; 3843 -> row 3843 is
// Client Investment Research/report 3841). Use fresh row numbers, link to report files.
import { readFileSync, writeFileSync } from 'node:fs';

const PATH = 'data/applications.md';
const lines = readFileSync(PATH, 'utf8').split('\n');

function row(num, date, company, role, score, status, report, notes, url) {
  const cells = [
    num.padEnd(5), date.padEnd(11), company.padEnd(32), role.padEnd(150),
    score.padEnd(22), status.padEnd(10), '—'.padEnd(11), '❌'.padEnd(5),
    report.padEnd(110), notes.padEnd(300), url,
  ];
  return '| ' + cells.join(' | ') + ' |';
}

const newRows = [
  row('12216', '2026-07-11', 'Anthropic', 'Strategy & Operations, Applied AI - AMER',
      '2.0/5', 'SKIP', '[066](../reports/066-anthropic-2026-07-11.md)',
      'Batch-evaluated orphan; Research first (not pursuing). Comp $270-310K; Medium risk/High confidence; no hard stops. (URL redacted in report)',
      ''),
  row('12217', '2026-12-09', 'Bridgewater Associates, LP', 'Associate, Back Office Operations',
      '4.0/5', 'Evaluated', '[3843](../reports/3843-bridgewater-associates-lp-2026-12-09.md)',
      'Batch-evaluated orphan; Apply. Comp $115-175K; Westport, CT. Low risk/High confidence. (Report 3843; row number decoupled from report #)',
      ''),
];

let insertAt = lines.length;
for (let i = lines.length - 1; i >= 0; i--) {
  if (lines[i].startsWith('| ') && !lines[i].includes('---')) { insertAt = i + 1; break; }
}
const out = lines.slice(0, insertAt).concat(newRows, lines.slice(insertAt));
writeFileSync(PATH, out.join('\n'));
console.log(`Inserted ${newRows.length} rows (12216=066, 12217=3843)`);