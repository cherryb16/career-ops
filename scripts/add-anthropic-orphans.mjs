// Directly insert 4 distinct Anthropic postings that share a redacted [PHONE] URL.
// merge-tracker dedups by URL and would collapse them; the tracker already supports
// multiple [PHONE] Anthropic rows for distinct roles (rows 53/55/56), so append directly.
import { readFileSync, writeFileSync } from 'node:fs';

const PATH = 'data/applications.md';
const lines = readFileSync(PATH, 'utf8').split('\n');

// Row template (11 cols): # | Date | Company | Role | Score | Status | Deadline | PDF | Report | Notes | URL
// Match the exact padding style of existing rows using a simple padded builder.
function row(num, date, company, role, score, status, report, notes, url) {
  const cells = [
    num.padEnd(5),
    date.padEnd(11),
    company.padEnd(32),
    role.padEnd(150),
    score.padEnd(22),
    status.padEnd(10),
    '—'.padEnd(11),
    '❌'.padEnd(5),
    report.padEnd(110),
    notes.padEnd(300),
    url,
  ];
  return '| ' + cells.join(' | ') + ' |';
}

const newRows = [
  row('3039', '2026-12-01', 'Anthropic', 'Onboarding Operations Coordinator',
      '4.5/5', 'Evaluated', '[3039](../reports/3039-anthropic-2026-12-01.md)',
      'Batch-evaluated orphan; Apply. Comp $140-175K; SF/NYC. High confidence, medium risk. (URL redacted in report)',
      ''),
  row('3046', '2026-12-02', 'Anthropic', 'Partnership Strategy & Operations, Reseller Partnerships',
      '4.0/5', 'Evaluated', '[3046](../reports/3046-anthropic-2026-12-02.md)',
      'Batch-evaluated orphan; Apply. NYC. Low risk, medium confidence. (URL redacted in report)',
      ''),
  row('3051', '2026-12-02', 'Anthropic', 'Strategy & Operations Lead, Marketplace and Tech Partnerships',
      '3.5/5', 'Evaluated', '[3051](../reports/3051-anthropic-2026-12-02.md)',
      'Batch-evaluated orphan; Consider. Comp $270-310K; SF. Medium risk/medium confidence. (URL redacted in report)',
      ''),
  row('3442', '2026-12-06', 'Anthropic', 'Research Operations, External Artifacts',
      '3.5/5', 'Evaluated', '[3442](../reports/3442-anthropic-2026-12-06.md)',
      'Batch-evaluated orphan; Apply. Comp $210-260K; Remote-Friendly US. Low risk, medium confidence. (URL redacted in report)',
      ''),
];

// Insert before the last newline-terminated row, keeping table intact: append after last data row.
// Find the last line starting with '| ' that is a data row (not header/separator).
let insertAt = lines.length;
for (let i = lines.length - 1; i >= 0; i--) {
  if (lines[i].startsWith('| ') && !lines[i].includes('---')) {
    insertAt = i + 1;
    break;
  }
}

// Ensure there's a newline before insertion point
const out = lines.slice(0, insertAt).concat(newRows, lines.slice(insertAt));
writeFileSync(PATH, out.join('\n'));
console.log(`Inserted ${newRows.length} Anthropic rows before line ${insertAt}`);