// Check: do batch-input URLs appear in pipeline.md pending?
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

const input = readFileSync('batch/batch-input.tsv', 'utf8').split('\n').slice(1).filter(Boolean);
const inputNorms = input.map(l => norm(l.split('\t')[1]));

const inPipe = inputNorms.filter(u => pendingNorm.has(u));
console.log('batch-input entries:', input.length);
console.log('  URLs present in pipeline pending:', inPipe.length);
console.log('  URLs NOT in pipeline pending:', input.length - inPipe.length);