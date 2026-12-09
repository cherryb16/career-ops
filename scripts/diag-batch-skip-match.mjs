// Diagnose URL mismatch: how many batch-skipped URLs match pipeline pending URLs exactly vs normalized.
import { readFileSync } from 'node:fs';

const pipeline = readFileSync('data/pipeline.md', 'utf8').split('\n');
const pendingUrls = new Set();
for (const l of pipeline) {
  if (l.startsWith('- [ ] ')) {
    const rest = l.slice(6).trim();
    const m = rest.match(/^(https?:\/\/\S+)/);
    if (m) pendingUrls.add(m[1].replace(/[),].*$/, ''));
  }
}

const state = readFileSync('batch/batch-state.tsv', 'utf8').split('\n').slice(1);
const skippedUrls = new Set();
for (const line of state) {
  if (!line.trim()) continue;
  const c = line.split('\t');
  if (c.length >= 3 && (c[2] === 'skipped' || c[2] === 'failed')) skippedUrls.add(c[1]);
}

const norm = u => u.replace(/\/+$/, '').replace(/\\/g, '/');
const exact = [...skippedUrls].filter(u => pendingUrls.has(u));
const normalized = [...skippedUrls].filter(u => ![...pendingUrls].some(p => norm(p) === norm(u)));

console.log('Skipped/failed in batch-state:', skippedUrls.size);
console.log('  exact match in pipeline pending:', exact.length);
console.log('  normalized match:', normalized.length);
console.log('  no match at all:', skippedUrls.size - exact.length - normalized.length);