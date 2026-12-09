// Move pipeline-Pending URLs the batch marked skipped/failed (no report, dead/expired)
// into Processed, so the nightly cron doesn't re-evaluate them every night.
// Chain: pipeline URL -> batch-input ID (by URL) -> batch-state status (by ID).
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PIPELINE = resolve(ROOT, 'data', 'pipeline.md');
const INPUT = resolve(ROOT, 'batch', 'batch-input.tsv');
const STATE = resolve(ROOT, 'batch', 'batch-state.tsv');

const norm = u => u.replace(/\/+$/, '').replace(/\\/g, '/');

// batch-state: ID -> status
const statusById = new Map();
for (const line of readFileSync(STATE, 'utf8').split('\n').slice(1)) {
  if (!line.trim()) continue;
  const c = line.split('\t');
  if (c.length < 3) continue;
  statusById.set(c[0], c[2]);
}

// batch-input: normalized URL -> ID
const idByUrl = new Map();
for (const line of readFileSync(INPUT, 'utf8').split('\n').slice(1).filter(Boolean)) {
  const c = line.split('\t');
  idByUrl.set(norm(c[1]), c[0]);
}

const text = readFileSync(PIPELINE, 'utf8');
const lines = text.split('\n');
const output = [];
const moved = [];
let inPending = false;

for (const line of lines) {
  const heading = line.match(/^##\s+(.+?)\s*$/);
  if (heading) {
    inPending = /^pending$/i.test(heading[1]);
    output.push(line);
    continue;
  }
  if (inPending && line.startsWith('- [ ] ')) {
    const m = line.match(/^(- \[ \] )(\S+)/);
    if (m) {
      const id = idByUrl.get(norm(m[2]));
      const st = id ? statusById.get(id) : undefined;
      if (st === 'skipped' || st === 'failed') {
        output.push(line.replace('- [ ] ', '- [x] '));
        moved.push(m[2]);
        continue;
      }
    }
  }
  output.push(line);
}

writeFileSync(PIPELINE, output.join('\n'));
console.log(`Moved ${moved.length} batch-skipped/failed URLs Pending → Processed`);