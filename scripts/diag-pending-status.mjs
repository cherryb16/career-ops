// For batch-input URLs that ARE in pipeline pending, what's their batch-state status?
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

const statusByUrl = new Map();
for (const line of readFileSync('batch/batch-state.tsv', 'utf8').split('\n').slice(1)) {
  if (!line.trim()) continue;
  const c = line.split('\t');
  if (c.length < 3) continue;
  statusByUrl.set(norm(c[1]), c[2]);
}

const input = readFileSync('batch/batch-input.tsv', 'utf8').split('\n').slice(1).filter(Boolean);
const counts = { completed: 0, skipped: 0, failed: 0, pending: 0, missing: 0 };
for (const line of input) {
  const u = norm(line.split('\t')[1]);
  if (!pendingNorm.has(u)) continue; // not in pipeline pending
  const st = statusByUrl.get(u) || 'missing';
  counts[st] = (counts[st] || 0) + 1;
}
console.log('batch-input ∩ pipeline-pending by batch-state status:', counts);