// Compare a sample batch-skipped URL vs pipeline pending URL format.
import { readFileSync } from 'node:fs';

const pipeline = readFileSync('data/pipeline.md', 'utf8').split('\n');
const firstPending = pipeline.find(l => l.startsWith('- [ ] '));
console.log('Pipeline pending sample:', JSON.stringify(firstPending.slice(0, 120)));

const state = readFileSync('batch/batch-state.tsv', 'utf8').split('\n').slice(1);
const skipped = state.find(l => l.split('\t')[2] === 'skipped');
if (skipped) {
  const c = skipped.split('\t');
  console.log('Batch skipped sample ID:', c[0]);
  console.log('Batch skipped URL:', JSON.stringify(c[1].slice(0, 120)));
}