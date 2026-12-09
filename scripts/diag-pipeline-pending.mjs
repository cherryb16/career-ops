// Cross-reference pipeline-pending URLs against batch-input to see which were evaluated (skipped/failed) vs stale.
import { readFileSync } from 'node:fs';

const pipeline = readFileSync('data/pipeline.md', 'utf8').split('\n');
const pendingUrls = new Set();
for (const l of pipeline) {
  if (l.startsWith('- [ ] ')) {
    // extract URL after the checkbox marker
    const rest = l.slice(6).trim();
    const m = rest.match(/^(https?:\/\/\S+)/);
    if (m) pendingUrls.add(m[1].replace(/[),].*$/, ''));
  }
}

const input = readFileSync('batch/batch-input.tsv', 'utf8').split('\n').slice(1).filter(Boolean);
const inputUrls = new Set(input.map(l => l.split('\t')[1]));

const inInput = [...pendingUrls].filter(u => inputUrls.has(u));
const stale = [...pendingUrls].filter(u => !inputUrls.has(u));

console.log('Pipeline pending total:', pendingUrls.size);
console.log('  in batch-input (was evaluated):', inInput.length);
console.log('  stale (not in batch-input):', stale.length);