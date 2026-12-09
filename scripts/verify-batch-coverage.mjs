// Verify all batch-input IDs exist in batch-state.
import { readFileSync } from 'node:fs';

const state = new Set(
  readFileSync('batch/batch-state.tsv', 'utf8').split('\n').slice(1).filter(Boolean).map(l => l.split('\t')[0])
);
const input = readFileSync('batch/batch-input.tsv', 'utf8').split('\n').slice(1).filter(Boolean);
const missing = input.filter(l => !state.has(l.split('\t')[0]));
console.log('Input entries:', input.length);
console.log('Missing from state:', missing.length);
if (missing.length) console.log(missing.slice(0, 5).map(l => l.split('\t')[0]).join(', '));