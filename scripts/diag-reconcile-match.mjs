// Check: for batch-input IDs that are skipped in batch-state, are those URLs in pipeline pending?
import { readFileSync } from 'node:fs';

const norm = u => u.replace(/\/+$/, '').replace(/\\/g, '/');

const pipeline = readFileSync('data/pipeline.md', 'utf8').split('\n');
const pendingNorm = new Set();
for (const l of pipeline) {
  if (l.startsWith('- [ ] ')) {
    const rest = l.slice(6).trim();
    const m = rest.match(/^(https?:\/\/\S+)/);
    if (m) pendingNorm.add(norm(m[1].replace(/[),].*$/, '')));
  }
}

const state = readFileSync('batch/batch-state.tsv', 'utf8').split('\n').slice(1);
const input = readFileSync('batch/batch-input.tsv', 'utf8').split('\n').slice(1).filter(Boolean);
const inputIds = new Set(input.map(l => l.split('\t')[0]));

let matched = 0, notMatched = 0;
const notMatchedSamples = [];
for (const line of state) {
  if (!line.trim()) continue;
  const c = line.split('\t');
  if (c.length < 3) continue;
  if (!inputIds.has(c[0])) continue; // only new batch-input IDs
  if (c[2] !== 'skipped' && c[2] !== 'failed') continue;
  if (pendingNorm.has(norm(c[1]))) matched++;
  else { notMatched++; if (notMatchedSamples.length < 3) notMatchedSamples.push(c[1].slice(0, 90)); }
}
console.log('New-ID skipped/failed URLs in pipeline pending:', matched);
console.log('Not matched:', notMatched);
console.log('Samples:', notMatchedSamples);