// Remove stale pending rows from batch-state that aren't in current batch-input.
import { readFileSync, writeFileSync } from 'node:fs';

const state = readFileSync('batch/batch-state.tsv', 'utf8').split('\n');
const input = readFileSync('batch/batch-input.tsv', 'utf8').split('\n');
const inputIds = new Set(input.slice(1).filter(Boolean).map(l => l.split('\t')[0]));
const out = [state[0]];
let removed = 0;
for (const line of state.slice(1)) {
  if (!line.trim()) continue;
  const cells = line.split('\t');
  const id = cells[0];
  const status = cells[2];
  if (inputIds.has(id) || ['completed', 'skipped', 'failed'].includes(status)) {
    out.push(line);
  } else {
    removed++;
  }
}
writeFileSync('batch/batch-state.tsv', out.join('\n'));
console.log(`Removed ${removed} stale pending rows, kept ${out.length - 1} total`);