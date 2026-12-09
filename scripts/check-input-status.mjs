// Check status distribution of batch-input IDs in batch-state.
import { readFileSync } from 'node:fs';

const input = readFileSync('batch/batch-input.tsv', 'utf8').split('\n').slice(1).filter(Boolean);
const state = new Map(
  readFileSync('batch/batch-state.tsv', 'utf8').split('\n').slice(1).filter(Boolean).map(l => {
    const c = l.split('\t');
    return [c[0], c[2]];
  })
);
const counts = {};
for (const line of input) {
  const id = line.split('\t')[0];
  const st = state.get(id) || 'MISSING';
  counts[st] = (counts[st] || 0) + 1;
}
console.log(counts);
console.log('Total input:', input.length);