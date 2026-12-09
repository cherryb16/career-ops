// Summarize pipeline pending items: with report link vs without.
import { readFileSync } from 'node:fs';

const lines = readFileSync('data/pipeline.md', 'utf8').split('\n');
let withRep = 0, noRep = 0;
for (const l of lines) {
  if (l.startsWith('- [ ] ')) {
    if (l.includes('reports/')) withRep++;
    else noRep++;
  }
}
console.log('Pending with report:', withRep);
console.log('Pending without report (no eval):', noRep);