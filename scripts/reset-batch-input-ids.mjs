// Reset batch-state rows whose ID is in the current batch-input to pending,
// so the batch re-evaluates them with the fresh URLs (IDs get reused across rebuilds).
import { readFileSync, writeFileSync } from 'node:fs';

const state = readFileSync('batch/batch-state.tsv', 'utf8').split('\n');
const input = readFileSync('batch/batch-input.tsv', 'utf8').split('\n').slice(1).filter(Boolean);
const inputIds = new Set(input.map(l => l.split('\t')[0]));

const out = [state[0]];
let reset = 0;
for (const line of state.slice(1)) {
  if (!line.trim()) continue;
  const cells = line.split('\t');
  if (inputIds.has(cells[0])) {
    out.push([cells[0], cells[1], 'pending', '-', '-', '-', '-', '-', '0'].join('\t'));
    reset++;
  } else {
    out.push(line);
  }
}
writeFileSync('batch/batch-state.tsv', out.join('\n'));
console.log(`Reset ${reset} batch-state rows (IDs in current input) to pending`);