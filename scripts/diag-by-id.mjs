// Match by ID (robust to URL format differences). Build ID -> status from batch-state,
// then for pipeline pending URLs, find their batch-input ID and check status.
import { readFileSync } from 'node:fs';

const norm = u => u.replace(/\/+$/, '').replace(/\\/g, '/');

// batch-state: ID -> status
const stateById = new Map();
for (const line of readFileSync('batch/batch-state.tsv', 'utf8').split('\n').slice(1)) {
  if (!line.trim()) continue;
  const c = line.split('\t');
  if (c.length < 3) continue;
  stateById.set(c[0], c[2]);
}

// batch-input: ID -> URL
const inputById = new Map();
for (const line of readFileSync('batch/batch-input.tsv', 'utf8').split('\n').slice(1).filter(Boolean)) {
  const c = line.split('\t');
  inputById.set(c[0], c[1]);
}

// pipeline pending URLs
const pipeline = readFileSync('data/pipeline.md', 'utf8').split('\n');
const pendingNorm = new Set();
for (const l of pipeline) {
  if (l.startsWith('- [ ] ')) {
    const rest = l.slice(6).trim();
    const m = rest.match(/^(https?:\/\/\S+)/);
    if (m) pendingNorm.add(norm(m[1].replace(/[),].*$/, '')));
  }
}

// For each input ID whose URL is in pipeline pending, get status by ID
const counts = { completed: 0, skipped: 0, failed: 0, pending: 0, missing: 0, notInPipeline: 0 };
for (const [id, url] of inputById) {
  if (!pendingNorm.has(norm(url))) { counts.notInPipeline++; continue; }
  const st = stateById.get(id) || 'missing';
  counts[st] = (counts[st] || 0) + 1;
}
console.log('By-ID status for pipeline-pending batch items:', counts);